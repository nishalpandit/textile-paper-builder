import { useContext, useState } from "react";
import { AdminSettingsContext } from "./admin-settings-context";
import "./sales.css";

export default function SalesSettingsNotice() {
  const adminSettings = useContext(AdminSettingsContext);
  const [designerPage, setDesignerPage] = useState(false);
  if (designerPage && adminSettings) {
    return adminSettings.renderDesignerPage(() => setDesignerPage(false));
  }
  return (
    <div className="sales-settings-notice" data-testid="sales-settings-notice">
      <p className="sales-eyebrow">User Admin · Settings</p>
      <h1>Settings</h1>
      <div className="sales-empty">
        <h2>Create Designer</h2>
        <p>Create designer IDs and passwords, manage access, and open shared papers.</p>
        {adminSettings ? <button className="sales-settings-create" type="button" data-testid="button-settings-create-designer" onClick={() => setDesignerPage(true)}>Create Designer</button>
          : <p>Sign in as the studio admin on the website to manage designers.</p>}
      </div>
    </div>
  );
}
