import { createContext, type ReactNode } from "react";

// Only the authenticated administrator workspace supplies these pages.
export const AdminSettingsContext = createContext<{
  renderProfile: () => ReactNode;
  renderDesignerPage: (onBack: () => void) => ReactNode;
  renderBackup: () => ReactNode;
} | null>(null);
