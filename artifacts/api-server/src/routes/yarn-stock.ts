import { randomUUID } from "node:crypto";
import { Router, type IRouter, type Request, type Response } from "express";
import { and, desc, eq, sql } from "drizzle-orm";
import { db, yarnPurchases, teamYarnCatalogues } from "@workspace/db";
import {
  GetYarnStockResponse, ListYarnPurchaseHistoryParams, ListYarnPurchaseHistoryResponse,
  AddYarnPurchaseParams, AddYarnPurchaseBody, AddYarnPurchaseResponse,
} from "@workspace/api-zod";
import { requireTeam } from "../lib/team-auth";
import { maximumStockGrams, purchaseGrams, samePurchase, stockSummary, validPurchaseDate } from "../lib/yarn-stock";

const router: IRouter = Router();
async function staff(req: Request, res: Response) {
  const identity = await requireTeam(req, res);
  if (!identity) return null;
  if (identity.role !== "admin" && identity.role !== "yarn_manager") { res.status(403).json({ error: "Only the admin and Yarn Managers can view company stock." }); return null; }
  return identity;
}
type Entry = typeof yarnPurchases.$inferSelect;
type PurchaseResult = { error: string; status: 400 | 404 | 409 } | { entry: Entry; stock: ReturnType<typeof stockSummary> };
const entryView = (entry: Entry) => ({
  id: entry.id, yarnId: entry.yarnId, quantityKg: entry.quantityGrams / 1000,
  purchasedOn: entry.purchasedOn, note: entry.note, recordedAt: entry.createdAt.toISOString(),
  recordedBy: entry.recordedBy, recordedRole: entry.recordedRole,
});
async function total(ownerId: string, yarnId: string) {
  const [row] = await db.select({ grams: sql<string>`coalesce(sum(${yarnPurchases.quantityGrams}), 0)`, count: sql<number>`count(*)::int` })
    .from(yarnPurchases).where(and(eq(yarnPurchases.ownerId, ownerId), eq(yarnPurchases.yarnId, yarnId)));
  return stockSummary(yarnId, Number(row!.grams), Number(row!.count));
}
router.get("/team/yarn-stock", async (req, res): Promise<void> => {
  const who = await staff(req, res); if (!who) return;
  const rows = await db.select({
    yarnId: yarnPurchases.yarnId, grams: sql<string>`sum(${yarnPurchases.quantityGrams})`, count: sql<number>`count(*)::int`,
  }).from(yarnPurchases).where(eq(yarnPurchases.ownerId, who.ownerId)).groupBy(yarnPurchases.yarnId);
  res.json(GetYarnStockResponse.parse({ items: rows.map(row => stockSummary(row.yarnId, Number(row.grams), Number(row.count))) }));
});
router.get("/team/yarns/:stockYarnId/purchases/history/:historyPage", async (req, res): Promise<void> => {
  const who = await staff(req, res); if (!who) return;
  const params = ListYarnPurchaseHistoryParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ error: "Invalid yarn or history page." }); return; }
  const yarnId = params.data.stockYarnId, page = params.data.historyPage;
  const [catalogue] = await db.select().from(teamYarnCatalogues).where(eq(teamYarnCatalogues.ownerId, who.ownerId));
  if (!(catalogue?.yarns as { id: string }[] | undefined)?.some(y => y.id === yarnId)) { res.status(404).json({ error: "Yarn not found in your company library." }); return; }
  const rows = await db.select().from(yarnPurchases).where(and(eq(yarnPurchases.ownerId, who.ownerId), eq(yarnPurchases.yarnId, yarnId)))
    .orderBy(desc(yarnPurchases.createdAt), desc(yarnPurchases.id)).limit(51).offset((page - 1) * 50);
  res.json(ListYarnPurchaseHistoryResponse.parse({ entries: rows.slice(0, 50).map(entryView), hasMore: rows.length > 50, page, stock: await total(who.ownerId, yarnId) }));
});
router.post("/team/yarns/:stockYarnId/purchases", async (req, res): Promise<void> => {
  const who = await staff(req, res); if (!who) return;
  if (req.get("X-Textile-Team") !== who.ownerId) { res.status(409).json({ error: "The active company changed. Reopen your workspace." }); return; }
  const params = AddYarnPurchaseParams.safeParse(req.params), input = AddYarnPurchaseBody.safeParse(req.body);
  if (!params.success || !input.success) { res.status(400).json({ error: "Enter a purchase date and 0.001 to 1,000,000 kg, with up to three decimal places." }); return; }
  const data = input.data, yarnId = params.data.stockYarnId, grams = purchaseGrams(data.quantityKg), note = (data.note ?? "").trim();
  if (grams === null || !validPurchaseDate(data.purchasedOn)) { res.status(400).json({ error: "Enter a real purchase date and a positive quantity with up to three decimal places." }); return; }
  const result = await db.transaction<PurchaseResult>(async tx => {
    // Both purchase writes and catalogue edits take this lock, so a yarn cannot
    // be removed between the existence check and recording its first purchase.
    const [catalogue] = await tx.select().from(teamYarnCatalogues).where(eq(teamYarnCatalogues.ownerId, who.ownerId)).for("update");
    if (!(catalogue?.yarns as { id: string }[] | undefined)?.some(y => y.id === yarnId)) return { error: "Save this yarn in the company library before adding a purchase.", status: 404 } as const;
    const [previous] = await tx.select().from(yarnPurchases).where(and(eq(yarnPurchases.ownerId, who.ownerId), eq(yarnPurchases.requestId, data.requestId)));
    if (previous && !samePurchase(previous, { yarnId, quantityGrams: grams, purchasedOn: data.purchasedOn, note })) return { error: "This save belongs to another purchase. Reopen the purchase form.", status: 409 } as const;
    const [sum] = await tx.select({ grams: sql<string>`coalesce(sum(${yarnPurchases.quantityGrams}), 0)`, count: sql<number>`count(*)::int` })
      .from(yarnPurchases).where(and(eq(yarnPurchases.ownerId, who.ownerId), eq(yarnPurchases.yarnId, yarnId)));
    const oldGrams = Number(sum!.grams), count = Number(sum!.count);
    if (previous) return { entry: previous, stock: stockSummary(yarnId, oldGrams, count) };
    if (oldGrams + grams > maximumStockGrams) return { error: "This yarn exceeds the supported stock limit of 1,000,000,000 kg.", status: 400 } as const;
    const [entry] = await tx.insert(yarnPurchases).values({
      id: randomUUID(), ownerId: who.ownerId, yarnId, requestId: data.requestId, quantityGrams: grams,
      purchasedOn: data.purchasedOn, note, actorId: who.id, recordedBy: who.name, recordedRole: who.role === "admin" ? "admin" : "yarn_manager",
    }).returning();
    return { entry: entry!, stock: stockSummary(yarnId, oldGrams + grams, count + 1) };
  });
  if ("error" in result) { res.status(result.status).json({ error: result.error }); return; }
  res.status(201).json(AddYarnPurchaseResponse.parse({ entry: entryView(result.entry), stock: result.stock }));
});
export default router;
