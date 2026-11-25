import { useEffect, useId, useState, type ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { healthCheck } from "@workspace/api-client-react";
import { useCompanySync } from "../company-sync/CompanySyncProvider";
import { useYarnSync } from "../company-sync/YarnSyncProvider";
import { Popover, PopoverContent, PopoverTrigger } from "../components/ui/popover";

type Connection = "checking" | "online" | "offline";
const labels: Record<Connection, string> = {
  checking: "Checking connection",
  online: "Online",
  offline: "Offline",
};

export function useWorkspaceConnection() {
  const [connection, setConnection] = useState<Connection>("checking");

  useEffect(() => {
    let request: AbortController | undefined;
    function offline() {
      request?.abort();
      setConnection("offline");
    }
    async function check() {
      if (!navigator.onLine) { offline(); return; }
      request?.abort();
      const current = new AbortController();
      request = current;
      try {
        const result = await healthCheck({
          cache: "no-store",
          signal: AbortSignal.any([current.signal, AbortSignal.timeout(5000)]),
        });
        if (!current.signal.aborted) setConnection(result.status === "ok" ? "online" : "offline");
      } catch {
        if (!current.signal.aborted) setConnection("offline");
      }
    }
    const refresh = () => void check();
    refresh();
    const timer = window.setInterval(refresh, 20000);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", offline);
    window.addEventListener("focus", refresh);
    return () => {
      request?.abort();
      window.clearInterval(timer);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", offline);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return connection;
}

export function WorkspaceConnectionButton({ connection, needsAttention, children }: {
  connection: Connection;
  needsAttention?: boolean;
  children?: ReactNode;
}) {
  const gradientId = useId();
  const modules = useCompanySync(), yarnSync = useYarnSync();
  needsAttention = needsAttention || Object.values(modules).some(control => control && ["error", "conflict"].includes(control.view.status))
    || !!(yarnSync?.view && ["error", "conflict"].includes(yarnSync.view.status));
  const label = `${labels[connection]}${needsAttention ? " · Account sync needs attention" : ""}`;
  return <Popover>
    <PopoverTrigger asChild>
      <button type="button" className="workspace-connection-button" data-testid="workspace-connection"
        data-connection={connection} data-attention={needsAttention || undefined}
        title={label} aria-label={`${label}. Connection and sync details`}>
        {connection === "checking" ? <LoaderCircle size={21} aria-hidden="true" /> :
          <svg className="workspace-cloud-icon" width="32" height="23" viewBox="0 0 44 29"
            fill="none" strokeWidth="2.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {connection === "online" && <defs>
              <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="65%">
                <stop stopColor="#159bb4" />
                <stop offset="1" stopColor="#235ad9" />
              </linearGradient>
            </defs>}
            <path d="M21 24H7.6a5.4 5.4 0 1 1 0-10.8h.9A8.6 8.6 0 0 1 24.8 7a7.1 7.1 0 0 1 11.4 6.2 5.4 5.4 0 0 1-.6 10.8h-3.9M25.9 24h.65"
              stroke={connection === "online" ? `url(#${gradientId})` : "currentColor"} />
            {connection === "offline" && <path d="m9 3 24 24" stroke="currentColor" data-offline-slash="" />}
          </svg>}
      </button>
    </PopoverTrigger>
    <span className="sr-only" role="status">{label}</span>
    <PopoverContent side="top" align="start" sideOffset={9} className="workspace-connection-panel" aria-label="Connection and sync">
      <h2>{labels[connection]}</h2>
      {children}
    </PopoverContent>
  </Popover>;
}
