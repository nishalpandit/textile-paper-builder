// Treat the verified, stored role as authoritative, never a UI selection.
export function canOpenCompanyModule(role: string, moduleId: string) {
  return role === "admin" ||
    (role === "loom_manager" && moduleId === "loom-shed") ||
    (role === "matching_manager" && moduleId === "matching");
}
