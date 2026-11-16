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
    setMessage(ok ? value === null ? `डिफॉल्ट हटा दिया। अलग से भरा पेपर का ${name} नहीं बदला है।`
      : scope === 'all' ? `सभी पेपरों के लिए डिफॉल्ट ${name}: ${value}${unit}` : `इस Page के ${weftCount} Weft का डिफॉल्ट ${name}: ${value}${unit}` : 'डिफॉल्ट सेव नहीं हुआ। नीचे दी गई सूचना देखें।');
  };
  return <div className="sales-pick-defaults no-print">
    <details>
      <summary data-testid={kind === 'gst' ? 'gst-default-menu' : 'pick-rate-default-menu'}>{name} Default</summary>
      <div className="sales-default-menu">
        <p>अलग से भरा हुआ पेपर का {name} नहीं बदलेगा। इस Page का Weft डिफॉल्ट, सभी पेपरों के डिफॉल्ट से पहले लागू होगा।</p>
        <button type="button" className="btn" data-testid={`set-${kind}-default-weft`} disabled={!rate || pageBlocked} onClick={() => apply('weft', rate)}>इस Page · {weftCount} Weft</button>
        <button type="button" className="btn" data-testid={`set-${kind}-default-all`} disabled={!rate || globalBlocked} onClick={() => apply('all', rate)}>सभी पेपरों के लिए</button>
        <button type="button" className="btn" data-testid={`clear-${kind}-default-weft`} disabled={pageDefault === undefined || pageBlocked} onClick={() => apply('weft', null)}>इस Weft का डिफॉल्ट हटाएँ</button>
        <button type="button" className="btn" data-testid={`clear-${kind}-default-all`} disabled={globalDefault === null || globalBlocked} onClick={() => apply('all', null)}>सभी का डिफॉल्ट हटाएँ</button>
      </div>
    </details>
    <span>डिफॉल्ट: {pageDefault !== undefined ? `${weftCount} Weft · ${pageDefault}${unit}` : globalDefault !== null ? `सभी पेपर · ${globalDefault}${unit}` : kind === 'gst' ? 'शुरुआती 5%' : 'नहीं रखा'}</span>
    {message && <span role="status" data-testid={`${kind}-default-status`}>{message}</span>}
  </div>;
}
