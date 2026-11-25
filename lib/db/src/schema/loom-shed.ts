import { pgTable, text, integer, timestamp, primaryKey } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

// Company layout/configuration, not uploaded files or the shared designer papers.
export const companyLoomSheds = pgTable("textile_company_loom_sheds", {
  ownerId: text("owner_id").primaryKey(),
  revision: integer("revision").notNull().default(0),
  content: text("content"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
export const companyLoomVersions = pgTable("textile_company_loom_versions", {
  ownerId: text("owner_id").notNull(),
  revision: integer("revision").notNull(),
  content: text("content").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.ownerId, t.revision] })]);
export const insertCompanyLoomShedSchema = createInsertSchema(companyLoomSheds);
export type InsertCompanyLoomShed = z.infer<typeof insertCompanyLoomShedSchema>;
export type CompanyLoomShedRecord = typeof companyLoomSheds.$inferSelect;
