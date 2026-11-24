import { createContext, type ReactNode } from "react";

// The web account workspace supplies the status button. The standalone editor
// does not depend on the account UI or start an online check.
export const WorkspaceDockContext = createContext<ReactNode>(null);
