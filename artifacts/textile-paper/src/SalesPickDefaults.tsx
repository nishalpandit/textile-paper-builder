import { useState } from 'react';

export default function SalesPickDefaults({ rate, weftCount, pageDefault, globalDefault, pageBlocked, globalBlocked, onSet, kind = 'pick' }: {
  rate: string; weftCount: number; pageDefault?: string; globalDefault: string | null;
  pageBlocked: boolean; globalBlocked: boolean;
  onSet: (scope: 'weft' | 'all', count: number, rate: string | null) => boolean;
  kind?: 'pick' | 'gst';
}) {
  const name = kind === 'gst' ? 'GST' : 'Pick Rate';
  const unit = kind === 'gst' ? '%' : '';
  const [message, setMessage] = useState('');
  const apply = (scope: 'weft' | 'all', value: string | null) => {
    const ok = onSet(scope, weftCount, value);
    setMessage(ok ? value === null ? `Default removed. Any ${name} entered directly on a paper is unchanged.`
      : scope === 'all' ? `Default ${name} for all papers: ${value}${unit}` : `Default ${name} for ${weftCount} Weft on this page: ${value}${unit}` : 'Could not save the default. See the message below.');
  };
  return <div className="sales-pick-defaults no-print">
    <details>
      <summary data-testid={kind === 'gst' ? 'gst-default-menu' : 'pick-rate-default-menu'}>{name} Default</summary>
      <div className="sales-default-menu">
        <p>Any {name} entered directly on a paper stays unchanged. This page’s Weft default takes precedence over the default for all papers.</p>
        <button type="button" className="btn" data-testid={`set-${kind}-default-weft`} disabled={!rate || pageBlocked} onClick={() => apply('weft', rate)}>This page · {weftCount} Weft</button>
        <button type="button" className="btn" data-testid={`set-${kind}-default-all`} disabled={!rate || globalBlocked} onClick={() => apply('all', rate)}>All papers</button>
        <button type="button" className="btn" data-testid={`clear-${kind}-default-weft`} disabled={pageDefault === undefined || pageBlocked} onClick={() => apply('weft', null)}>Clear this Weft default</button>
        <button type="button" className="btn" data-testid={`clear-${kind}-default-all`} disabled={globalDefault === null || globalBlocked} onClick={() => apply('all', null)}>Clear default for all papers</button>
      </div>
    </details>
    <span>Default: {pageDefault !== undefined ? `${weftCount} Weft · ${pageDefault}${unit}` : globalDefault !== null ? `All papers · ${globalDefault}${unit}` : kind === 'gst' ? 'Initial 5%' : 'Not set'}</span>
    {message && <span role="status" data-testid={`${kind}-default-status`}>{message}</span>}
  </div>;
}
