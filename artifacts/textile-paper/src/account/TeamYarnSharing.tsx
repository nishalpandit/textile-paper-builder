import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getGetTeamYarnNamesQueryKey, usePublishTeamYarnNames } from "@workspace/api-client-react";
import { Send } from "lucide-react";

export default function TeamYarnSharing({ ownerId, getYarnNames }: { ownerId: string; getYarnNames: () => string[] }) {
  const qc = useQueryClient();
  const publish = usePublishTeamYarnNames({ request: { headers: { "X-Textile-Team": ownerId } } });
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  function share() {
    setMessage(null);
    try {
      const names = [...new Set(getYarnNames().map(value => value.trim()).filter(Boolean))];
      if (names.length > 10000 || names.some(name => name.length > 200)) {
        setMessage({ ok: false, text: "Share up to 10,000 names, each no longer than 200 characters. No names were changed." });
        return;
      }
      publish.mutate({ data: { names } }, {
        onSuccess: result => {
          setMessage({ ok: true, text: `${result.length} yarn names published to designers.` });
          void qc.invalidateQueries({ queryKey: getGetTeamYarnNamesQueryKey() });
        },
        onError: () => setMessage({ ok: false, text: "Yarn names could not be published. Try again." }),
      });
    } catch (error) {
      setMessage({ ok: false, text: error instanceof Error ? error.message : "The library could not be read. No names were changed." });
    }
  }
  return <div className="yarn-library-head-actions">
    <button className="yarn-library-btn" type="button" onClick={share} disabled={publish.isPending} data-testid="button-publish-yarns"
      title="Legacy name sharing. Save the company Yarn Library to share the complete catalogue automatically with authorized designers.">
      <Send size={14} aria-hidden="true" /> {publish.isPending ? "Publishing…" : "Publish yarn names"}
    </button>
    {message && <span role={message.ok ? "status" : "alert"} data-testid="status-publish-yarns">{message.text}</span>}
  </div>;
}
