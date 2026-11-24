import JSZip from "jszip";
import { listTeamFiles, type TeamFile } from "@workspace/api-client-react";
import { paperArchiveKey, parsePaperArchive } from "./paper-workspace";
import { teamAssetUrl } from "./team-files";
import { getTeamContext, teamHeaders } from "./team-runtime";
import { captureWorkspace } from "./team-sync";
import type { WorkspaceSnapshot } from "./team-sync-store";

// The browser builds the archive in memory. Reject very large backups instead
// of allowing an unbounded download to freeze the workspace tab.
const MAX_BACKUP_BYTES = 384 * 1024 * 1024;
const safeFilename = (name: string) => name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "_").replace(/^[.\s]+|[.\s]+$/g, "").slice(0, 120) || "attachment";

export async function encodeWorkspaceBackup(
  snapshot: WorkspaceSnapshot, files: TeamFile[], date: Date,
  read: (file: TeamFile) => Promise<Blob>, signal: AbortSignal,
) {
  const papers = new Set(Object.entries(snapshot.values).flatMap(([key, value]) =>
    key === paperArchiveKey || key.startsWith(`${paperArchiveKey}:`) ? parsePaperArchive(value).documents.map(paper => paper.id) : []));
  const attachments = files.filter(file => file.paperId && papers.has(file.paperId));
  const packedSnapshot = JSON.stringify(snapshot);
  if (attachments.reduce((bytes, file) => bytes + file.size, new Blob([packedSnapshot]).size) > MAX_BACKUP_BYTES) {
    throw new Error("This workspace is too large for a single browser ZIP. No backup was downloaded.");
  }
  const zip = new JSZip();
  zip.file("papers.json", packedSnapshot);
  const manifest = [];
  for (const [index, file] of attachments.entries()) {
    signal.throwIfAborted();
    const blob = await read(file);
    if (blob.size !== file.size) throw new Error(`Could not download the complete attachment: ${file.name}. No backup was downloaded.`);
    const path = `attachments/${index + 1}/${safeFilename(file.name)}`;
    zip.file(path, await blob.arrayBuffer());
    manifest.push({ ...file, path });
  }
  zip.file("backup-info.json", JSON.stringify({ version: 1, createdAt: date.toISOString(), attachments: manifest }, null, 2));
  signal.throwIfAborted();
  const archive = await zip.generateAsync({ type: "blob", streamFiles: true });
  const localDate = [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, "0")).join("-");
  return { archive, filename: `Textile-Paper-Backup-${localDate}.zip` };
}

export async function prepareWorkspaceBackup(signal: AbortSignal) {
  const context = getTeamContext();
  if (!context || context.role !== "admin") throw new Error("Open an administrator workspace before downloading a backup.");
  const snapshot = captureWorkspace();
  const options = { signal, headers: teamHeaders(context) };
  const date = new Date();
  const files = await listTeamFiles(context.workspaceId, options).catch(() => {
    throw new Error("Could not check online attachments. Check your connection and sign-in, then try again. No backup was downloaded.");
  });
  return encodeWorkspaceBackup(snapshot, files, date, async file => {
    const response = await fetch(teamAssetUrl(context, file.id), options);
    if (!response.ok) throw new Error(`Could not download ${file.name}. No backup was downloaded.`);
    return response.blob();
  }, signal);
}
