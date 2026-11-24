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
        <p>अपने डिज़ाइनरों की आईडी और पासवर्ड बनाएँ, एक्सेस सँभालें और उनके साझा पेपर खोलें।</p>
        {adminSettings ? <button className="sales-settings-create" type="button" data-testid="button-settings-create-designer" onClick={() => setDesignerPage(true)}>Create Designer</button>
          : <p>यह सुविधा ऑनलाइन वेबसाइट में मुख्य स्टूडियो एडमिन के लॉगिन से उपलब्ध है।</p>}
      </div>
    </div>
  );
}
