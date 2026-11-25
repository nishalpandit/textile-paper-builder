import { pgTable, text, integer, timestamp, primaryKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Metadata only. Paper attachments and uploaded images remain in App Storage.
export const companyModules = pgTable("textile_company_modules", {
  ownerId: text("owner_id").notNull(),
  moduleId: text("module_id").notNull(),
  revision: integer("revision").notNull().default(0),
  content: text("content"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.ownerId, t.moduleId] })]);
export const companyModuleVersions = pgTable("textile_company_module_versions", {
  ownerId: text("owner_id").notNull(),
  moduleId: text("module_id").notNull(),
  revision: integer("revision").notNull(),
  content: text("content").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.ownerId, t.moduleId, t.revision] })]);
export const insertCompanyModuleSchema = createInsertSchema(companyModules);
export type InsertCompanyModule = z.infer<typeof insertCompanyModuleSchema>;
export type CompanyModuleRecord = typeof companyModules.$inferSelect;
