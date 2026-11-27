import { createContext, type ReactNode } from "react";

// Only the authenticated administrator workspace supplies these pages.
export const AdminSettingsContext = createContext<{
  renderProfile: () => ReactNode;
  renderDesignerPage: () => ReactNode;
  renderYarnManagerPage: () => ReactNode;
  renderMatchingManagerPage: () => ReactNode;
  renderLoomManagerPage: () => ReactNode;
  renderBackup: () => ReactNode;
  renderYarnSharing: () => ReactNode;
} | null>(null);
