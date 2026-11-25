export type CompanyModuleId = "matching" | "costing";
export const companyModuleKey = (moduleId: CompanyModuleId, key: string) => moduleId === "matching"
  ? key === "loom-matching-workspace-beams-v1" || key === "loom-matching-center-v1"
    || /^loom-matching:loom-(?:paper-designs|sheet|paper-quality-names|paper-choices|sales-pick-charges|sales-fabric-pricing)-v[12]:matching-[a-zA-Z0-9_-]+$/.test(key)
  : /^loom-sales-(?:metres|global-pick-default|global-gst-default)-v1$/.test(key);

export function validateCompanyModule(moduleId: CompanyModuleId, content: string) {
  if (content.length > 4_000_000) throw new Error("Module document is too large.");
  // These two modules have no uploads. Never use the document table for image bytes.
  if (/data:(?:image|application|video|audio)\//i.test(content)) throw new Error("Upload file bytes through the file service.");
  const value: unknown = JSON.parse(content);
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid module document.");
  const doc = value as { version?: unknown; values?: unknown };
  if (doc.version !== 1 || !doc.values || typeof doc.values !== "object" || Array.isArray(doc.values)) throw new Error("Invalid module document.");
  const entries = Object.entries(doc.values);
  if (entries.length > 4000) throw new Error("Too many module entries.");
  for (const [key, raw] of entries) {
    if (!companyModuleKey(moduleId, key) || typeof raw !== "string") throw new Error("Data belongs to another module.");
    JSON.parse(raw);
  }
  return doc as { version: 1; values: Record<string, string> };
}
