import { pgTable, text, boolean, timestamp, integer, jsonb, bigint, date, check, uniqueIndex, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";

export const teams = pgTable("textile_teams", {
  ownerId: text("owner_id").primaryKey(),
  yarnNames: text("yarn_names").array().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const designers = pgTable("textile_designers", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => teams.ownerId),
  designerNumber: integer("designer_number"),
  loginId: text("login_id").notNull(),
  name: text("name").notNull(),
  workLocation: text("work_location", { enum: ["office", "home"] }),
  passwordHash: text("password_hash").notNull(),
  disabled: boolean("disabled").notNull().default(false),
  // Existing accounts may have offline work that never reached the server.
  lifecycle: text("lifecycle", { enum: ["unused", "in_use", "deleted"] }).notNull().default("in_use"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("textile_designer_login_unique").on(t.loginId),
  uniqueIndex("textile_designer_owner_number_unique").on(t.ownerId, t.designerNumber),
  index("textile_designer_owner").on(t.ownerId),
]);
export const designerSessions = pgTable("textile_designer_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  designerId: text("designer_id").notNull().references(() => designers.id),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, t => [index("textile_session_designer").on(t.designerId)]);
export const teamLoginLimits = pgTable("textile_login_limits", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
export const teamAssets = pgTable("textile_team_assets", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => teams.ownerId),
  workspaceId: text("workspace_id").notNull(),
  kind: text("kind").notNull(),
  paperId: text("paper_id"),
  name: text("name").notNull(),
  contentType: text("content_type").notNull(),
  size: integer("size").notNull(),
  objectPath: text("object_path").notNull(),
  complete: boolean("complete").notNull().default(false),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("textile_assets_workspace").on(t.ownerId, t.workspaceId)]);
export const teamWorkspaces = pgTable("textile_team_workspaces", {
  key: text("key").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => teams.ownerId),
  workspaceId: text("workspace_id").notNull(),
  revision: integer("revision").notNull().default(0),
  assetId: text("asset_id").references(() => teamAssets.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [uniqueIndex("textile_workspace_owner_unique").on(t.ownerId, t.workspaceId)]);
// These are document revisions, not database copies or a database backup job.
export const teamVersions = pgTable("textile_paper_versions", {
  key: text("key").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => teams.ownerId),
  workspaceId: text("workspace_id").notNull(),
  revision: integer("revision").notNull(),
  assetId: text("asset_id").notNull().references(() => teamAssets.id),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [index("textile_versions_workspace").on(t.ownerId, t.workspaceId, t.revision)]);

export const insertDesignerSchema = createInsertSchema(designers);
export const yarnManagers = pgTable("textile_yarn_managers", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => teams.ownerId),
  role: text("role", { enum: ["yarn_manager", "matching_manager", "loom_manager"] }).notNull().default("yarn_manager"),
  managerNumber: integer("manager_number").notNull(),
  name: text("name").notNull(),
  loginId: text("login_id").notNull(),
  passwordHash: text("password_hash").notNull(),
  workLocation: text("work_location", { enum: ["office", "home"] }).notNull(),
  disabled: boolean("disabled").notNull().default(false),
  used: boolean("used").notNull().default(false),
  deleted: boolean("deleted").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("textile_manager_login_unique").on(t.loginId),
  uniqueIndex("textile_manager_number_unique").on(t.ownerId, t.managerNumber),
]);
export const yarnManagerSessions = pgTable("textile_yarn_manager_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  managerId: text("manager_id").notNull().references(() => yarnManagers.id),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, t => [index("textile_manager_session_member").on(t.managerId)]);
export const teamYarnCatalogues = pgTable("textile_yarn_catalogues", {
  ownerId: text("owner_id").primaryKey().references(() => teams.ownerId),
  revision: integer("revision").notNull().default(0),
  yarns: jsonb("yarns").notNull().default([]),
});
// Append-only purchase ledger; catalogue edits must never erase stock history.
export const yarnPurchases = pgTable("textile_yarn_purchases", {
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull().references(() => teams.ownerId),
  yarnId: text("yarn_id").notNull(),
  requestId: text("request_id").notNull(),
  quantityGrams: bigint("quantity_grams", { mode: "number" }).notNull(),
  purchasedOn: date("purchased_on").notNull(),
  note: text("note").notNull().default(""),
  actorId: text("actor_id").notNull(),
  recordedBy: text("recorded_by").notNull(),
  recordedRole: text("recorded_role", { enum: ["admin", "yarn_manager"] }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("textile_yarn_purchase_request").on(t.ownerId, t.requestId),
  index("textile_yarn_purchase_history").on(t.ownerId, t.yarnId, t.createdAt, t.id),
  check("textile_yarn_purchases_quantity_grams_check", sql`${t.quantityGrams} > 0 AND ${t.quantityGrams} <= 1000000000`),
]);
export type DesignerRecord = typeof designers.$inferSelect;
export type TeamAssetRecord = typeof teamAssets.$inferSelect;
