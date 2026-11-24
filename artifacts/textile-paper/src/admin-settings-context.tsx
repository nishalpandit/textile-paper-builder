import { createContext, type ReactNode } from "react";

// The offline editor has no account service. Its existing Settings view receives
// the online administrator page only from the authenticated workspace boundary.
export const AdminSettingsContext = createContext<{
  renderDesignerPage: (onBack: () => void) => ReactNode;
} | null>(null);
