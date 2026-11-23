import { accountStorage as localStorage } from './account-storage';
import { getTeamContext } from './team-runtime';
import { deleteSharedDesignFile, listSharedDesignFiles, sharedDesignFileUrl, uploadTeamBlob } from './team-files';
import { logoutDesigner } from '@workspace/api-client-react';
export type DesignFile = {
  id: string; name: string; size: number; contentType: string; createdAt: string; previewable: boolean;
};
export type FileUser = { id: string; name: string };
export const isDesktopMode = import.meta.env.VITE_DESKTOP_MODE === 'true';
export const MAX_DESIGN_FILE_BYTES = 150 * 1024 * 1024;
export const DESIGN_FILE_EXTENSIONS = [
  'bmp', 'jpg', 'jpeg', 'des', 'pdc', 'ep', '01',
  '1344', '1536', '2688', '3072', '4032', '4608', '5376', '6144', '6720', '7680',
  '8064', '9216', '9408', '10752', '12096', '12288', '13824', '1440', '15360',
  'jcs', 'jc5', 'j5c', 'j01', 'zc5', 'z01',
  'dat', 'bin', 's01', 'wea', 'wbf', 'wb', 'pat', 'ds', 'omni', 'omnip', 'at2',
  'cgs', 'upt', 'vpn', 'gz', 'ncc', 'crd', 'c01', 'nvl', 'tif', 'sta', 'st4', 'cmp', '11',
] as const;
export const DESIGN_FILE_ACCEPT = DESIGN_FILE_EXTENSIONS.map(extension => `.${extension}`).join(',');
const allowedDesignExtensions = new Set<string>(DESIGN_FILE_EXTENSIONS);
const apiRoot = `${import.meta.env.BASE_URL.replace(/\/$/, '')}/api`;
const localUserKey = 'textile-paper-offline-user-v1';
const localFilesDbName = 'textile-paper-offline-files-v1';
type LocalDesignFile = DesignFile & { paperId: string; blob: Blob };
let mainAccount: { getUser: () => Promise<FileUser | null>; logout: () => Promise<void> } | null = null;
export function connectDesignFileMainAccount(client: typeof mainAccount) {
  mainAccount = client;
}

function openLocalFilesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(localFilesDbName, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('files')) {
        const store = db.createObjectStore('files', { keyPath: 'id' });
        store.createIndex('paperId', 'paperId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Local file storage could not be opened.'));
    request.onblocked = () => reject(new Error('Close other Textile Paper Builder windows and try again.'));
  });
}

