import { randomBytes, randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { getAuth } from "@clerk/express";
import { and, eq, lt } from "drizzle-orm";
import { db, designers, designerSessions, teamLoginLimits, teams } from "@workspace/db";
import {
  CreateTeamDesignerBody, UpdateTeamDesignerBody, LoginDesignerBody, PublishTeamYarnNamesBody,
  GetTeamIdentityResponse, ListTeamDesignersResponse, CreateTeamDesignerResponse, UpdateTeamDesignerResponse,
  GetTeamYarnNamesResponse,
} from "@workspace/api-zod";
import {
  assertTeamOrigin, consumeLoginAttempt, digest, hashDesignerPassword, readDesignerToken,
  requireTeam, sessionLifetime, setDesignerCookie, verifyDesignerPassword,
} from "../lib/team-auth";
import cloudRouter from "./team-cloud";

const router: IRouter = Router();
const publicDesigner = (row: typeof designers.$inferSelect) => ({
  id: row.id, loginId: row.loginId, name: row.name, disabled: row.disabled, createdAt: row.createdAt.toISOString(),
});
router.use("/team", (req, res, next) => {
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  if ((req.headers.origin || !["GET", "HEAD", "OPTIONS"].includes(req.method)) && !assertTeamOrigin(req, res)) return;
  next();
});
router.post("/team/designer-login", async (req, res): Promise<void> => {
  if (getAuth(req).userId) { res.status(409).json({ error: "डिज़ाइनर बनने से पहले एडमिन अकाउंट से लॉग आउट करें।" }); return; }
  const input = LoginDesignerBody.safeParse(req.body);
  if (!input.success) { res.status(400).json({ error: "सही अकाउंट आईडी और पासवर्ड भरें।" }); return; }
  const loginId = input.data.loginId.trim().toLowerCase();
  if (!await consumeLoginAttempt(`ip:${req.ip}`, 100) || !await consumeLoginAttempt(`login:${loginId}`, 10)) {
    res.set("Retry-After", "900").status(429).json({ error: "कई कोशिशें हो चुकी हैं। 15 मिनट बाद फिर कोशिश करें।" }); return;
  }
  const [designer] = await db.select().from(designers).where(eq(designers.loginId, loginId));
  const verified = await verifyDesignerPassword(input.data.password, designer?.passwordHash);
  if (!designer || !verified || designer.disabled) { res.status(401).json({ error: "आईडी या पासवर्ड गलत है, या एडमिन ने एक्सेस रोका है।" }); return; }
  // Serialize login with password resets/revocations: an old password cannot
  // produce a live session after the administrator has revoked that password.
  const token = randomBytes(32).toString("hex");
  const created = await db.transaction(async tx => {
    const [current] = await tx.select().from(designers).where(eq(designers.id, designer.id)).for("update");
    if (!current || current.disabled || current.passwordHash !== designer.passwordHash) return false;
    const previous = readDesignerToken(req);
    if (previous) await tx.delete(designerSessions).where(eq(designerSessions.tokenHash, digest(previous)));
    await tx.insert(designerSessions).values({ tokenHash: digest(token), designerId: designer.id, expiresAt: new Date(Date.now() + sessionLifetime) });
    await tx.delete(teamLoginLimits).where(eq(teamLoginLimits.key, digest(`login:${loginId}`)));
    await tx.delete(designerSessions).where(lt(designerSessions.expiresAt, new Date()));
    await tx.delete(teamLoginLimits).where(lt(teamLoginLimits.expiresAt, new Date()));
    return true;
  });
  if (!created) { res.status(401).json({ error: "अकाउंट में बदलाव हुआ है। फिर से लॉग इन करें।" }); return; }
  setDesignerCookie(req, res, token);
  res.json(GetTeamIdentityResponse.parse({ id: designer.id, ownerId: designer.ownerId, workspaceId: designer.id, name: designer.name, role: "designer" }));
});
router.post("/team/designer-logout", async (req, res): Promise<void> => {
  const token = readDesignerToken(req);
  if (token) await db.delete(designerSessions).where(eq(designerSessions.tokenHash, digest(token)));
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
  const rows = await db.select().from(designers).where(eq(designers.ownerId, identity.ownerId)).orderBy(designers.createdAt);
  res.json(ListTeamDesignersResponse.parse(rows.map(publicDesigner)));
});
router.post("/team/designers", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res, true);
  if (!identity) return;
  const input = CreateTeamDesignerBody.safeParse(req.body);
  if (!input.success || input.data.name.trim().length < 2) { res.status(400).json({ error: "नाम, आईडी और अक्षर-अंक वाला 8+ वर्ण का पासवर्ड भरें।" }); return; }
  const [row] = await db.insert(designers).values({
    id: randomUUID(), ownerId: identity.ownerId, loginId: input.data.loginId.toLowerCase(),
    name: input.data.name.trim(), passwordHash: await hashDesignerPassword(input.data.password),
  }).onConflictDoNothing().returning();
  if (!row) { res.status(409).json({ error: "यह अकाउंट आईडी उपलब्ध नहीं है। अपने स्टूडियो के नाम वाली अलग आईडी चुनें।" }); return; }
  res.status(201).json(CreateTeamDesignerResponse.parse(publicDesigner(row)));
});
router.patch("/team/designers/:designerId", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res, true);
  if (!identity) return;
  const input = UpdateTeamDesignerBody.safeParse(req.body);
  if (!input.success || !Object.keys(input.data).length || (input.data.name !== undefined && input.data.name.trim().length < 2)) {
    res.status(400).json({ error: "अकाउंट में करने वाला सही बदलाव भरें।" }); return;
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
    }).where(and(eq(designers.id, id), eq(designers.ownerId, identity.ownerId))).returning();
    if (updated && (passwordHash || patch.disabled)) await tx.delete(designerSessions).where(eq(designerSessions.designerId, id));
    return updated;
  });
  if (!row) { res.status(404).json({ error: "डिज़ाइनर नहीं मिला।" }); return; }
  res.json(UpdateTeamDesignerResponse.parse(publicDesigner(row)));
});
router.get("/team/yarn-names", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res);
  if (!identity) return;
  const [team] = await db.select({ names: teams.yarnNames }).from(teams).where(eq(teams.ownerId, identity.ownerId));
  res.json(GetTeamYarnNamesResponse.parse(team?.names ?? []));
});
router.put("/team/yarn-names", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res, true);
  if (!identity) return;
  const input = PublishTeamYarnNamesBody.safeParse(req.body);
  if (!input.success || input.data.names.some(name => !name.trim())) { res.status(400).json({ error: "सही यार्न नाम भेजें।" }); return; }
  const names = [...new Set(input.data.names.map(name => name.trim()))];
  await db.update(teams).set({ yarnNames: names }).where(eq(teams.ownerId, identity.ownerId));
  res.json(GetTeamYarnNamesResponse.parse(names));
});
router.use(cloudRouter);
router.use((error: unknown, req: import("express").Request, res: import("express").Response, _next: import("express").NextFunction) => {
  req.log.error({ errorType: error instanceof Error ? error.name : "Error" }, "Team service failed");
  if (!res.headersSent) res.status(503).json({ error: "टीम सेवा अभी उपलब्ध नहीं है। आपका लोकल काम नहीं मिटाया गया। फिर कोशिश करें।" });
});
export default router;
