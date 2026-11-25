import { createContext, useContext } from "react";

export type LoomSyncView = {
  status: "local" | "syncing" | "synced" | "offline" | "paused" | "conflict" | "error";
  message: string;
  busy: boolean;
  revision: number;
  updatedAt: string | null;
  localMachines: number;
  onlineMachines: number | null;
  paused: boolean;
  recoveries: { id: string; createdAt: string; machines: number; label: string }[];
};
export type LoomSyncActions = {
  view: LoomSyncView;
  run: () => Promise<void>;
  pause: (paused: boolean) => Promise<void>;
  resolve: (choice: "local" | "online") => Promise<void>;
  recover: (id: string) => Promise<void>;
  download: (id?: string) => Promise<void>;
};
export const LoomSyncContext = createContext<LoomSyncActions | null>(null);
export const useLoomSync = () => useContext(LoomSyncContext);
let draftOpen = false;
export const setLoomDraftOpen = (open: boolean) => { draftOpen = open; };
export const isLoomDraftOpen = () => draftOpen;
