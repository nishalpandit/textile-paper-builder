import "./sales.css";

export type SalesTab = "yarn" | "designer" | "costing" | "settings";

const TABS: { id: SalesTab; label: string }[] = [
  { id: "yarn", label: "Yarn Library" },
  { id: "designer", label: "Designer" },
  { id: "costing", label: "Costing" },
  { id: "settings", label: "Settings" },
];

export default function SalesNavigation({ activeTab, onSelect }: { activeTab: SalesTab; onSelect: (tab: SalesTab) => void }) {
  return (
    <nav className="sales-nav" aria-label="Sales navigation" data-testid="sales-navigation">
      <span className="sales-nav-label">Sales</span>
      <ul className="sales-nav-list">
        {TABS.map((t) => (
          <li key={t.id}>
            <button
              type="button"
              className={`sales-nav-tab${activeTab === t.id ? " is-active" : ""}`}
              aria-current={activeTab === t.id ? "page" : undefined}
              aria-pressed={activeTab === t.id}
              data-testid={`sales-tab-${t.id}`}
              onClick={() => onSelect(t.id)}
            >
              {t.label}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
