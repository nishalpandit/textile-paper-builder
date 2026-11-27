import { randomBytes, randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import { and, desc, eq, lt } from "drizzle-orm";
import { db, teams, yarnManagers, yarnManagerSessions, teamYarnCatalogues, designerSessions, yarnPurchases, companyModuleVersions } from "@workspace/db";
import stockRouter from "./yarn-stock";
import {
  CreateYarnManagerBody, CreateYarnManagerResponse, ListYarnManagersResponse,
  UpdateYarnManagerBody, UpdateYarnManagerParams, UpdateYarnManagerResponse, DeleteYarnManagerParams,
  LoginYarnManagerBody, LoginYarnManagerResponse, GetYarnCatalogueResponse, SaveYarnCatalogueBody, SaveYarnCatalogueResponse,
} from "@workspace/api-zod";
import { consumeLoginAttempt, digest, hashDesignerPassword, readDesignerToken, requireTeam, setDesignerCookie, sessionLifetime, verifyDesignerPassword } from "../lib/team-auth";
import { publishTeamEvent } from "../lib/team-events";

const router: IRouter = Router();
router.use(stockRouter);
const member = (r: typeof yarnManagers.$inferSelect) => ({
  id: r.id, managerNumber: r.managerNumber, role: r.role, name: r.name, loginId: r.loginId, workLocation: r.workLocation,
  disabled: r.disabled, canDelete: !r.used, createdAt: r.createdAt.toISOString(),
});
router.get("/team/yarn-managers", async (req, res): Promise<void> => {
  const admin = await requireTeam(req, res, true); if (!admin) return;
  const role = req.query.role ?? "yarn_manager";
  if (!["yarn_manager", "matching_manager", "loom_manager"].includes(String(role))) { res.status(400).json({ error: "Choose a valid workspace role." }); return; }
  const rows = await db.select().from(yarnManagers).where(eq(yarnManagers.ownerId, admin.ownerId)).orderBy(desc(yarnManagers.managerNumber));
  res.json(ListYarnManagersResponse.parse({ managers: rows.filter(r => !r.deleted && r.role === role).map(member), nextManagerNumber: (rows[0]?.managerNumber ?? 0) + 1 }));
});
router.post("/team/yarn-managers", async (req, res): Promise<void> => {
  const admin = await requireTeam(req, res, true); if (!admin) return;
  const input = CreateYarnManagerBody.safeParse(req.body);
  if (!input.success || input.data.name.trim().length < 2) { res.status(400).json({ error: "Enter a name, work location and a valid password." }); return; }
  const role = input.data.role ?? "yarn_manager";
  const hash = await hashDesignerPassword(input.data.password);
  const created = await db.transaction(async tx => {
    await tx.select().from(teams).where(eq(teams.ownerId, admin.ownerId)).for("no key update");
    const [last] = await tx.select().from(yarnManagers).where(eq(yarnManagers.ownerId, admin.ownerId)).orderBy(desc(yarnManagers.managerNumber)).limit(1);
    const number = (last?.managerNumber ?? 0) + 1;
    const prefix = role === "matching_manager" ? "mc" : role === "loom_manager" ? "lm" : "ym";
    const stem = `${prefix}${number}${input.data.name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "") || "manager"}`.slice(0, 52);
    for (let i = 0; i < 8; i++) {
      const loginId = stem + (i ? `-${randomBytes(4).toString("hex")}` : "");
      const [row] = await tx.insert(yarnManagers).values({
        id: randomUUID(), ownerId: admin.ownerId, managerNumber: number, role, loginId,
        name: input.data.name.trim(), passwordHash: hash, workLocation: input.data.workLocation,
      }).onConflictDoNothing({ target: yarnManagers.loginId }).returning();
      if (row) return row;
    }
    return null;
  });
  if (!created) { res.status(503).json({ error: "Could not assign a login ID. Try again." }); return; }
  res.status(201).json(CreateYarnManagerResponse.parse(member(created)));
});
router.patch("/team/yarn-managers/:managerId", async (req, res): Promise<void> => {
  const admin = await requireTeam(req, res, true); if (!admin) return;
  const params = UpdateYarnManagerParams.safeParse(req.params), input = UpdateYarnManagerBody.safeParse(req.body);
  if (!params.success || !input.success || !Object.keys(input.data).length || (input.data.name !== undefined && input.data.name.trim().length < 2)) { res.status(400).json({ error: "Enter a valid manager update." }); return; }
  const patch = input.data, passwordHash = patch.password ? await hashDesignerPassword(patch.password) : undefined;
  const row = await db.transaction(async tx => {
    const [updated] = await tx.update(yarnManagers).set({
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.disabled !== undefined ? { disabled: patch.disabled } : {}),
      ...(passwordHash ? { passwordHash } : {}),
    }).where(and(eq(yarnManagers.id, params.data.managerId), eq(yarnManagers.ownerId, admin.ownerId), eq(yarnManagers.deleted, false))).returning();
    if (updated && (passwordHash || patch.disabled)) await tx.delete(yarnManagerSessions).where(eq(yarnManagerSessions.managerId, updated.id));
    return updated;
  });
  if (!row) { res.status(404).json({ error: "Manager not found." }); return; }
  res.json(UpdateYarnManagerResponse.parse(member(row)));
});
router.delete("/team/yarn-managers/:managerId", async (req, res): Promise<void> => {
  const admin = await requireTeam(req, res, true); if (!admin) return;
  const params = DeleteYarnManagerParams.safeParse(req.params);
  if (!params.success) { res.sendStatus(404); return; }
  const [row] = await db.update(yarnManagers).set({ deleted: true, disabled: true, name: "Deleted manager", passwordHash: "" })
    .where(and(eq(yarnManagers.ownerId, admin.ownerId), eq(yarnManagers.id, params.data.managerId), eq(yarnManagers.deleted, false), eq(yarnManagers.used, false))).returning({ id: yarnManagers.id });
  if (!row) { res.status(409).json({ error: "Only unused accounts can be deleted. Pause a used account instead." }); return; }
  res.sendStatus(204);
});
router.post("/team/yarn-manager-login", async (req, res): Promise<void> => {
  if (getAuth(req).userId) { res.status(409).json({ error: "Sign out of your admin account first." }); return; }
  const input = LoginYarnManagerBody.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: "Enter your account ID and password." }); return; }
  const loginId = input.data.loginId.trim().toLowerCase();
  if (!await consumeLoginAttempt(`manager-ip:${req.ip}`, 100) || !await consumeLoginAttempt(`manager:${loginId}`, 10)) { res.status(429).json({ error: "Too many attempts. Try again in 15 minutes." }); return; }
  const [row] = await db.select().from(yarnManagers).where(eq(yarnManagers.loginId, loginId));
  if (!await verifyDesignerPassword(input.data.password, row?.passwordHash || undefined) || !row || row.role !== (input.data.role ?? "yarn_manager") || row.disabled || row.deleted) { res.status(401).json({ error: "The ID, password or selected workspace is incorrect, or access is paused." }); return; }
  const token = randomBytes(32).toString("hex");
  const saved = await db.transaction(async tx => {
    const [current] = await tx.select().from(yarnManagers).where(eq(yarnManagers.id, row.id)).for("update");
    if (!current || current.disabled || current.deleted || current.passwordHash !== row.passwordHash) return false;
    await tx.update(yarnManagers).set({ used: true }).where(eq(yarnManagers.id, row.id));
    const previous = readDesignerToken(req);
    if (previous) {
      await tx.delete(designerSessions).where(eq(designerSessions.tokenHash, digest(previous)));
      await tx.delete(yarnManagerSessions).where(eq(yarnManagerSessions.tokenHash, digest(previous)));
    }
    await tx.insert(yarnManagerSessions).values({ tokenHash: digest(token), managerId: row.id, expiresAt: new Date(Date.now() + sessionLifetime) });
    await tx.delete(yarnManagerSessions).where(lt(yarnManagerSessions.expiresAt, new Date()));
    return true;
  });
  if (!saved) { res.status(401).json({ error: "Account changed. Sign in again." }); return; }
  setDesignerCookie(req, res, token);
  res.json(LoginYarnManagerResponse.parse({ id: row.id, ownerId: row.ownerId, workspaceId: row.role === "matching_manager" ? "matching" : row.role === "loom_manager" ? "loom-shed" : "yarn-library", role: row.role, name: row.name }));
});
router.get("/team/yarn-catalogue", async (req, res): Promise<void> => {
  const who = await requireTeam(req, res); if (!who) return;
  // Company designers need the full catalogue to select the correct yarn.
  // Mutations and purchase history remain restricted below.
  const [row] = await db.select().from(teamYarnCatalogues).where(eq(teamYarnCatalogues.ownerId, who.ownerId));
  res.json(GetYarnCatalogueResponse.parse(row ?? { revision: 0, yarns: [] }));
});
router.put("/team/yarn-catalogue", async (req, res): Promise<void> => {
  const who = await requireTeam(req, res); if (!who) return;
  if (who.role !== "admin" && who.role !== "yarn_manager") { res.sendStatus(403); return; }
  if (req.get("X-Textile-Team") !== who.ownerId) { res.status(409).json({ error: "The active company changed. Reopen your workspace." }); return; }
  const input = SaveYarnCatalogueBody.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: "Enter a valid yarn library." }); return; }
  const ids = new Set(), labels = new Set();
  for (const yarn of input.data.yarns) {
    const label = JSON.stringify([yarn.name.trim().toLowerCase(), yarn.denier]);
    if (!yarn.name.trim() || ids.has(yarn.id) || labels.has(label) || [yarn.denier,yarn.rate,yarn.gstPercent,yarn.transportation].some(n => n != null && Math.abs(n * 100 - Math.round(n * 100)) > .0001)) { res.status(400).json({ error: "Remove duplicate or invalid yarn entries." }); return; }
    ids.add(yarn.id); labels.add(label);
  }
  const result = await db.transaction(async tx => {
    await tx.insert(teamYarnCatalogues).values({ ownerId: who.ownerId }).onConflictDoNothing();
    const [current] = await tx.select().from(teamYarnCatalogues).where(eq(teamYarnCatalogues.ownerId, who.ownerId)).for("update");
    if (current!.revision !== input.data.expectedRevision) return null;
    const purchased = await tx.select({ yarnId: yarnPurchases.yarnId }).from(yarnPurchases)
      .where(eq(yarnPurchases.ownerId, who.ownerId)).groupBy(yarnPurchases.yarnId);
    const retainedIds = new Set(input.data.yarns.map(y => y.id));
    if (purchased.some(y => !retainedIds.has(y.yarnId))) return { protectedHistory: true } as const;
    // Older installed clients omit newer attributes. Preserve them unless the
    // client explicitly sends a replacement (including an empty string to clear).
    const existingYarns = new Map(GetYarnCatalogueResponse.parse(current).yarns.map(y => [y.id, y]));
    const nextYarns = input.data.yarns.map(y => {
      const previous = existingYarns.get(y.id);
      const attributes = Object.fromEntries((["filament", "tpm", "color", "shadeNo", "lotNo"] as const)
        .map(key => [key, y[key] ?? previous?.[key]] as const)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => [key, value!.trim()]));
      return { ...y, ...attributes, name: y.name.trim() };
    });
    const [updated] = await tx.update(teamYarnCatalogues).set({ revision: current!.revision + 1, yarns: nextYarns })
      .where(eq(teamYarnCatalogues.ownerId, who.ownerId)).returning();
    await tx.insert(companyModuleVersions).values({
      ownerId: who.ownerId, moduleId: "yarn-library", revision: updated!.revision, content: JSON.stringify(nextYarns),
    });
    await tx.update(teams).set({ yarnNames: [...new Set(input.data.yarns.map(y => y.name.trim()))] }).where(eq(teams.ownerId, who.ownerId));
    return updated;
  });
  if (!result) { res.status(409).json({ error: "The company library changed elsewhere. Both copies are safe. Choose a copy in Yarn Library sync.", code: "LOOM_REVISION_CONFLICT" }); return; }
  if ("protectedHistory" in result) { res.status(409).json({ error: "A yarn with purchase history cannot be deleted or reset. Keep purchased yarns in the library to preserve stock records." }); return; }
  await publishTeamEvent({ ownerId: who.ownerId, workspaceId: "yarn-library", resource: "yarn-library", revision: result.revision });
  res.json(SaveYarnCatalogueResponse.parse(result));
});
export default router;
