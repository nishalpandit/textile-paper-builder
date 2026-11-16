import { useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import { Layers3, Pencil, Plus } from 'lucide-react';
import type { WorkspaceBeam } from './workspace-beams';
import { workspaceTabColorValue } from './workspace-tabs';
import BeamTabMenu from './BeamTabMenu';

type Props = {
  beams: WorkspaceBeam[];
  activeBeamId: string;
  onSelect: (id: string) => void;
  onAdd: () => string;
  onRename: (id: string, name: string) => void;
  onColorChange: (id: string, color: string) => void;
  onDelete: (id: string) => Promise<string | null>;
  pendingTabIds: string[];
};

export default function BeamTabBar({ beams, activeBeamId, onSelect, onAdd, onRename, onColorChange, onDelete, pendingTabIds }: Props) {
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const escaped = useRef(false);
  const beginRename = (id: string, name: string) => {
    escaped.current = false;
    setRenamingId(id);
    setDraftName(name);
  };
  const finishRename = () => {
    if (renamingId && !escaped.current) onRename(renamingId, draftName);
    setRenamingId(null);
  };
  const handleKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') { event.preventDefault(); finishRename(); }
    if (event.key === 'Escape') { event.preventDefault(); escaped.current = true; setRenamingId(null); }
  };

  return <nav className="beam-tab-bar no-print" aria-label="Beams">
    <span className="beam-tab-label"><Layers3 size={16} aria-hidden="true" /> Beam</span>
    <div className="beam-tab-list" role="tablist" aria-label="Beam groups">
      {beams.map(beam => <div className={`beam-tab${beam.id === activeBeamId ? ' is-active' : ''}`} key={beam.id}
        style={{ '--beam-tab-color': workspaceTabColorValue(beam.color) } as CSSProperties}>
        {renamingId === beam.id ? <input
          className="workspace-tab-name-input" aria-label="Beam name" placeholder="Beam name"
          autoFocus maxLength={48} value={draftName}
          onFocus={event => event.currentTarget.select()}
          onChange={event => setDraftName(event.currentTarget.value)}
          onBlur={finishRename} onKeyDown={handleKey}
        /> : <>
          <button type="button" className="beam-tab-select" role="tab"
            aria-selected={beam.id === activeBeamId} aria-controls="beam-page-tabs"
            title={`${beam.name} — double-click to rename`}
            data-testid={`beam-tab-${beam.id}`}
            onClick={() => onSelect(beam.id)} onDoubleClick={() => beginRename(beam.id, beam.name)}
          >{beam.name}</button>
          <button type="button" className="workspace-tab-rename" aria-label={`Rename beam ${beam.name}`}
            title="Rename beam" onClick={() => beginRename(beam.id, beam.name)}
          ><Pencil size={13} /></button>
          <BeamTabMenu beam={beam} lastBeam={beams.length <= 1}
            uploading={beam.tabs.some(tab => pendingTabIds.includes(tab.id))}
            onRename={() => beginRename(beam.id, beam.name)}
            onColorChange={color => onColorChange(beam.id, color)} onDelete={() => onDelete(beam.id)} />
        </>}
      </div>)}
    </div>
    <button type="button" className="beam-tab-add" aria-label="Add a new beam"
      title="New beam" data-testid="beam-tab-add"
      onClick={() => { const id = onAdd(); beginRename(id, ''); }}
    ><Plus size={16} aria-hidden="true" /><span>New beam</span></button>
  </nav>;
}
