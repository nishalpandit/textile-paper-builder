import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { Request, Response } from "express";
import { getAuth } from "@clerk/express";
import { and, eq, gt, sql } from "drizzle-orm";
import { db, teams, designers, designerSessions, teamLoginLimits, yarnManagers, yarnManagerSessions } from "@workspace/db";
import type { TeamIdentity } from "@workspace/api-zod";
import { accountForSession } from "../routes/account";
import { getClerkProxyHost } from "../middlewares/clerkProxyMiddleware";
import { claimDesignerWorkspace, liveDesigner } from "./designer-lifecycle";

const derive = promisify(scrypt);
export const sessionCookie = "textile_designer_session";
// Staff accounts use a persistent desktop cookie. Active sessions renew before
// they expire; an explicit logout or admin revocation still ends them at once.
export const sessionLifetime = 365 * 86400_000;
const sessionRenewalWindow = 30 * 86400_000;
export const digest = (value: string) => createHash("sha256").update(value).digest("hex");

export async function hashDesignerPassword(password: string, salt = randomBytes(16).toString("hex")) {
  const key = await derive(password, salt, 64) as Buffer;
  return `scrypt:${salt}:${key.toString("hex")}`;
}
export async function verifyDesignerPassword(password: string, stored?: string) {
  // The missing-account path performs the same expensive derivation.
  const [, salt, expected] = (stored ?? `scrypt:${"0".repeat(32)}:${"0".repeat(128)}`).split(":");
  const actual = await hashDesignerPassword(password, salt);
  const a = Buffer.from(actual.split(":")[2]!, "hex");
  const b = Buffer.from(expected!, "hex");
  return a.length === b.length && timingSafeEqual(a, b) && !!stored;
}
export function readDesignerToken(req: Request) {
  const value = req.headers.cookie?.split(";").map(item => item.trim()).find(item => item.startsWith(`${sessionCookie}=`))?.slice(sessionCookie.length + 1);
  return value && /^[a-f0-9]{64}$/.test(value) ? value : null;
}
export function setDesignerCookie(req: Request, res: Response, token: string, maxAge = sessionLifetime) {
  res.cookie(sessionCookie, token, {
    httpOnly: true, secure: req.secure || req.get("x-forwarded-proto") === "https" || process.env.NODE_ENV === "production",
    sameSite: "lax", path: "/api/team", maxAge,
  });
}
export function assertTeamOrigin(req: Request, res: Response) {
  try {
    if (!req.headers.origin || new URL(req.headers.origin).host !== getClerkProxyHost(req)) throw new Error();
    return true;
  } catch {
    res.status(403).json({ error: "Complete this action from the Textile Paper Builder website." });
    return false;
  }
}
export async function teamIdentity(req: Request, res: Response): Promise<TeamIdentity | null> {
  const auth = getAuth(req);
  if (auth.userId && auth.sessionId) {
    const account = await accountForSession(auth.userId, auth.sessionId);
    if (!account) return null;
    const previousDesigner = readDesignerToken(req);
    if (previousDesigner) {
      await db.delete(designerSessions).where(eq(designerSessions.tokenHash, digest(previousDesigner)));
      await db.delete(yarnManagerSessions).where(eq(yarnManagerSessions.tokenHash, digest(previousDesigner)));
    }
    await db.insert(teams).values({ ownerId: account.id }).onConflictDoNothing();
    return { id: account.id, ownerId: account.id, workspaceId: "main", name: account.name, role: "admin" };
  }
  const token = readDesignerToken(req);
  if (!token) return null;
  const now = new Date();
  const [row] = await db.select({ designer: designers, expiresAt: designerSessions.expiresAt }).from(designerSessions)
    .innerJoin(designers, eq(designerSessions.designerId, designers.id))
    .where(and(eq(designerSessions.tokenHash, digest(token)), gt(designerSessions.expiresAt, now), eq(designers.disabled, false)));
  if (row) {
    if (row.expiresAt.getTime() - now.getTime() < sessionRenewalWindow) {
      await db.update(designerSessions).set({ expiresAt: new Date(Date.now() + sessionLifetime) })
        .where(eq(designerSessions.tokenHash, digest(token)));
      setDesignerCookie(req, res, token);
    }
    return { id: row.designer.id, ownerId: row.designer.ownerId, workspaceId: row.designer.id, name: row.designer.name, role: "designer" };
  }
  const [manager] = await db.select({ manager: yarnManagers, expiresAt: yarnManagerSessions.expiresAt }).from(yarnManagerSessions)
    .innerJoin(yarnManagers, eq(yarnManagerSessions.managerId, yarnManagers.id))
    .where(and(eq(yarnManagerSessions.tokenHash, digest(token)), gt(yarnManagerSessions.expiresAt, now), eq(yarnManagers.disabled, false), eq(yarnManagers.deleted, false)));
  if (!manager) return null;
  if (manager.expiresAt.getTime() - now.getTime() < sessionRenewalWindow) {
    await db.update(yarnManagerSessions).set({ expiresAt: new Date(Date.now() + sessionLifetime) })
      .where(eq(yarnManagerSessions.tokenHash, digest(token)));
    setDesignerCookie(req, res, token);
  }
  return { id: manager.manager.id, ownerId: manager.manager.ownerId, workspaceId: manager.manager.role === "matching_manager" ? "matching" : manager.manager.role === "loom_manager" ? "loom-shed" : "yarn-library", name: manager.manager.name, role: manager.manager.role };
}
export async function requireTeam(req: Request, res: Response, admin = false) {
  const identity = await teamIdentity(req, res);
  if (!identity) { res.status(401).json({ error: "Sign in to your account again." }); return null; }
  if (req.get("X-Textile-Team") && req.get("X-Textile-Team") !== identity.ownerId) {
    res.status(409).json({ error: "The active account changed. Reopen the correct team page." }); return null;
  }
  if (admin && identity.role !== "admin") { res.status(403).json({ error: "Only your studio admin can use this feature." }); return null; }
  return identity;
}
export async function requireTeamWorkspace(req: Request, res: Response) {
  const identity = await requireTeam(req, res);
  if (!identity) return null;
  if (identity.role !== "admin" && identity.role !== "designer") { res.status(403).json({ error: "This account cannot open Designer workspaces." }); return null; }
  if (!["GET", "HEAD"].includes(req.method) && req.get("X-Textile-Team") !== identity.ownerId) {
    res.status(409).json({ error: "The active account changed. Reopen the correct workspace." }); return null;
  }
  const id = req.params.workspaceId;
  if (typeof id !== "string" || !/^(main|[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})$/.test(id)) {
    res.status(404).json({ error: "Workspace not found." }); return null;
  }
  if (identity.role === "designer" && id !== identity.workspaceId) {
    res.status(404).json({ error: "Workspace not found." }); return null;
  }
  if (identity.role === "admin" && id !== "main") {
    const member = ["GET", "HEAD"].includes(req.method)
      ? (await db.select({ id: designers.id }).from(designers).where(and(eq(designers.id, id), eq(designers.ownerId, identity.ownerId), liveDesigner)))[0]
      : await claimDesignerWorkspace(identity.ownerId, id);
    if (!member) { res.status(404).json({ error: "Workspace not found." }); return null; }
  }
  return { ...identity, workspaceId: id, key: `${identity.ownerId}:${id}` };
}
export async function consumeLoginAttempt(key: string, maximum: number) {
  const now = new Date();
  const expiresAt = new Date(Date.now() + 15 * 60_000);
  const [limit] = await db.insert(teamLoginLimits).values({ key: digest(key), count: 1, expiresAt })
    .onConflictDoUpdate({
      target: teamLoginLimits.key,
      set: {
        count: sql`CASE WHEN ${teamLoginLimits.expiresAt} < ${now} THEN 1 ELSE ${teamLoginLimits.count} + 1 END`,
        expiresAt: sql`CASE WHEN ${teamLoginLimits.expiresAt} < ${now} THEN ${expiresAt} ELSE ${teamLoginLimits.expiresAt} END`,
      },
    }).returning();
  return limit!.count <= maximum;
}
