import { completeTeamUpload, listTeamFiles, removeTeamFile, reserveTeamUpload } from "@workspace/api-client-react";
import { getTeamContext, teamHeaders, type TeamContext } from "./team-runtime";
import type { DesignFile } from "./design-files-client";

export function teamAssetUrl(context: TeamContext, assetId: string) {
  const apiRoot = `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/team`;
  return `${apiRoot}/workspaces/${encodeURIComponent(context.workspaceId)}/assets/${encodeURIComponent(assetId)}`;
}

export async function uploadTeamBlob(context: TeamContext, blob: Blob, name: string, kind: "snapshot" | "attachment", paperId?: string, signal?: AbortSignal, onProgress?: (percent: number) => void): Promise<DesignFile> {
  const options = { headers: teamHeaders(context), signal };
  const reserved = await reserveTeamUpload(context.workspaceId, {
    kind, name, contentType: blob.type || "application/octet-stream", size: blob.size, ...(paperId ? { paperId } : {}),
  }, options);
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    const finish = (error?: Error) => {
      signal?.removeEventListener("abort", abort);
      error ? reject(error) : resolve();
    };
    xhr.open("PUT", reserved.uploadUrl);
    xhr.setRequestHeader("Content-Type", blob.type || "application/octet-stream");
    xhr.upload.onprogress = event => { if (event.lengthComputable) onProgress?.(Math.min(98, Math.round(event.loaded / event.total * 98))); };
    xhr.onerror = () => finish(new Error("Could not upload the file. Check your internet connection and try again."));
    xhr.onabort = () => finish(new DOMException("Upload cancelled", "AbortError"));
    xhr.onload = () => finish(xhr.status >= 200 && xhr.status < 300 ? undefined : new Error("The upload did not finish. Try again."));
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) { finish(new DOMException("Upload cancelled", "AbortError")); return; }
    xhr.send(blob);
  });
  const saved = await completeTeamUpload(context.workspaceId, reserved.id, options);
  onProgress?.(100);
  return saved;
}
export async function listSharedDesignFiles(paperId: string, signal?: AbortSignal) {
  const context = getTeamContext();
  if (!context) throw new Error("Reopen your workspace and try again.");
  const files = await listTeamFiles(context.workspaceId, { signal, headers: teamHeaders(context) });
  return files.filter(file => file.paperId === paperId);
}
export async function deleteSharedDesignFile(fileId: string) {
  const context = getTeamContext();
  if (!context) throw new Error("Reopen your workspace and try again.");
  await removeTeamFile(context.workspaceId, fileId, { headers: teamHeaders(context) });
}
export function sharedDesignFileUrl(fileId: string) {
  const context = getTeamContext();
  if (!context) throw new Error("Reopen your workspace and try again.");
  return teamAssetUrl(context, fileId);
}
