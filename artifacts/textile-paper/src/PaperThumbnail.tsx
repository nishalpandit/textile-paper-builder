import type { SavedSheet, YarnRow } from './sheet-types';
import { useEffect, useRef, useState } from 'react';
import { calculateWeft, calculateAveragePick } from './weft-calculations';
import { calculateWarpCard } from './warp-calculations';
import type { LibraryYarn } from './yarn-library-store';
import SalesCostCell, { salesPaperColumnWidths } from './SalesCostCell';
import SalesTotalCost from './SalesTotalCost';
import SalesPickChargeLine from './SalesPickChargeLine';
import SalesFabricCostRows from './SalesFabricCostRows';
import MatchingPaperTables from './matching/MatchingPaperTables';

const widths = ['21.5%', '8%', '7.5%', '9%', '26.01%', '7.49%', '10.48%', '10.02%'];
const blankRow = (index: number): YarnRow => ({ id: `preview-${index}`, marker: String(index + 1), rowLabel: String(index + 1), yarn: '', denier: '', rxp: '', wpm: '', card: '' });
const number = (value: string | undefined) => Number(value) || 0;
const fixed = (value: number) => value.toFixed(3);
const pickText = (value: number | null) => value === null ? '' : String(Number(value.toFixed(2)));

/** Read-only miniature of the production paper, using its actual table and page styles. */
export default function PaperThumbnail({ weftCount, sheet, fullSize = false, costYarns, pickCharge, gstPercent, rpm, matching = false }: { weftCount: number; sheet?: SavedSheet; fullSize?: boolean; costYarns?: LibraryYarn[]; pickCharge?: string; gstPercent?: string; rpm?: string; matching?: boolean }) {
  const details = sheet?.details;
  const warp = sheet?.warpRows ?? [blankRow(0)];
  const weft = sheet?.weftRows ?? Array.from({ length: weftCount }, (_, index) => blankRow(index));
  const pageRef = useRef<HTMLElement>(null);
  const [compactHeight, setCompactHeight] = useState(() => Math.ceil(110 + 23 * (warp.length + weft.length + 1)));
  useEffect(() => {
    const page = pageRef.current;
    if (!matching || fullSize || !page) return;
    const measure = () => { if (page.offsetHeight > 0) setCompactHeight(Math.ceil(page.offsetHeight)); };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(page);
    return () => observer.disconnect();
  }, [matching, fullSize]);
  const results = weft.map(row => calculateWeft(row, { designHeight: details?.designHeight ?? '', width: details?.width ?? '', weftWastage: details?.weftWastage ?? '10' }));
  const totalCard = details?.weftTotalCard ?? String(weft.reduce((sum, row) => sum + number(row.card), 0));
  const pick = calculateAveragePick(totalCard, details?.designHeight ?? '');
  const totalWpm = details?.referenceWpm.trim() ? number(details.referenceWpm)
    : warp.reduce((sum, row) => sum + number(row.wpm), 0)
      + Object.values(sheet?.edgeRows ?? {}).reduce((sum, row) => sum + number(row.wpm), 0)
      + results.reduce((sum, row) => sum + (row.wpm ?? 0), 0);
  const cellStyle = (table: string, row: string, column: number) => sheet?.cellFormats[`${table}:${row}:${column}`];
  const columns = <colgroup>{(costYarns ? salesPaperColumnWidths.map(width => `${width}%`) : widths).map((width, index) => <col key={index} style={{ width }} />)}</colgroup>;
  const yarnCells = (row: YarnRow, table: string, rowKey: string, rxp = row.rxp, wpm = row.wpm, card = row.card, startColumn = 3, costWeight: string | number | null = wpm) => <>
    <td style={cellStyle(table, rowKey, startColumn)}>{row.denier}</td>
    <td className="row-yarn" style={cellStyle(table, rowKey, startColumn + 1)}>{row.yarn}</td>
    <td style={cellStyle(table, rowKey, startColumn + 2)}>{rxp}</td>
    <td style={cellStyle(table, rowKey, startColumn + 3)}>{wpm}</td>
    <td className="card-cell" style={cellStyle(table, rowKey, startColumn + 4)}>{card}</td>
    {costYarns && <SalesCostCell row={row} wpm={costWeight} yarns={costYarns} label={`${table} ${rowKey} cost`} />}
  </>;

  const content = (
        <article ref={pageRef} className={`paper pd-preview-page${matching ? ' matching-paper' : ''}${costYarns ? ' sales-cost-paper' : ''}`}>
          <div className="pd-preview-brand">{details?.brand}</div>
          <div className="paper-date"><span className="pd-preview-date">{details?.date}</span></div>
          <div className="paper-design">
            <span className="design-label">{matching ? 'MATCHING NO-' : 'DESIGN NO-'}</span><span className="pd-preview-design">{details?.designNo}</span>
          </div>
          {matching ? <MatchingPaperTables sheet={sheet} warp={warp} weft={weft} /> : <>
          <table className="sheet-table">
            {columns}
            <thead><tr><th colSpan={3}></th><th>Denier</th><th className="yarn-heading">YARN</th><th>R × P</th><th>W. P/M</th><th className="card-cell">CARD</th>{costYarns && <th className="sales-cost-heading">COST</th>}</tr></thead>
            <tbody>
              <tr className="table-spacer"><td colSpan={costYarns ? 9 : 8}></td></tr>
              {warp.map((row, index) => <tr key={row.id}>
                <td style={cellStyle('warp', row.id, 0)}>{index === 0 && <div className="cell-pair"><strong>WIDTH (in)</strong><span>{details?.width}</span></div>}</td>
                <td style={cellStyle('warp', row.id, 1)}>{index === 0 && <strong>WARP</strong>}</td>
                <td style={cellStyle('warp', row.id, 2)}>{row.marker}</td>
                {yarnCells(row, 'warp', row.id, row.rxp, row.wpm, index === 0 && !row.cardManual ? calculateWarpCard(details?.width ?? '', row.rxp) : row.card)}
              </tr>)}
              {(['selvedge', 'lino'] as const).map(kind => {
                const row = sheet?.edgeRows[kind] ?? blankRow(0);
                const key = kind === 'selvedge' ? 'warp-selvedge-label' : 'warp-selvedge-value';
                return <tr key={kind}>
                  <td></td><td colSpan={2} className="edge-label">{kind === 'selvedge' ? "Selvedge end's" : "Lino end's"}</td>
                  {yarnCells(row, 'warp', key, '', row.wpm, row.card, 2)}
                </tr>;
              })}
            </tbody>
          </table>
          <div className="pd-preview-loom"><strong className="on-loom-pick">ON LOOM PICK&nbsp; {details?.onLoomPickManual && details.onLoomPick.trim() ? details.onLoomPick : pickText(results[0].averagePick)}</strong>{weft.length === 1 && <span>Weft wastage&nbsp; {details?.weftWastage ?? '10'} %</span>}</div>
          <table className="sheet-table weft-table">
            {columns}
            <tbody>{weft.map((row, index) => <tr key={row.id}>
              <td className="height-cell" style={cellStyle('weft', row.id, 0)}>
                {index === 0 ? <div className="cell-pair"><span className="dimension-label">DESIGN HEIGHT (in)</span><span>{details?.designHeight}</span></div>
                  : index === weft.length - 1 && <span className="pd-preview-wastage">Weft wastage&nbsp; {details?.weftWastage ?? '10'} %</span>}
              </td>
              <td style={cellStyle('weft', row.id, 1)}>{index === 0 && <strong>WEFT</strong>}</td>
              <td style={cellStyle('weft', row.id, 2)}>{row.rowLabel ?? row.marker}</td>
              {yarnCells(row, 'weft', row.id, pickText(results[index].averagePick), results[index].wpm === null ? '' : fixed(results[index].wpm!), row.card, 3, results[index].wpm)}
            </tr>)}</tbody>
          </table>
          <div className={costYarns ? 'sales-preview-summary' : undefined}>
          <div className="pd-preview-totals">
            <div className="total-line"><span>TOTAL</span><span>{pickText(pick.value)}</span><span>{fixed(totalWpm)}</span><span className="card-cell">{totalCard}</span></div>
            {costYarns ? <SalesPickChargeLine rate={pickCharge} averagePick={pick.value} />
              : <div className="total-line"><span>{details?.totalMeters.trim() || '100'}</span><span>MTR</span><span>{fixed(totalWpm * number(details?.totalMeters.trim() || '100') * .94)}</span><span>Weight</span></div>}
            {costYarns && sheet && <SalesFabricCostRows sheet={sheet} yarns={costYarns} rate={pickCharge} averagePick={pick.value} gstPercent={gstPercent} rpm={rpm} />}
          </div>
          {costYarns && sheet && <SalesTotalCost sheet={sheet} yarns={costYarns} />}
          </div>
          </>}
          {!matching && <div className="swatch-wrap">
            <div className={`pd-preview-swatch${sheet?.swatch ? ' has-image' : ''}`}>
              {sheet?.swatch ? <img src={sheet.swatch} alt="" loading={fullSize ? 'eager' : 'lazy'} style={{ transform: `scale(${sheet.swatchScale / 100}, ${sheet.swatchScaleY / 100})` }} />
                : <span>INSERT IMAGE<br />PNG/JPG/BMP</span>}
            </div>
          </div>}
        </article>
  );
  return fullSize ? content : (
    <svg className="pd-paper-preview" viewBox={`0 0 720 ${matching ? compactHeight : 1040}`} aria-hidden="true" focusable="false">
      <foreignObject width="720" height={matching ? compactHeight : 1040}>{content}</foreignObject>
    </svg>
  );
}
