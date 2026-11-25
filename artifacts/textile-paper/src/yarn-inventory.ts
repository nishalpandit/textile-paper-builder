import type { YarnStockSummary } from "@workspace/api-client-react";
import type { LibraryYarn } from "./yarn-library-store";

export type YarnInventoryTools = {
  stockFor: (yarnId: string) => YarnStockSummary | undefined;
  loading: boolean;
  error: string | null;
  disabled: boolean;
  onPurchase: (yarn: LibraryYarn) => void;
  onHistory: (yarn: LibraryYarn) => void;
};
