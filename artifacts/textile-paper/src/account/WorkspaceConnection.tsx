import { useEffect, useState, type ReactNode } from "react";
import { Cloud, CloudOff, LoaderCircle } from "lucide-react";
import { healthCheck } from "@workspace/api-client-react";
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
  const label = `${labels[connection]}${needsAttention ? " · Paper sync needs attention" : ""}`;
  const Icon = connection === "online" ? Cloud : connection === "offline" ? CloudOff : LoaderCircle;
  return <Popover>
    <PopoverTrigger asChild>
      <button type="button" className="workspace-connection-button" data-testid="workspace-connection"
        data-connection={connection} data-attention={needsAttention || undefined}
        title={label} aria-label={`${label}. Connection and sync details`}>
        <Icon size={24} strokeWidth={2.5} fill={connection === "online" ? "currentColor" : "none"} aria-hidden="true" />
      </button>
    </PopoverTrigger>
    <span className="sr-only" role="status">{label}</span>
    <PopoverContent side="top" align="start" sideOffset={9} className="workspace-connection-panel" aria-label="Connection and sync">
      <h2>{labels[connection]}</h2>
      {children}
    </PopoverContent>
  </Popover>;
}
