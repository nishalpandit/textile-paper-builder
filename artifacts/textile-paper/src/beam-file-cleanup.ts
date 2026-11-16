import { deletePaperDesignFiles, getDesignFileUser } from './design-files-client';
import { readWorkspaceTabFileOwners } from './workspace-tabs';

type CleanupServices = {
  readOwners: typeof readWorkspaceTabFileOwners;
  getUser: () => Promise<{ id: string } | null>;
  deletePaperFiles: (paperId: string) => Promise<void>;
};
const services: CleanupServices = {
  readOwners: readWorkspaceTabFileOwners, getUser: getDesignFileUser, deletePaperFiles: deletePaperDesignFiles,
};

export async function cleanupBeamFiles(tabIds: string[], api: CleanupServices = services) {
  let removedFileGroups = 0;
  try {
    const ownersByPaper = new Map<string, Set<string>>();
    // Validate every archive and every owner before making the first destructive request.
    for (const tabId of tabIds) {
      const info = api.readOwners(tabId);
      if (info.error) return { removedFileGroups, error: `${info.error} The beam was kept.` };
      for (const record of info.records) {
        const owners = ownersByPaper.get(record.paperId) ?? new Set<string>();
        record.ownerIds.forEach(owner => owners.add(owner));
        if (owners.size) ownersByPaper.set(record.paperId, owners);
      }
    }
    if (ownersByPaper.size) {
      const user = await api.getUser();
      if (!user || [...ownersByPaper.values()].some(owners => [...owners].some(owner => owner !== user.id))) {
        return { removedFileGroups, error: 'Sign in with the account that owns every attached file. The beam and its papers were kept.' };
      }
      for (const paperId of ownersByPaper.keys()) {
        await api.deletePaperFiles(paperId);
        removedFileGroups += 1;
      }
    }
    return { removedFileGroups, error: null as string | null };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'File cleanup failed.';
    return { removedFileGroups, error: removedFileGroups
      ? `Some attached files were deleted, but the beam and its papers were kept. ${message} Retry to finish cleanup.`
      : `${message} The beam and its papers were kept.` };
  }
}
