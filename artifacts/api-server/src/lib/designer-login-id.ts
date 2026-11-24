import { randomBytes } from "node:crypto";

export async function insertWithDesignerLoginId<T>(
  designerNumber: number,
  name: string,
  insert: (loginId: string) => Promise<T | undefined>,
): Promise<T | undefined> {
  const slug = name.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "") || "designer";
  const stem = `pc${designerNumber}${slug}`;
  for (let attempt = 0; attempt < 8; attempt++) {
    // The same PC number and name can exist at two studios. Let the database
    // claim the ID atomically; use a suffix only when another account has it.
    const suffix = attempt === 0 ? "" : `-${randomBytes(4).toString("hex")}`;
    const inserted = await insert(stem.slice(0, 64 - suffix.length) + suffix);
    if (inserted !== undefined) return inserted;
  }
  return undefined;
}
