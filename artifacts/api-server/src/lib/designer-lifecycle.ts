import { and, eq, exists, ne, not, sql, type SQLWrapper } from "drizzle-orm";
import { db, designers, designerSessions, teamAssets, teamVersions, teamWorkspaces } from "@workspace/db";

// Count reservations and retained history too, not just files currently listed.
export function hasNoDesignerWork(ownerId: SQLWrapper | string, id: SQLWrapper | string) {
  return and(
    not(exists(db.select({ found: sql`1` }).from(teamAssets)
      .where(and(eq(teamAssets.ownerId, ownerId), eq(teamAssets.workspaceId, id))))),
    not(exists(db.select({ found: sql`1` }).from(teamWorkspaces)
      .where(and(eq(teamWorkspaces.ownerId, ownerId), eq(teamWorkspaces.workspaceId, id))))),
    not(exists(db.select({ found: sql`1` }).from(teamVersions)
      .where(and(eq(teamVersions.ownerId, ownerId), eq(teamVersions.workspaceId, id))))),
    not(exists(db.select({ found: sql`1` }).from(designerSessions).where(eq(designerSessions.designerId, id)))),
  )!;
}

export const canDeleteDesigner = sql<boolean>`${designers.lifecycle} = 'unused' AND ${hasNoDesignerWork(designers.ownerId, designers.id)}`;
export const liveDesigner = ne(designers.lifecycle, "deleted");

// Claim before allowing the first local edit or online write. This and deletion
// contend on the same designer row, so a workspace cannot open after deletion.
export async function claimDesignerWorkspace(ownerId: string, id: string) {
  const scope = and(eq(designers.id, id), eq(designers.ownerId, ownerId));
  const [claimed] = await db.update(designers).set({ lifecycle: "in_use" })
    .where(and(scope, eq(designers.lifecycle, "unused"))).returning({ id: designers.id });
  if (claimed) return true;
  const [used] = await db.select({ id: designers.id }).from(designers).where(and(scope, eq(designers.lifecycle, "in_use")));
  return !!used;
}

export async function deleteUnusedDesigner(ownerId: string, id: string) {
  return db.transaction(async tx => {
    const scope = and(eq(designers.id, id), eq(designers.ownerId, ownerId), liveDesigner);
    const [row] = await tx.select({ lifecycle: designers.lifecycle }).from(designers).where(scope).for("update");
    if (!row) return "missing";
    if (row.lifecycle !== "unused") return "protected";
    const [empty] = await tx.select({ id: designers.id }).from(designers)
      .where(and(scope, hasNoDesignerWork(ownerId, id)));
    if (!empty) return "protected";
    // Retain only the reserved PC number and original login ID so old credentials
    // cannot be assigned to someone else. Remove the password and personal label.
    await tx.update(designers).set({
      lifecycle: "deleted", disabled: true, passwordHash: "", name: "Deleted designer", workLocation: null,
    }).where(scope);
    return "deleted";
  });
}