function localId() {
  return `local-${globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`}`;
}

export async function createLocalDesignFileUser(name: string): Promise<FileUser> {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 80) {
    throw new Error('Enter a name between 2 and 80 characters.');
  }
  // Local profiles share one Windows account's files; renaming/signing back in
  // must not leave existing paper attachment ownership tied to an obsolete ID.
  const user = { id: 'local-desktop', name: trimmed };
  localStorage.setItem(localUserKey, JSON.stringify(user));
  return user;
}

function readLocalDesignFileUser(): FileUser | null {
  const saved = localStorage.getItem(localUserKey);
  if (!saved) return null;
  try {
    const user = JSON.parse(saved) as Partial<FileUser>;
    return typeof user.id === 'string' && typeof user.name === 'string'
      ? { id: user.id, name: user.name }
      : null;
  } catch {
    return null;
  }
}

async function listLocalDesignFiles(paperId: string): Promise<DesignFile[]> {
  const db = await openLocalFilesDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('files', 'readonly');
    const request = transaction.objectStore('files').index('paperId').getAll(paperId) as IDBRequest<LocalDesignFile[]>;
    request.onsuccess = () => resolve(request.result
      .map(({ id, name, size, contentType, createdAt, previewable }) => ({ id, name, size, contentType, createdAt, previewable }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    request.onerror = () => reject(request.error ?? new Error('Saved files could not be loaded.'));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('Saved files could not be loaded.')); };
  });
}

export async function getLocalDesignFileBlob(paperId: string, fileId: string): Promise<Blob | null> {
  const db = await openLocalFilesDb();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('files', 'readonly');
    const request = transaction.objectStore('files').get(fileId) as IDBRequest<LocalDesignFile | undefined>;
    request.onsuccess = () => resolve(request.result?.paperId === paperId ? request.result.blob : null);
    request.onerror = () => reject(request.error ?? new Error('The saved file could not be opened.'));
    transaction.oncomplete = () => db.close();
    transaction.onerror = () => { db.close(); reject(transaction.error ?? new Error('The saved file could not be opened.')); };
  });
}

async function saveLocalDesignFile(paperId: string, file: File): Promise<DesignFile> {
  const record: LocalDesignFile = {
    id: localId(),
    paperId,
    name: file.name,
    size: file.size,
    contentType: file.type || 'application/octet-stream',
    createdAt: new Date().toISOString(),
    previewable: /^image\/(bmp|jpeg|png)$/i.test(file.type),
    blob: file,
  };
  const db = await openLocalFilesDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction('files', 'readwrite');
    transaction.objectStore('files').add(record);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('The file could not be saved on this computer.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Local storage is full or unavailable.'));
  }).finally(() => db.close());
  const { id, name, size, contentType, createdAt, previewable } = record;
  return { id, name, size, contentType, createdAt, previewable };
}

export function designFileUrl(paperId: string, fileId: string, mode: 'download' | 'preview') {
  if (getTeamContext()) return sharedDesignFileUrl(fileId);
  return `${apiRoot}/design-files/${encodeURIComponent(paperId)}/${encodeURIComponent(fileId)}/${mode}`;
}
export function designFileLoginUrl() {
  const team = getTeamContext();
  if (team) return `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${team.role === 'designer' ? 'designer-sign-in' : 'sign-in'}`;
  return `${apiRoot}/login?returnTo=${encodeURIComponent(import.meta.env.BASE_URL)}`;
}
export function validateDesignFile(file: Pick<File, 'name' | 'size'>): string | null {
  const extension = file.name.split('.').at(-1)?.toLowerCase() ?? '';
  if (!allowedDesignExtensions.has(extension)) return 'Choose a supported textile design file.';
  if (/[/\\\x00-\x1f\x7f]/.test(file.name) || file.name.length > 255) return 'Please choose a file with a valid name.';
  if (file.size < 1) return 'This file is empty.';
  if (file.size > MAX_DESIGN_FILE_BYTES) return 'Each design file can be up to 150 MB.';
  return null;
}
export class DesignFileApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch(`${apiRoot}${path}`, { ...options, credentials: 'same-origin' });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { message?: string };
    throw new DesignFileApiError(body.message ?? 'The file service could not complete this action. Please try again.', response.status);
  }
  return response.status === 204 ? undefined as T : await response.json() as T;
}
export async function getDesignFileUser(signal?: AbortSignal): Promise<FileUser | null> {
  const team = getTeamContext();
  if (team) return { id: `team:${team.ownerId}:${team.workspaceId}`, name: team.name };
  if (isDesktopMode) {
    if (typeof window !== 'undefined' && window.textileAccount) {
      const state = await window.textileAccount.getState();
      return state.user ? { id: 'local-desktop', name: state.user.name } : null;
    }
    return readLocalDesignFileUser();
  }
  if (mainAccount) return mainAccount.getUser();
  return (await request<{ user: FileUser | null }>('/auth/user', { signal })).user;
}
export async function logoutDesignFileUser() {
  if (getTeamContext()?.role === 'designer') {
    await logoutDesigner();
    window.location.assign(import.meta.env.BASE_URL);
    return;
  }
  if (isDesktopMode) {
    if (typeof window !== 'undefined' && window.textileAccount) {
      await window.textileAccount.signOut();
      return;
    }
    localStorage.removeItem(localUserKey);
    return;
  }
  if (mainAccount) { await mainAccount.logout(); return; }
  await request('/auth/logout', { method: 'POST' });
}
const paperPath = (paperId: string) => `/design-files/${encodeURIComponent(paperId)}`;
export async function listDesignFiles(paperId: string, signal?: AbortSignal): Promise<DesignFile[]> {
  if (getTeamContext()) return listSharedDesignFiles(paperId, signal);
  if (isDesktopMode) return listLocalDesignFiles(paperId);
  return (await request<{ files: DesignFile[] }>(paperPath(paperId), { signal })).files;
}
export async function deleteDesignFile(paperId: string, fileId: string) {
  if (getTeamContext()) { await deleteSharedDesignFile(fileId); return; }
  if (isDesktopMode) {
    const db = await openLocalFilesDb();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('files', 'readwrite');
      const store = transaction.objectStore('files');
      const request = store.get(fileId) as IDBRequest<LocalDesignFile | undefined>;
      request.onsuccess = () => {
        if (request.result?.paperId === paperId) store.delete(fileId);
      };
      request.onerror = () => reject(request.error ?? new Error('The saved file could not be removed.'));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('The saved file could not be removed.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('The saved file could not be removed.'));
    }).finally(() => db.close());
    return;
  }
  await request(`${paperPath(paperId)}/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
}
export async function deletePaperDesignFiles(paperId: string) {
  if (getTeamContext()) {
    const files = await listSharedDesignFiles(paperId);
    for (const file of files) await deleteSharedDesignFile(file.id);
    return;
  }
  if (isDesktopMode) {
    const db = await openLocalFilesDb();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction('files', 'readwrite');
      const store = transaction.objectStore('files');
      const request = store.index('paperId').getAllKeys(paperId);
      request.onsuccess = () => request.result.forEach(key => store.delete(key));
      request.onerror = () => reject(request.error ?? new Error('The saved files could not be removed.'));
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('The saved files could not be removed.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('The saved files could not be removed.'));
    }).finally(() => db.close());
    return;
  }
  await request(paperPath(paperId), { method: 'DELETE' });
}
export async function uploadDesignFile(
  paperId: string, file: File, onProgress: (percent: number) => void, signal: AbortSignal,
): Promise<DesignFile> {
  const invalid = validateDesignFile(file);
  if (invalid) throw new Error(invalid);
  const team = getTeamContext();
  if (team) return uploadTeamBlob(team, file, file.name, 'attachment', paperId, signal, onProgress);
  if (isDesktopMode) {
    if (signal.aborted) throw new DOMException('Upload cancelled', 'AbortError');
    const saved = await saveLocalDesignFile(paperId, file);
    onProgress(100);
    return saved;
  }
  const reserved = await request<{ id: string; uploadUrl: string; contentType: string }>(`${paperPath(paperId)}/uploads`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: file.name, size: file.size }), signal,
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const abort = () => xhr.abort();
      const done = () => signal.removeEventListener('abort', abort);
      xhr.open('PUT', reserved.uploadUrl);
      xhr.setRequestHeader('Content-Type', reserved.contentType);
      xhr.timeout = 60 * 60_000;
      xhr.upload.onprogress = event => onProgress(Math.min(99, Math.round(event.loaded / file.size * 100)));
      xhr.onload = () => {
        done();
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else reject(new Error('The upload did not finish. Please try again.'));
      };
      xhr.onerror = () => { done(); reject(new Error('The connection was interrupted. Please try again.')); };
      xhr.ontimeout = () => { done(); reject(new Error('The upload timed out. Please try again.')); };
      xhr.onabort = () => { done(); reject(new DOMException('Upload cancelled', 'AbortError')); };
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) { done(); reject(new DOMException('Upload cancelled', 'AbortError')); return; }
      xhr.send(file);
    });
    const complete = await request<DesignFile>(`${paperPath(paperId)}/${reserved.id}/complete`, { method: 'POST', signal });
    onProgress(100);
    return complete;
  } catch (error) {
    // Cancel and failed uploads must not become invisible, quota-consuming attachments.
    await deleteDesignFile(paperId, reserved.id).catch(() => undefined);
    throw error;
  }
}
