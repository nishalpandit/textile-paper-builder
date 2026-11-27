import { Router, json, type IRouter, type Request, type Response } from "express";
import { eq } from "drizzle-orm";
import { db, companyLoomSheds, companyLoomVersions } from "@workspace/db";
import { SaveCompanyLoomShedBody, GetCompanyLoomShedResponse } from "@workspace/api-zod";
import { requireTeam, assertTeamOrigin } from "../lib/team-auth";
import { accountForSession } from "./account";
import { readDesktopProof } from "../lib/desktop-proof";
import { validateLoomContent } from "../lib/loom-shed-content";
import { canOpenCompanyModule } from "../lib/team-permissions";
import { publishTeamEvent } from "../lib/team-events";

export const nativeLoomRouter: IRouter = Router();
const router: IRouter = Router();
const publicCopy = (row?: { revision: number; content: string | null; updatedAt: Date }) =>
  GetCompanyLoomShedResponse.parse({ revision: row?.revision ?? 0, content: row?.content ?? null, updatedAt: row?.updatedAt.toISOString() ?? null });

export async function companySyncOwner(req: Request, res: Response, native: boolean, moduleId: string = "loom-shed") {
  res.set("Cache-Control", "private, no-store");
  if (!native) {
    const identity = await requireTeam(req, res);
    if (!identity) return null;
    if (!canOpenCompanyModule(identity.role, moduleId)) { res.status(403).json({ error: "This account cannot open the selected workspace." }); return null; }
    if (req.method === "PUT" && (!assertTeamOrigin(req, res) || req.get("X-Textile-Team") !== identity.ownerId)) {
      if (!res.headersSent) res.status(409).json({ error: "The active account changed. Reopen your company workspace." });
      return null;
    }
    return identity.ownerId;
  }
  const token = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  const proof = readDesktopProof(token, "desktop-session");
  if (!proof) { res.status(401).json({ error: "Sign in from the Windows app again." }); return null; }
  try {
    const account = await accountForSession(proof.userId, proof.sessionId);
    if (!account) { res.status(401).json({ error: "Your desktop account is no longer active." }); return null; }
    return account.id;
  } catch {
    req.log.warn("Loom Shed desktop identity verification unavailable");
    res.status(503).json({ error: "Account verification is unavailable. Your local machines are safe." });
    return null;
  }
}
function mount(target: IRouter, path: string, native: boolean) {
  target.get(path, async (req, res): Promise<void> => {
    const ownerId = await companySyncOwner(req, res, native);
    if (!ownerId) return;
    const [row] = await db.select().from(companyLoomSheds).where(eq(companyLoomSheds.ownerId, ownerId));
    res.json(publicCopy(row));
  });
  target.put(path, json({ limit: "5mb" }), async (req, res): Promise<void> => {
    const ownerId = await companySyncOwner(req, res, native);
    if (!ownerId) return;
    const input = SaveCompanyLoomShedBody.safeParse(req.body);
    if (!input.success) { res.status(400).json({ error: "A valid Loom Shed copy and expected revision are required." }); return; }
    try { validateLoomContent(input.data.content); }
    catch { res.status(400).json({ error: "The Loom Shed copy is invalid. No online data was changed." }); return; }
    const saved = await db.transaction(async tx => {
      await tx.insert(companyLoomSheds).values({ ownerId }).onConflictDoNothing();
      const [current] = await tx.select().from(companyLoomSheds).where(eq(companyLoomSheds.ownerId, ownerId)).for("update");
      if (current!.content === input.data.content) return current!;
      if (current!.revision !== input.data.expectedRevision) return null;
      const revision = current!.revision + 1, updatedAt = new Date();
      await tx.insert(companyLoomVersions).values({ ownerId, revision, content: input.data.content, updatedAt });
      const [next] = await tx.update(companyLoomSheds).set({ revision, content: input.data.content, updatedAt })
        .where(eq(companyLoomSheds.ownerId, ownerId)).returning();
      return next!;
    });
    if (!saved) { res.status(409).json({ error: "Another computer saved a newer Loom Shed. Both copies are safe.", code: "LOOM_REVISION_CONFLICT" }); return; }
    if (saved.content === input.data.content) {
      await publishTeamEvent({ ownerId, workspaceId: "loom-shed", resource: "loom-shed", revision: saved.revision });
    }
    res.json(publicCopy(saved));
  });
}
mount(router, "/team/loom-shed", false);
mount(nativeLoomRouter, "/desktop/loom-shed", true);
export default router;
