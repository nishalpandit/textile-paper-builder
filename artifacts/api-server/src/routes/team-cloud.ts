import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, desc, eq, isNull } from "drizzle-orm";
import { db, teamAssets, teamVersions, teamWorkspaces, type TeamAssetRecord } from "@workspace/db";
import {
  ReserveTeamUploadBody, ReserveTeamUploadResponse, CompleteTeamUploadResponse, ListTeamFilesResponse,
  SaveTeamWorkspaceBody, GetTeamWorkspaceResponse, ListTeamWorkspaceVersionsResponse,
} from "@workspace/api-zod";
import { ObjectStorageService, objectStorageClient } from "../lib/objectStorage";
import { consumeLoginAttempt, requireTeamWorkspace } from "../lib/team-auth";
import { publishTeamEvent } from "../lib/team-events";

const router: IRouter = Router();
const storage = new ObjectStorageService();
const snapshotLimit = 64 * 1024 * 1024;
const publicFile = (row: TeamAssetRecord) => ({
  id: row.id, paperId: row.paperId, name: row.name, size: row.size, contentType: row.contentType,
  createdAt: row.createdAt.toISOString(), previewable: /^image\/(bmp|jpeg|png)$/i.test(row.contentType),
});
const publicWorkspace = (row?: { revision: number; assetId: string | null; updatedAt: Date }) => ({
  revision: row?.revision ?? 0, assetId: row?.assetId ?? null, updatedAt: row?.updatedAt.toISOString() ?? null,
});
const base = "/team/workspaces/:workspaceId";
router.get(base, async (req, res): Promise<void> => {
  const scope = await requireTeamWorkspace(req, res);
  if (!scope) return;
  const [row] = await db.select().from(teamWorkspaces).where(eq(teamWorkspaces.key, scope.key));
  res.json(GetTeamWorkspaceResponse.parse(publicWorkspace(row)));
});
router.put(base, async (req, res): Promise<void> => {
  const scope = await requireTeamWorkspace(req, res);
  if (!scope) return;
  const input = SaveTeamWorkspaceBody.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: "A valid paper version is required." }); return; }
  const [asset] = await db.select().from(teamAssets).where(and(
    eq(teamAssets.id, input.data.assetId), eq(teamAssets.ownerId, scope.ownerId),
    eq(teamAssets.workspaceId, scope.workspaceId), eq(teamAssets.kind, "snapshot"),
    eq(teamAssets.complete, true), isNull(teamAssets.deletedAt),
  ));
  if (!asset) { res.status(400).json({ error: "Finish uploading the paper data for this workspace first." }); return; }
  const result = await db.transaction(async tx => {
    await tx.insert(teamWorkspaces).values({ key: scope.key, ownerId: scope.ownerId, workspaceId: scope.workspaceId }).onConflictDoNothing();
    const [current] = await tx.select().from(teamWorkspaces).where(eq(teamWorkspaces.key, scope.key)).for("update");
    if (current!.assetId === asset.id) return current!;
    if (current!.revision !== input.data.expectedRevision) return null;
    const revision = current!.revision + 1;
    const updatedAt = new Date();
    await tx.insert(teamVersions).values({ key: `${scope.key}:${revision}`, ownerId: scope.ownerId, workspaceId: scope.workspaceId, revision, assetId: asset.id, updatedAt });
    const [saved] = await tx.update(teamWorkspaces).set({ revision, assetId: asset.id, updatedAt })
      .where(eq(teamWorkspaces.key, scope.key)).returning();
    return saved!;
  });
  if (!result) { res.status(409).json({ error: "The online paper changed. Both copies are safe. Resolve the conflict before syncing." }); return; }
  await publishTeamEvent({ ownerId: scope.ownerId, workspaceId: scope.workspaceId, resource: "papers", revision: result.revision });
  res.json(GetTeamWorkspaceResponse.parse(publicWorkspace(result)));
});
router.get(`${base}/versions`, async (req, res): Promise<void> => {
  const scope = await requireTeamWorkspace(req, res);
  if (!scope) return;
  const rows = await db.select().from(teamVersions).where(and(eq(teamVersions.ownerId, scope.ownerId), eq(teamVersions.workspaceId, scope.workspaceId)))
    .orderBy(desc(teamVersions.revision)).limit(50);
  res.json(ListTeamWorkspaceVersionsResponse.parse(rows.map(publicWorkspace)));
});
router.get(`${base}/assets`, async (req, res): Promise<void> => {
  const scope = await requireTeamWorkspace(req, res);
  if (!scope) return;
  const rows = await db.select().from(teamAssets).where(and(
    eq(teamAssets.ownerId, scope.ownerId), eq(teamAssets.workspaceId, scope.workspaceId),
    eq(teamAssets.kind, "attachment"), eq(teamAssets.complete, true), isNull(teamAssets.deletedAt),
  )).orderBy(desc(teamAssets.createdAt));
  res.json(ListTeamFilesResponse.parse(rows.map(publicFile)));
});
router.post(`${base}/assets`, async (req, res): Promise<void> => {
  const scope = await requireTeamWorkspace(req, res);
  if (!scope) return;
  const input = ReserveTeamUploadBody.safeParse(req.body);
  if (!input.success || /[/\\\x00-\x1f\x7f]/.test(input.data.name) || /[\r\n]/.test(input.data.contentType)
    || (input.data.kind === "attachment" && !input.data.paperId)
    || (input.data.kind === "snapshot" && (input.data.contentType !== "application/json" || input.data.size > snapshotLimit))) {
    res.status(400).json({ error: "Invalid file name, type, or size. The paper sync limit is 64 MB." }); return;
  }
  if (!await consumeLoginAttempt(`upload:${scope.id}:${scope.workspaceId}`, 300)) {
    res.status(429).json({ error: "Too many uploads. Try again shortly." }); return;
  }
  const uploadUrl = await storage.getObjectEntityUploadURL();
  const id = randomUUID();
  await db.insert(teamAssets).values({
    id, ownerId: scope.ownerId, workspaceId: scope.workspaceId, kind: input.data.kind,
    paperId: input.data.kind === "attachment" ? input.data.paperId! : null,
    name: input.data.name, size: input.data.size, contentType: input.data.contentType,
    objectPath: storage.normalizeObjectEntityPath(uploadUrl),
  });
  res.status(201).json(ReserveTeamUploadResponse.parse({ id, uploadUrl }));
});
router.post(`${base}/assets/:assetId/complete`, async (req, res): Promise<void> => {
  const scope = await requireTeamWorkspace(req, res);
  if (!scope) return;
  const id = req.params.assetId;
  if (typeof id !== "string") { res.sendStatus(404); return; }
  const [row] = await db.select().from(teamAssets).where(and(
    eq(teamAssets.id, id), eq(teamAssets.ownerId, scope.ownerId),
    eq(teamAssets.workspaceId, scope.workspaceId), isNull(teamAssets.deletedAt),
  ));
  if (!row) { res.status(404).json({ error: "Upload not found." }); return; }
  if (!row.complete) {
    const file = await storage.getObjectEntityFile(row.objectPath);
    const [metadata] = await file.getMetadata();
    if (Number(metadata.size) !== row.size) { res.status(400).json({ error: "The upload is incomplete or the file size has changed." }); return; }
    // Read/copy the exact verified generation, not a mutable signed-PUT target.
    const source = file.bucket.file(file.name, { generation: metadata.generation });
    if (row.kind === "snapshot") {
      if (row.size > snapshotLimit) { res.sendStatus(413); return; }
      try {
        const [bytes] = await source.download();
        const snapshot = JSON.parse(bytes.toString("utf8")) as { version?: unknown; values?: unknown };
        if (snapshot.version !== 1 || !snapshot.values || typeof snapshot.values !== "object" || Array.isArray(snapshot.values)) throw new Error();
        for (const [key, value] of Object.entries(snapshot.values)) {
          if (!/^loom-(?:paper-designs|sheet|quality-names|paper-quality-names|paper-choices|paper-quality-choices|workspace-tabs|workspace-beams|sales-pick-charges|sales-fabric-pricing)-v[12](?::[a-zA-Z0-9_-]+)*$/.test(key) || typeof value !== "string") throw new Error();
          JSON.parse(value);
        }
      } catch { res.status(400).json({ error: "The paper data could not be read. No existing version was changed." }); return; }
    }
    // A still-valid presigned upload URL must never be able to rewrite a
    // committed paper or attachment after completion/revocation.
    const root = storage.getPrivateObjectDir().replace(/^\/+|\/+$/g, "");
    const slash = root.indexOf("/");
    if (slash < 1) throw new Error("Invalid private storage path");
    const sealedId = randomUUID();
    const finalName = `${root.slice(slash + 1)}/team-sealed/${sealedId}`;
    const destination = objectStorageClient.bucket(root.slice(0, slash)).file(finalName);
    await source.copy(destination, { preconditionOpts: { ifGenerationMatch: 0 } });
    await db.update(teamAssets).set({
      complete: true,
      objectPath: `/objects/team-sealed/${sealedId}`,
    }).where(and(eq(teamAssets.id, id), eq(teamAssets.complete, false)));
    // The staging upload is no longer referenced; cleanup failure must not
    // invalidate a successfully sealed file.
    await source.delete({ ignoreNotFound: true }).catch(() => req.log.warn("Upload staging cleanup deferred"));
  }
  res.json(CompleteTeamUploadResponse.parse(publicFile(row)));
});
router.get(`${base}/assets/:assetId`, async (req, res): Promise<void> => {
  const scope = await requireTeamWorkspace(req, res);
  if (!scope) return;
  const id = req.params.assetId;
  if (typeof id !== "string") { res.sendStatus(404); return; }
  const [row] = await db.select().from(teamAssets).where(and(
    eq(teamAssets.id, id), eq(teamAssets.ownerId, scope.ownerId),
    eq(teamAssets.workspaceId, scope.workspaceId), eq(teamAssets.complete, true), isNull(teamAssets.deletedAt),
  ));
  if (!row) { res.status(404).json({ error: "File not found." }); return; }
  const file = await storage.getObjectEntityFile(row.objectPath);
  const image = /^image\/(bmp|jpeg|png)$/i.test(row.contentType);
  res.set({
    "Content-Type": row.kind === "snapshot" ? "application/json" : image ? row.contentType : "application/octet-stream",
    "Content-Disposition": `${image || row.kind === "snapshot" ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(row.name).replace(/'/g, "%27")}`,
    "Content-Length": String(row.size), "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox", "Cache-Control": "private, no-store",
  });
  file.createReadStream().on("error", () => { if (!res.headersSent) res.sendStatus(503); else res.destroy(); }).pipe(res);
});
router.delete(`${base}/assets/:assetId`, async (req, res): Promise<void> => {
  const scope = await requireTeamWorkspace(req, res);
  if (!scope) return;
  const id = req.params.assetId;
  if (typeof id !== "string") { res.sendStatus(404); return; }
  const rows = await db.update(teamAssets).set({ deletedAt: new Date() }).where(and(
    eq(teamAssets.id, id), eq(teamAssets.ownerId, scope.ownerId), eq(teamAssets.workspaceId, scope.workspaceId),
    eq(teamAssets.kind, "attachment"),
  )).returning({ id: teamAssets.id });
  if (!rows.length) { res.status(404).json({ error: "File not found." }); return; }
  res.sendStatus(204);
});
export default router;
