import { randomBytes, randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import { and, eq, getTableColumns, lt } from "drizzle-orm";
import { db, designers, designerSessions, teamLoginLimits, teams, yarnManagerSessions, teamYarnCatalogues } from "@workspace/db";
import {
  CreateTeamDesignerBody, UpdateTeamDesignerBody, LoginDesignerBody, PublishTeamYarnNamesBody,
  GetTeamIdentityResponse, ListTeamDesignersResponse, CreateTeamDesignerResponse, UpdateTeamDesignerResponse,
  GetTeamYarnNamesResponse,
  DeleteTeamDesignerParams, OpenTeamDesignerWorkspaceParams,
} from "@workspace/api-zod";
import {
  assertTeamOrigin, consumeLoginAttempt, digest, hashDesignerPassword, readDesignerToken,
  requireTeam, sessionLifetime, setDesignerCookie, verifyDesignerPassword,
} from "../lib/team-auth";
import { resolveDesignerNumbers } from "../lib/designer-numbering";
import { insertWithDesignerLoginId } from "../lib/designer-login-id";
import { canDeleteDesigner, claimDesignerWorkspace, deleteUnusedDesigner, liveDesigner } from "../lib/designer-lifecycle";
import cloudRouter from "./team-cloud";
import yarnManagerRouter from "./yarn-managers";

const router: IRouter = Router();
const publicDesigner = (row: typeof designers.$inferSelect, designerNumber: number, canDelete: boolean) => ({
  id: row.id, designerNumber, loginId: row.loginId, name: row.name, disabled: row.disabled, createdAt: row.createdAt.toISOString(),
  canDelete,
  ...(row.workLocation ? { workLocation: row.workLocation } : {}),
});
const numberingRows = (client: Pick<typeof db, "select">, ownerId: string) =>
  client.select({ id: designers.id, designerNumber: designers.designerNumber }).from(designers)
    .where(eq(designers.ownerId, ownerId)).orderBy(designers.createdAt, designers.id);
router.use("/team", (req, res, next) => {
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  if ((req.headers.origin || !["GET", "HEAD", "OPTIONS"].includes(req.method)) && !assertTeamOrigin(req, res)) return;
  next();
});
router.post("/team/designer-login", async (req, res): Promise<void> => {
  if (getAuth(req).userId) { res.status(409).json({ error: "Sign out of your admin account before signing in as a designer." }); return; }
  const input = LoginDesignerBody.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: "Enter a valid account ID and password." }); return; }
  const loginId = input.data.loginId.trim().toLowerCase();
  if (!await consumeLoginAttempt(`ip:${req.ip}`, 100) || !await consumeLoginAttempt(`login:${loginId}`, 10)) {
    res.set("Retry-After", "900").status(429).json({ error: "Too many attempts. Try again in 15 minutes." }); return;
  }
  const [designer] = await db.select().from(designers).where(eq(designers.loginId, loginId));
  const verified = await verifyDesignerPassword(input.data.password, designer?.passwordHash || undefined);
  if (!designer || !verified || designer.disabled) { res.status(401).json({ error: "The ID or password is incorrect, or your admin has disabled access." }); return; }
  // Serialize login with password resets/revocations: an old password cannot
  // produce a live session after the administrator has revoked that password.
  const token = randomBytes(32).toString("hex");
  const created = await db.transaction(async tx => {
    const [current] = await tx.select().from(designers).where(eq(designers.id, designer.id)).for("update");
    if (!current || current.disabled || current.passwordHash !== designer.passwordHash) return false;
    if (current.lifecycle === "unused") await tx.update(designers).set({ lifecycle: "in_use" }).where(eq(designers.id, current.id));
    const previous = readDesignerToken(req);
    if (previous) {
      await tx.delete(designerSessions).where(eq(designerSessions.tokenHash, digest(previous)));
      await tx.delete(yarnManagerSessions).where(eq(yarnManagerSessions.tokenHash, digest(previous)));
    }
    await tx.insert(designerSessions).values({ tokenHash: digest(token), designerId: designer.id, expiresAt: new Date(Date.now() + sessionLifetime) });
    await tx.delete(teamLoginLimits).where(eq(teamLoginLimits.key, digest(`login:${loginId}`)));
    await tx.delete(designerSessions).where(lt(designerSessions.expiresAt, new Date()));
    await tx.delete(teamLoginLimits).where(lt(teamLoginLimits.expiresAt, new Date()));
    return true;
  });
  if (!created) { res.status(401).json({ error: "The account changed. Sign in again." }); return; }
  setDesignerCookie(req, res, token);
  res.json(GetTeamIdentityResponse.parse({ id: designer.id, ownerId: designer.ownerId, workspaceId: designer.id, name: designer.name, role: "designer" }));
});
router.post("/team/designer-logout", async (req, res): Promise<void> => {
  const token = readDesignerToken(req);
  if (token) {
    await db.delete(designerSessions).where(eq(designerSessions.tokenHash, digest(token)));
    await db.delete(yarnManagerSessions).where(eq(yarnManagerSessions.tokenHash, digest(token)));
  }
  setDesignerCookie(req, res, "", 0);
  res.sendStatus(204);
});
router.get("/team/identity", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res);
  if (identity) res.json(GetTeamIdentityResponse.parse(identity));
});
router.get("/team/designers", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res, true);
  if (!identity) return;
  const rows = await db.select({ ...getTableColumns(designers), canDelete: canDeleteDesigner })
    .from(designers).where(eq(designers.ownerId, identity.ownerId)).orderBy(designers.createdAt, designers.id);
  const { numbers, next } = resolveDesignerNumbers(rows);
  res.json(ListTeamDesignersResponse.parse({
    designers: rows.filter(row => row.lifecycle !== "deleted").map(row => publicDesigner(row, numbers.get(row.id)!, row.canDelete)),
    nextDesignerNumber: next,
  }));
});
router.post("/team/designers", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res, true);
  if (!identity) return;
  const input = CreateTeamDesignerBody.safeParse(req.body);
  if (!input.success || input.data.name.trim().length < 2) { res.status(400).json({ error: "Enter a designer name, choose Office or Home, and provide a valid password." }); return; }
  const { name, workLocation, password } = input.data;
  // Older clients can open a local workspace without the new registration
  // step. Never certify an account created by those clients as unused.
  const tracksWorkspaceOpening = req.get("X-Textile-Designer-Lifecycle") === "1";
  const passwordHash = await hashDesignerPassword(password);
  const created = await db.transaction(async tx => {
    // Serialize numbering for this owner only; two tabs cannot claim a number.
    await tx.select({ ownerId: teams.ownerId }).from(teams).where(eq(teams.ownerId, identity.ownerId)).for("no key update");
    const existing = await numberingRows(tx, identity.ownerId);
    const { numbers, next } = resolveDesignerNumbers(existing);
    const id = randomUUID();
    const row = await insertWithDesignerLoginId(next, name, async loginId => {
      const [inserted] = await tx.insert(designers).values({
        id, ownerId: identity.ownerId, designerNumber: next, loginId,
        name: name.trim(), workLocation, passwordHash, lifecycle: tracksWorkspaceOpening ? "unused" : "in_use",
      }).onConflictDoNothing({ target: designers.loginId }).returning();
      return inserted;
    });
    if (!row) return null;
    for (const legacy of existing) {
      if (legacy.designerNumber === null) {
        await tx.update(designers).set({ designerNumber: numbers.get(legacy.id)! })
          .where(and(eq(designers.ownerId, identity.ownerId), eq(designers.id, legacy.id)));
      }
    }
    return publicDesigner(row, next, tracksWorkspaceOpening);
  });
  if (!created) { res.status(503).json({ error: "Could not assign a login ID. No designer was created. Try again." }); return; }
  res.status(201).json(CreateTeamDesignerResponse.parse(created));
});
router.patch("/team/designers/:designerId", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res, true);
  if (!identity) return;
  const input = UpdateTeamDesignerBody.safeParse(req.body);
  if (!input.success || !Object.keys(input.data).length || (input.data.name !== undefined && input.data.name.trim().length < 2)) {
    res.status(400).json({ error: "Enter a valid account update." }); return;
  }
  const id = req.params.designerId;
  if (typeof id !== "string") { res.sendStatus(404); return; }
  const patch = input.data;
  const passwordHash = patch.password ? await hashDesignerPassword(patch.password) : undefined;
  const row = await db.transaction(async tx => {
    const [updated] = await tx.update(designers).set({
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.disabled !== undefined ? { disabled: patch.disabled } : {}),
      ...(passwordHash ? { passwordHash } : {}),
    }).where(and(eq(designers.id, id), eq(designers.ownerId, identity.ownerId), liveDesigner)).returning();
    if (updated && (passwordHash || patch.disabled)) await tx.delete(designerSessions).where(eq(designerSessions.designerId, id));
    return updated;
  });
  if (!row) { res.status(404).json({ error: "Designer not found." }); return; }
  const number = row.designerNumber ?? resolveDesignerNumbers(await numberingRows(db, identity.ownerId)).numbers.get(id)!;
  const [eligibility] = await db.select({ canDelete: canDeleteDesigner }).from(designers)
    .where(and(eq(designers.id, id), eq(designers.ownerId, identity.ownerId), liveDesigner));
  if (!eligibility) { res.status(404).json({ error: "Designer not found." }); return; }
  res.json(UpdateTeamDesignerResponse.parse(publicDesigner(row, number, eligibility.canDelete)));
});
router.post("/team/designers/:designerId/open-workspace", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res, true);
  if (!identity) return;
  const params = OpenTeamDesignerWorkspaceParams.safeParse(req.params);
  if (!params.success || !await claimDesignerWorkspace(identity.ownerId, params.data.designerId)) {
    res.status(404).json({ error: "Designer not found." }); return;
  }
  res.sendStatus(204);
});
router.delete("/team/designers/:designerId", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res, true);
  if (!identity) return;
  const params = DeleteTeamDesignerParams.safeParse(req.params);
  if (!params.success) { res.status(404).json({ error: "Designer not found." }); return; }
  const result = await deleteUnusedDesigner(identity.ownerId, params.data.designerId);
  if (result === "missing") { res.status(404).json({ error: "Designer not found." }); return; }
  if (result === "protected") {
    res.status(409).json({ error: "Only verified unused accounts without papers or files can be deleted. Pause access instead." }); return;
  }
  res.sendStatus(204);
});
router.get("/team/yarn-names", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res);
  if (!identity) return;
  const [team] = await db.select({ names: teams.yarnNames }).from(teams).where(eq(teams.ownerId, identity.ownerId));
  const [catalogue] = await db.select().from(teamYarnCatalogues).where(eq(teamYarnCatalogues.ownerId, identity.ownerId));
  res.json(GetTeamYarnNamesResponse.parse(catalogue?.revision
    ? [...new Set((catalogue.yarns as { name: string }[]).map(y => y.name))]
    : team?.names ?? []));
});
router.put("/team/yarn-names", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res, true);
  if (!identity) return;
  const input = PublishTeamYarnNamesBody.safeParse(req.body);
  if (!input.success || input.data.names.some(name => !name.trim())) { res.status(400).json({ error: "Enter valid yarn names." }); return; }
  const names = [...new Set(input.data.names.map(name => name.trim()))];
  await db.update(teams).set({ yarnNames: names }).where(eq(teams.ownerId, identity.ownerId));
  res.json(GetTeamYarnNamesResponse.parse(names));
});
router.use(yarnManagerRouter);
router.use(cloudRouter);
router.use((error: unknown, req: import("express").Request, res: import("express").Response, _next: import("express").NextFunction) => {
  req.log.error({ errorType: error instanceof Error ? error.name : "Error" }, "Team service failed");
  if (!res.headersSent) res.status(503).json({ error: "The team service is temporarily unavailable. Your local work was not deleted. Try again." });
});
export default router;
