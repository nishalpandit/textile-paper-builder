import { useEffect, useState } from "react";
import { hasNewAppBuild } from "./app-update-notice";
import "./app-update-notice.css";

export default function AppUpdateNotice({ hadPreviousAppData }: { hadPreviousAppData: boolean }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    setVisible(hasNewAppBuild(import.meta.env.VITE_APP_BUILD_ID, hadPreviousAppData));
  }, [hadPreviousAppData]);
  if (!visible) return null;

  return (
    <aside className="app-update-notice" role="status" aria-live="polite" aria-atomic="true">
      <span className="app-update-notice__mark" aria-hidden="true">✓</span>
      <div className="app-update-notice__copy">
        <strong>App updated</strong>
        <span>The latest version is ready. Your saved work is unchanged.</span>
      </div>
      <button type="button" onClick={() => setVisible(false)}>Got it</button>
    </aside>
  );
}
