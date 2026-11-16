import { useState } from 'react';
import { DropdownMenuItem, DropdownMenuLabel } from './components/ui/dropdown-menu';
import { normalizeWorkspaceTabColor, workspaceTabColorValue, workspaceTabColors } from './workspace-tabs';

function CustomColor({ value, subject, onApply }: {
  value: string; subject: string; onApply: (color: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState(false);
  const updateDraft = (color: string) => { setDraft(color); setError(false); };
  return <form className="workspace-tab-custom-color" onKeyDown={event => event.stopPropagation()} onSubmit={event => {
    event.preventDefault();
    const color = normalizeWorkspaceTabColor(draft);
    if (!color || !color.startsWith('#')) { setError(true); return; }
    onApply(color);
    setDraft(color);
    setError(false);
  }}>
    <label className="workspace-tab-custom-label">Custom color
      <input type="color" aria-label={`Choose custom ${subject} color`} value={/^#[0-9a-f]{6}$/i.test(draft) ? draft : value}
        onChange={event => updateDraft(event.currentTarget.value)} />
    </label>
    <div className="workspace-tab-custom-controls">
      <input aria-label={`Custom ${subject} color HEX code`} placeholder="#123ABC" value={draft} maxLength={7} spellCheck={false}
        aria-invalid={error} onChange={event => updateDraft(event.currentTarget.value)} />
      <button type="submit">Apply</button>
    </div>
    {error && <span role="alert">Enter a valid HEX color, e.g. #123ABC.</span>}
  </form>;
}

export default function TabColorOptions({ value, subject = 'tab', onChange }: {
  value?: string; subject?: 'tab' | 'beam'; onChange: (color: string) => void;
}) {
  const colorValue = workspaceTabColorValue(value);
  const label = subject === 'beam' ? 'Beam color' : 'Tab color';
  return <>
    <DropdownMenuLabel>{label}</DropdownMenuLabel>
    <div className="workspace-tab-color-grid" role="group" aria-label={label}>
      {workspaceTabColors.map(color => <DropdownMenuItem
        className="workspace-tab-color-item" key={color.id} role="menuitemradio"
        aria-checked={(value ?? 'blue') === color.id}
        aria-label={`Set ${subject} color ${color.label}`} title={color.label}
        onSelect={() => onChange(color.id)}
      >
        <span className="workspace-tab-color-dot" style={{ backgroundColor: color.value }} />
        <span className="workspace-tab-color-label">{color.label}</span>
      </DropdownMenuItem>)}
    </div>
    <CustomColor key={colorValue} value={colorValue} subject={subject} onApply={onChange} />
  </>;
}
