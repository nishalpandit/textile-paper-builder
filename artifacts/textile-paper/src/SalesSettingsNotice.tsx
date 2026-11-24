import { useContext, useState, type ReactNode } from "react";
import { ArrowLeft, ChevronRight, CircleUserRound, CloudDownload, Factory, HardDrive, ReceiptText, UserPlus } from "lucide-react";
import { AdminSettingsContext } from "./admin-settings-context";
import "./sales.css";
import "./admin-settings.css";

const pages = {
  profile: { title: "Profile", description: "View your account and registration details.", icon: CircleUserRound },
  "create-designer": { title: "Create Designer", description: "Create designer accounts and manage access.", icon: UserPlus },
  "create-production-account": { title: "Create Production Account", description: "Production accounts and access settings.", icon: Factory },
  "plan-bills": { title: "Plan & Bills", description: "See your plan, purchase date, and bills.", icon: ReceiptText },
  storage: { title: "Storage", description: "Check purchased, used, and remaining storage.", icon: HardDrive },
  "daily-backup": { title: "Daily Backup", description: "Download a dated workspace copy to your PC.", icon: CloudDownload },
};
type Page = keyof typeof pages;

export function SettingsDetail({ page, onBack, children }: { page: Exclude<Page, "create-designer">; onBack: () => void; children?: ReactNode }) {
  return <section className="sales-settings-notice admin-settings" aria-labelledby="admin-settings-title" data-testid={`page-settings-${page}`}>
    <button className="admin-settings-back" type="button" onClick={onBack} data-testid="button-back-to-settings">
      <ArrowLeft size={15} aria-hidden="true" /> Back to Settings
    </button>
    <p className="sales-eyebrow">User Admin · Settings</p>
    <h1 id="admin-settings-title">{pages[page].title}</h1>
    <p className="sales-sub">{pages[page].description}</p>
    {children}
    {page === "create-production-account" && <div className="admin-settings-panel">
      <h2>Account creation is not enabled</h2>
      <p>Production accounts will be available once production permissions are defined.</p>
    </div>}
    {page === "plan-bills" && <div className="admin-settings-panel">
      <h2>Plan details</h2>
      <dl className="admin-settings-fields">
        <div><dt>Current plan</dt><dd>Not available</dd></div>
        <div><dt>Purchase date</dt><dd>Not available</dd></div>
      </dl>
      <h2>Billing history</h2>
      <p>Billing is not connected yet. No bills are available.</p>
    </div>}
    {page === "storage" && <div className="admin-settings-panel admin-storage-panel">
      <div className="admin-storage-ring" aria-hidden="true"><HardDrive size={27} /></div>
      <div>
        <h2>Cloud storage</h2>
        <p>Usage will appear when a storage plan is connected.</p>
        <dl className="admin-settings-fields" data-testid="text-storage-capacity">
          <div><dt>Purchased</dt><dd>Not available</dd></div>
          <div><dt>Used</dt><dd>Not available</dd></div>
          <div><dt>Remaining</dt><dd>Not available</dd></div>
        </dl>
      </div>
    </div>}
  </section>;
}

export default function SalesSettingsNotice() {
  const adminSettings = useContext(AdminSettingsContext);
  const [page, setPage] = useState<Page | null>(null);
  const back = () => setPage(null);
  if (page && adminSettings) {
    if (page === "create-designer") return adminSettings.renderDesignerPage(back);
    return <SettingsDetail page={page} onBack={back}>
      {page === "profile" && adminSettings.renderProfile()}
      {page === "daily-backup" && adminSettings.renderBackup()}
    </SettingsDetail>;
  }
  return <section className="sales-settings-notice admin-settings" aria-labelledby="admin-settings-title" data-testid="sales-settings-notice">
    <p className="sales-eyebrow">User Admin · Settings</p>
    <h1 id="admin-settings-title">Settings</h1>
    {adminSettings ? <>
      <p className="sales-sub">Manage your account, team, storage, and backups.</p>
      <nav className="admin-settings-grid" aria-label="User Admin Settings">
        {(Object.keys(pages) as Page[]).map(id => {
          const { title, description, icon: Icon } = pages[id];
          return <button className="admin-settings-card" key={id} type="button" data-testid={`button-settings-${id}`} onClick={() => setPage(id)}>
            <span className="admin-settings-icon"><Icon size={21} aria-hidden="true" /></span>
            <span><strong>{title}</strong><span>{description}</span></span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>;
        })}
      </nav>
    </> : <div className="sales-empty"><p>Sign in as the studio admin on the website to open account settings.</p></div>}
  </section>;
}
