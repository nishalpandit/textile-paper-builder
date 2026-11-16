import "./sales.css";

export default function SalesSettingsNotice() {
  return (
    <div className="sales-settings-notice" data-testid="sales-settings-notice">
      <p className="sales-eyebrow">Sales · Settings</p>
      <h1>Settings</h1>
      <div className="sales-empty">
        <h2>Sales, User और Admin Settings बाद में तय होंगी</h2>
        <p>इन सेटिंग्स और अनुमतियों (कौन क्या देख या बदल सकता है) का विवरण आप बाद में बताएँगे। तब तक यहाँ कोई नियंत्रण उपलब्ध नहीं है।</p>
        <p>अभी विभागों के दृश्य अलग हैं, लेकिन भूमिका के हिसाब से प्रवेश रोकने की व्यवस्था लागू नहीं है।</p>
      </div>
    </div>
  );
}
