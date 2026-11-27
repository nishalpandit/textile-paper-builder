const buildStorageKey = "textile-app-last-seen-build-v1";

export function hasNewAppBuild(buildId: string, hadPreviousAppData: boolean) {
  try {
    const previous = localStorage.getItem(buildStorageKey);
    localStorage.setItem(buildStorageKey, buildId);
    return previous === null ? hadPreviousAppData : previous !== buildId;
  } catch {
    // A storage restriction should never prevent the app from opening.
    return false;
  }
}
