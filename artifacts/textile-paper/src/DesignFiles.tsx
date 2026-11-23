import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import * as Dialog from '@radix-ui/react-dialog';
import { Download, Eye, FileCode2, FileImage, LogIn, LogOut, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import {
  DESIGN_FILE_ACCEPT, DesignFileApiError, createLocalDesignFileUser, deleteDesignFile, designFileLoginUrl, designFileUrl,
  getLocalDesignFileBlob, getDesignFileUser,
  listDesignFiles, logoutDesignFileUser, uploadDesignFile, validateDesignFile,
  isDesktopMode, type DesignFile, type FileUser,
} from './design-files-client';
import './design-files.css';
import { getTeamContext } from './team-runtime';

const MAX_FILES = 20;

type Task = {
  key: string; paperId: string; accountId: string; file: File;
  progress: number; status: 'uploading' | 'failed'; error?: string; controller: AbortController;
};
type Auth = { state: 'loading' } | { state: 'error'; message: string } | { state: 'out' } | { state: 'in'; user: FileUser };

function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
const extOf = (name: string) => (name.split('.').pop() ?? '').toUpperCase();
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
const isAuthErr = (e: unknown) => e instanceof DesignFileApiError && e.status === 401;
const errMsg = (e: unknown) => e instanceof Error ? e.message : 'Something went wrong. Please try again.';

export default function DesignFiles({ paperId, onFilesChange, onPendingPapersChange }: {
  paperId: string | null;
  onFilesChange?: (paperId: string, ownerId: string, hasFiles: boolean) => void;
  onPendingPapersChange?: (paperIds: string[]) => void;
}) {
  const [auth, setAuth] = useState<Auth>({ state: 'loading' });
  const [files, setFiles] = useState<DesignFile[] | null>(null);
  const [localName, setLocalName] = useState('');
  const [localFileUrls, setLocalFileUrls] = useState<Record<string, string>>({});
  const [listError, setListError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<DesignFile | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [preview, setPreview] = useState<DesignFile | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const tasksRef = useRef<Task[]>([]);
  tasksRef.current = tasks;
  const scopeRef = useRef({ paperId, accountId: '' });
  const accountId = auth.state === 'in' ? auth.user.id : '';
  scopeRef.current = { paperId, accountId };
  const listSeq = useRef(0);
  const sessionSeq = useRef(0);

  const signOutLocal = useCallback(() => {
    sessionSeq.current++;
    listSeq.current++;
    setAuth({ state: 'out' }); setFiles(null); setListError(null); setPreview(null); setDeleteTarget(null);
  }, []);

  const loadSession = useCallback(async () => {
    const seq = ++sessionSeq.current;
    try {
      const user = await getDesignFileUser();
      if (seq !== sessionSeq.current) return;
      setAuth(prev => {
        if (prev.state === 'in' && user && prev.user.id === user.id) return prev;
        return user ? { state: 'in', user } : { state: 'out' };
      });
      if (!user) { setFiles(null); setListError(null); }
    } catch (e) {
      if (seq !== sessionSeq.current) return;
      setAuth(prev => prev.state === 'in' ? prev : { state: 'error', message: errMsg(e) });
    }
  }, []);

  const loadFiles = useCallback(async () => {
    const { paperId: pid, accountId: aid } = scopeRef.current;
    const seq = ++listSeq.current;
    if (!pid || !aid) { setFiles(null); return; }
    setListError(null);
    try {
      const list = await listDesignFiles(pid);
      if (seq !== listSeq.current || scopeRef.current.paperId !== pid || scopeRef.current.accountId !== aid) return;
      setFiles(list);
      onFilesChange?.(pid, aid, list.length > 0);
    } catch (e) {
      if (seq !== listSeq.current || scopeRef.current.paperId !== pid || scopeRef.current.accountId !== aid) return;
      if (isAuthErr(e)) { signOutLocal(); return; }
      setListError(errMsg(e));
    }
  }, [signOutLocal, onFilesChange]);

  const createLocalSession = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    try {
      const user = await createLocalDesignFileUser(localName);
      setAuth({ state: 'in', user });
      setFiles([]);
      setListError(null);
      setNotice(null);
    } catch (error) {
      setNotice(errMsg(error));
    }
  };

  useEffect(() => { void loadSession(); }, [loadSession]);
  useEffect(() => {
    setFiles(null); setListError(null); setNotice(null); setPreview(null); setDeleteTarget(null);
    if (paperId && accountId) void loadFiles();
  }, [paperId, accountId, loadFiles]);
  useEffect(() => {
    if (!getTeamContext() || !paperId || !accountId) return;
    const timer = setInterval(() => { void loadFiles(); }, 12000);
    return () => clearInterval(timer);
  }, [paperId, accountId, loadFiles]);
  useEffect(() => {
    let alive = true;
    const objectUrls: string[] = [];
    setLocalFileUrls({});
    if (isDesktopMode && paperId && files) {
      void Promise.all(files.map(async file => {
        const blob = await getLocalDesignFileBlob(paperId, file.id);
        if (!blob) return null;
        const url = URL.createObjectURL(blob);
        objectUrls.push(url);
        return [file.id, url] as const;
      })).then(entries => {
        if (alive) setLocalFileUrls(Object.fromEntries(entries.filter((entry): entry is readonly [string, string] => entry !== null)));
        else objectUrls.forEach(URL.revokeObjectURL);
      }).catch(error => {
        if (alive) setListError(errMsg(error));
      });
    }
    return () => {
      alive = false;
      objectUrls.forEach(URL.revokeObjectURL);
    };
  }, [files, paperId]);
  useEffect(() => {
    const onFocus = () => { void loadSession().then(() => loadFiles()); };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loadSession, loadFiles]);
  useEffect(() => () => { tasksRef.current.forEach(t => t.controller.abort()); }, []);
  const uploading = tasks.some(t => t.status === 'uploading');
  const pendingPaperKey = [...new Set(tasks.filter(task => task.status === 'uploading').map(task => task.paperId))].sort().join('|');
  useEffect(() => { onPendingPapersChange?.(pendingPaperKey ? pendingPaperKey.split('|') : []); }, [pendingPaperKey, onPendingPapersChange]);
  useEffect(() => {
    if (!uploading) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [uploading]);

  const patchTask = (key: string, patch: Partial<Task>) =>
    setTasks(prev => prev.map(t => t.key === key ? { ...t, ...patch } : t));

  const runTask = (task: Task) => {
    uploadDesignFile(task.paperId, task.file, p => patchTask(task.key, { progress: p }), task.controller.signal)
      .then(done => {
        onFilesChange?.(task.paperId, task.accountId, true);
        setTasks(prev => prev.filter(t => t.key !== task.key));
        const s = scopeRef.current;
        if (s.paperId === task.paperId && s.accountId === task.accountId) {
          setFiles(prev => prev ? [...prev.filter(f => f.id !== done.id), done] : prev);
          void loadFiles();
        }
      })
      .catch(e => {
        if (isAbort(e)) { setTasks(prev => prev.filter(t => t.key !== task.key)); return; }
        if (isAuthErr(e)) signOutLocal();
        patchTask(task.key, { status: 'failed', error: errMsg(e) });
      });
  };

  const startUploads = (list: FileList | null) => {
    if (!list || !paperId || !accountId) return;
    const scoped = tasksRef.current.filter(t => t.paperId === paperId && t.accountId === accountId && t.status === 'uploading').length;
    let room = MAX_FILES - (files?.length ?? 0) - scoped;
    const problems: string[] = [];
    const created: Task[] = [];
    for (const file of Array.from(list)) {
      const invalid = validateDesignFile(file);
      if (invalid) { problems.push(`${file.name}: ${invalid}`); continue; }
      if (room <= 0) { problems.push(`${file.name}: This paper already has ${MAX_FILES} files.`); continue; }
      room--;
      created.push({ key: `${Date.now()}-${Math.random()}`, paperId, accountId, file, progress: 0, status: 'uploading', controller: new AbortController() });
    }
    setNotice(problems.length ? problems.join(' ') : null);
    if (created.length) { setTasks(prev => [...prev, ...created]); created.forEach(runTask); }
  };

  const retryTask = (task: Task) => {
    const next: Task = { ...task, progress: 0, status: 'uploading', error: undefined, controller: new AbortController() };
    setTasks(prev => prev.map(t => t.key === task.key ? next : t));
    runTask(next);
  };
  const cancelTask = (task: Task) => {
    if (task.status === 'uploading') task.controller.abort();
    else setTasks(prev => prev.filter(t => t.key !== task.key));
  };

  const confirmDelete = async () => {
    if (!deleteTarget || !paperId) return;
    setDeleting(true); setDeleteError(null);
    try {
      await deleteDesignFile(paperId, deleteTarget.id);
      setFiles(prev => prev?.filter(f => f.id !== deleteTarget.id) ?? prev);
      setDeleteTarget(null);
    } catch (e) {
      if (isAuthErr(e)) signOutLocal(); else setDeleteError(errMsg(e));
    } finally { setDeleting(false); }
  };

  const signOut = async () => {
    setSigningOut(true);
    try { await logoutDesignFileUser(); signOutLocal(); }
    catch (e) { setNotice(errMsg(e)); }
    finally { setSigningOut(false); }
  };

  const visibleTasks = tasks.filter(t => t.paperId === paperId && t.accountId === accountId);
  const otherActive = tasks.filter(t => t.status === 'uploading' && !(t.paperId === paperId && t.accountId === accountId)).length;
  const atLimit = (files?.length ?? 0) + visibleTasks.filter(t => t.status === 'uploading').length >= MAX_FILES;
  const isImage = (f: DesignFile) => f.previewable && /\.(bmp|jpe?g)$/i.test(f.name);

  return (
    <section className="design-files no-print" data-testid="design-files" aria-label="Design file uploads">
      {auth.state === 'loading' && <div data-testid="design-files-auth-loading" aria-busy="true"><div className="design-files-skeleton" /></div>}

      {auth.state === 'error' && (
        <div className="design-files-error" role="alert" data-testid="design-files-auth-error">
          <span>{auth.message}</span>
          <button type="button" className="design-files-btn" onClick={() => { setAuth({ state: 'loading' }); void loadSession(); }}
            data-testid="design-files-auth-retry"><RefreshCw size={14} aria-hidden="true" /> Try again</button>
        </div>
      )}

      {auth.state === 'out' && (
        <div className="design-files-empty" data-testid="design-files-signed-out">
          {isDesktopMode ? (
            <form onSubmit={createLocalSession} style={{ display: 'grid', gap: 10, justifyItems: 'center' }}>
              <p style={{ margin: 0 }}>Create a local profile to save design files on this computer while offline.</p>
              <label style={{ display: 'grid', gap: 5, width: 'min(100%, 280px)', textAlign: 'left' }}>
                <span>Your name</span>
                <input
                  value={localName}
                  onChange={event => setLocalName(event.target.value)}
                  minLength={2}
                  maxLength={80}
                  required
                  autoComplete="name"
                  data-testid="design-files-local-name"
                />
              </label>
              {notice && <div className="design-files-error" role="alert">{notice}</div>}
              <button type="submit" className="design-files-btn design-files-btn-primary" data-testid="design-files-local-continue">
                <LogIn size={14} aria-hidden="true" /> Continue on this computer
              </button>
              <small>Local profile only; it does not protect this Windows account or sync to the website.</small>
            </form>
          ) : (
            <>
              <p style={{ margin: '0 0 10px' }}>Sign in to keep private textile design files with this paper. Sign-in opens in a new tab so your paper stays open.</p>
              <div className="design-files-actions" style={{ justifyContent: 'center' }}>
                <a className="design-files-btn design-files-btn-primary" href={designFileLoginUrl()} target="_blank" rel="noopener"
                  data-testid="design-files-signin"><LogIn size={14} aria-hidden="true" /> Sign in</a>
                <button type="button" className="design-files-btn" onClick={() => { void loadSession(); }} data-testid="design-files-signin-check">
                  <RefreshCw size={14} aria-hidden="true" /> I have signed in
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {auth.state === 'in' && !paperId && (
        <div className="design-files-empty" data-testid="design-files-no-paper">Open or create a paper to attach design files.</div>
      )}

      {auth.state === 'in' && paperId && (
        <>
          {isDesktopMode && <p className="design-files-meta" role="status">Files are saved on this computer only. They are not uploaded or backed up.</p>}
          <input ref={inputRef} type="file" multiple accept={DESIGN_FILE_ACCEPT} className="hidden-file-input" tabIndex={-1} aria-hidden="true"
            data-testid="design-files-input" onChange={e => { startUploads(e.target.files); e.target.value = ''; }} />
          {otherActive > 0 && <div className="design-files-actions design-files-status">
            <span className="design-files-meta" data-testid="design-files-background">{otherActive} upload{otherActive > 1 ? 's' : ''} still running for another paper</span>
          </div>}

          {notice && <div className="design-files-error" role="alert" data-testid="design-files-notice"><span>{notice}</span>
            <button type="button" className="design-files-btn" onClick={() => setNotice(null)}>Dismiss</button></div>}

          {visibleTasks.length > 0 && (
            <ul className="design-files-list design-files-uploads" data-testid="design-files-uploads" aria-label="Uploads">
              {visibleTasks.map(t => (
                <li key={t.key} className={`design-files-row${t.status === 'failed' ? ' design-files-row-error' : ''}`} data-testid="design-files-upload-item">
                  <div className="design-files-name">
                    {t.file.name}
                    <small>{t.status === 'failed' ? `Upload failed: ${t.error}` : `${formatSize(t.file.size)} - uploading ${t.progress}%`}</small>
                    {t.status === 'uploading' && (
                      <div className="design-files-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={t.progress} aria-label={`Uploading ${t.file.name}`}>
                        <span style={{ transform: `scaleX(${t.progress / 100})` }} />
                      </div>
                    )}
                  </div>
                  {t.status === 'failed' && (
                    <button type="button" className="design-files-btn" onClick={() => retryTask(t)} disabled={atLimit} data-testid="design-files-upload-retry">
                      <RefreshCw size={14} aria-hidden="true" /> Upload again
                    </button>
                  )}
                  <button type="button" className="design-files-btn" onClick={() => cancelTask(t)} data-testid="design-files-upload-cancel">
                    <X size={14} aria-hidden="true" /> {t.status === 'failed' ? 'Remove' : 'Cancel'}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {listError && (
            <div className="design-files-error" role="alert" data-testid="design-files-list-error">
              <span>{listError}</span>
              <button type="button" className="design-files-btn" onClick={() => { void loadFiles(); }} data-testid="design-files-list-retry">
                <RefreshCw size={14} aria-hidden="true" /> Try again
              </button>
            </div>
          )}
          {!listError && files === null && <div data-testid="design-files-list-loading" aria-busy="true"><div className="design-files-skeleton" /><div className="design-files-skeleton" /></div>}
          {files && (
            <ul className="design-files-tiles" data-testid="design-files-list" aria-label="Saved design files">
              <li className="design-files-tile-add-wrap">
                <button type="button" className="design-files-tile design-files-tile-add" disabled={atLimit}
                  title={atLimit ? `This paper already has ${MAX_FILES} files` : undefined} onClick={() => inputRef.current?.click()}
                  aria-label="Add design files" data-testid="design-files-upload">
                  <Plus size={26} strokeWidth={1.5} aria-hidden="true" />
                  <span>Add files</span>
                </button>
              </li>
              {files.map(f => {
                const img = isImage(f);
                const Icon = img ? FileImage : FileCode2;
                return (
                  <li key={f.id} className="design-files-tile" title={f.name} data-testid="design-files-item">
                    <span className={`design-files-tile-icon${img ? ' is-image' : ''}`} aria-hidden="true"><Icon size={22} strokeWidth={1.6} /></span>
                    <span className="design-files-tile-name">{f.name}</span>
                    <span className="design-files-tile-meta">{extOf(f.name)} · {formatSize(f.size)}</span>
                    <span className="design-files-tile-actions">
                      {img && (
                        <button type="button" className="design-files-icon-btn" onClick={() => { setPreviewFailed(false); setPreview(f); }}
                          aria-label={`Preview ${f.name}`} title="Preview" data-testid="design-files-preview">
                          <Eye size={15} aria-hidden="true" />
                        </button>
                      )}
                      <a className="design-files-icon-btn" href={isDesktopMode ? localFileUrls[f.id] : designFileUrl(paperId, f.id, 'download')} download={f.name}
                        aria-disabled={isDesktopMode && !localFileUrls[f.id]}
                        aria-label={`Download ${f.name}`} title="Download" data-testid="design-files-download">
                        <Download size={15} aria-hidden="true" />
                      </a>
                      <button type="button" className="design-files-icon-btn design-files-icon-danger" onClick={() => { setDeleteError(null); setDeleteTarget(f); }}
                        aria-label={`Delete ${f.name}`} title="Delete" data-testid="design-files-delete">
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}

      {auth.state === 'in' && (
        <div className="design-files-head">
          <div className="design-files-actions">
            <span className="design-files-meta" data-testid="design-files-user">{isDesktopMode ? 'Local profile: ' : 'Signed in as '}{auth.user.name}</span>
            <button type="button" className="design-files-btn" onClick={signOut} disabled={uploading || signingOut}
              data-testid="design-files-signout" title={uploading ? 'Wait for uploads to finish' : undefined}>
              <LogOut size={14} aria-hidden="true" /> Sign out
            </button>
          </div>
        </div>
      )}

      <AlertDialog.Root open={deleteTarget !== null} onOpenChange={open => { if (!open && !deleting) setDeleteTarget(null); }}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="yarn-delete-overlay" />
          <AlertDialog.Content className="yarn-delete-dialog" data-testid="design-files-delete-dialog">
            <div className="yarn-delete-icon"><Trash2 size={23} aria-hidden="true" /></div>
            <AlertDialog.Title className="yarn-delete-title">Delete design file?</AlertDialog.Title>
            <AlertDialog.Description className="yarn-delete-description">The original file will be removed from this paper. The paper itself will not change.</AlertDialog.Description>
            {deleteTarget && <div className="yarn-delete-summary"><strong>{deleteTarget.name}</strong><span>{formatSize(deleteTarget.size)}</span></div>}
            {deleteError && <p className="yarn-delete-error" role="alert">{deleteError}</p>}
            <div className="yarn-delete-footer">
              <AlertDialog.Cancel className="yarn-delete-button yarn-delete-cancel" data-testid="design-files-delete-cancel" disabled={deleting}>Cancel</AlertDialog.Cancel>
              <AlertDialog.Action className="yarn-delete-button yarn-delete-confirm" data-testid="design-files-delete-confirm" disabled={deleting}
                onClick={e => { e.preventDefault(); void confirmDelete(); }}>
                <Trash2 size={15} aria-hidden="true" /> {deleting ? 'Deleting' : 'Delete file'}
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>

      <Dialog.Root open={preview !== null} onOpenChange={open => { if (!open) setPreview(null); }}>
        <Dialog.Portal>
          <Dialog.Overlay className="yarn-delete-overlay" />
          <Dialog.Content className="design-files-preview" data-testid="design-files-preview-dialog">
            <Dialog.Title className="design-files-preview-title">{preview?.name}</Dialog.Title>
            <Dialog.Description className="sr-only">Original image preview</Dialog.Description>
            <div className="design-files-preview-body">
              {preview && paperId && (isDesktopMode && !localFileUrls[preview.id]
                ? <p style={{ padding: 20, textAlign: 'center' }}>Loading saved image…</p>
                : previewFailed
                  ? <p data-testid="design-files-preview-error" style={{ padding: 20, textAlign: 'center' }}>This image could not be shown here. Download the original to open it.</p>
                  : <img src={isDesktopMode ? localFileUrls[preview.id] : designFileUrl(paperId, preview.id, 'preview')} alt={preview.name} decoding="async" onError={() => setPreviewFailed(true)} data-testid="design-files-preview-image" />)}
            </div>
            <div className="design-files-preview-foot">
              {preview && paperId && <a className="design-files-btn" href={isDesktopMode ? localFileUrls[preview.id] : designFileUrl(paperId, preview.id, 'download')} download={preview.name}><Download size={14} aria-hidden="true" /> Download original</a>}
              <Dialog.Close className="design-files-btn" data-testid="design-files-preview-close">Close</Dialog.Close>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}
