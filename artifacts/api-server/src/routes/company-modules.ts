import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import { db, companyModules, companyModuleVersions } from "@workspace/db";
import { GetCompanyModuleParams, GetCompanyModuleResponse, SaveCompanyModuleBody } from "@workspace/api-zod";
import { companySyncOwner } from "./loom-shed";
import { validateCompanyModule } from "../lib/company-module-content";
import { publishTeamEvent } from "../lib/team-events";

const router: IRouter = Router();
export const nativeModuleRouter: IRouter = Router();
const publicCopy = (row?: { revision: number; content: string | null; updatedAt: Date }) =>
  GetCompanyModuleResponse.parse({ revision: row?.revision ?? 0, content: row?.content ?? null, updatedAt: row?.updatedAt.toISOString() ?? null });
function mount(target: IRouter, path: string, native: boolean) {
  target.get(path, async (req, res): Promise<void> => {
    const ownerId = await companySyncOwner(req, res, native, String(req.params.moduleId));
    if (!ownerId) return;
    const params = GetCompanyModuleParams.safeParse(req.params);
    if (!params.success) { res.status(404).json({ error: "Module not found." }); return; }
    const [row] = await db.select().from(companyModules).where(and(eq(companyModules.ownerId, ownerId), eq(companyModules.moduleId, params.data.moduleId)));
    res.json(publicCopy(row));
  });
  target.put(path, async (req, res): Promise<void> => {
    const ownerId = await companySyncOwner(req, res, native, String(req.params.moduleId));
    if (!ownerId) return;
    const params = GetCompanyModuleParams.safeParse(req.params), input = SaveCompanyModuleBody.safeParse(req.body);
    if (!params.success || !input.success) { res.status(400).json({ error: "A valid company module and expected revision are required." }); return; }
    const moduleId = params.data.moduleId;
    try { validateCompanyModule(moduleId, input.data.content); }
    catch { res.status(400).json({ error: "Invalid module document. No online data was changed." }); return; }
    const where = and(eq(companyModules.ownerId, ownerId), eq(companyModules.moduleId, moduleId));
    const saved = await db.transaction(async tx => {
      await tx.insert(companyModules).values({ ownerId, moduleId }).onConflictDoNothing();
      const [current] = await tx.select().from(companyModules).where(where).for("update");
      if (current!.content === input.data.content) return current!;
      if (current!.revision !== input.data.expectedRevision) return null;
      const revision = current!.revision + 1, updatedAt = new Date();
      await tx.insert(companyModuleVersions).values({ ownerId, moduleId, revision, content: input.data.content, updatedAt });
      const [next] = await tx.update(companyModules).set({ revision, content: input.data.content, updatedAt }).where(where).returning();
      return next!;
    });
    if (!saved) { res.status(409).json({ error: "Another PC saved a newer module copy. Neither copy was discarded.", code: "LOOM_REVISION_CONFLICT" }); return; }
    await publishTeamEvent({ ownerId, workspaceId: moduleId, resource: moduleId, revision: saved.revision });
    res.json(publicCopy(saved));
  });
}
mount(router, "/team/modules/:moduleId", false);
mount(nativeModuleRouter, "/desktop/modules/:moduleId", true);
export default router;
