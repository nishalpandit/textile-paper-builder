import { useCallback, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { WorkspaceDockContext } from './workspace-dock';
import WorkspaceNavigation from './WorkspaceNavigation';
import { canAccessUserAdmin, canAccessWorkspaceSection, assignedWorkspaceSection, getTeamContext } from './team-runtime';
import CompanyYarnLibrary from './account/CompanyYarnLibrary';
import { matchingPaperOptions } from './matching/paper-workspace-storage';
import { setSyncDraftOpen } from './sync-drafts';
import { hydrationEvent } from './sync-hydration';
import { nextMatchingPaperNumber } from './matching/paper-numbers';
import MatchingPaperTables from './matching/MatchingPaperTables';
import LoomShedWorkspace from './loom-shed/LoomShedWorkspace';
import { accountStorage as localStorage } from './account-storage';
import { PanelLeftClose, PanelLeftOpen, Plus, RotateCcw, Trash2, X } from 'lucide-react';
import { CellFormattingProvider, FormattedTable, FormatBox } from './cell-formatting';
import YarnLibrary from './YarnLibrary';
import YarnInput from './YarnInput';
import PaperEditorViewport from './PaperEditorViewport';
import { WorkspaceZoomProvider, WorkspaceZoomControls } from './workspace-zoom';
import WorkspaceZoomSurface from './WorkspaceZoomSurface';
import ResizableSwatch from './ResizableSwatch';
import ResetSheetDialog from './ResetSheetDialog';
import PaperDeleteDialog from './PaperDeleteDialog';
import WarpDetailsDialog from './WarpDetailsDialog';
import TitleDetailsDialog from './TitleDetailsDialog';
import WeftDetailsDialog from './WeftDetailsDialog';
import DesignClipboardActions from './DesignClipboardActions';
import type { CopiedDesign } from './design-clipboard';
import DesignFiles from './DesignFiles';
import { deletePaperDesignFiles, getDesignFileUser } from './design-files-client';
import FillGuide from './FillGuide';
import PaperDeck from './PaperDeck';
import WorkspaceTabBar from './WorkspaceTabBar';
import { normalizePaperChoices, readPaperChoices, savePaperChoices } from './paper-template-preferences';
import { matchingQualityNames, readPaperQualityNames, savePaperQualityNames } from './paper-quality-names';
import { legacySheetKey, needsDesignNumberEntry, usePaperWorkspace } from './paper-workspace';
import { clearWorkspaceTabStorage, readWorkspaceTabFileOwners, workspaceStorageKeys } from './workspace-tabs';
import { useWorkspaceBeams } from './workspace-beams';
import BeamTabBar from './BeamTabBar';
import BulkPaperExport from './BulkPaperExport';
import SinglePaperExport from './SinglePaperExport';
import HowToUse from './HowToUse';
import SalesNavigation, { type SalesTab } from './SalesNavigation';
import SalesCostingView, { type SalesCostRow } from './SalesCostingView';
import SalesSettingsNotice from './SalesSettingsNotice';
import { useSalesCosting } from './sales-costing-store';
import type { WorkspaceBeam } from './workspace-beams';
import './sales-layout.css';
import SalesCostCell, { salesPaperColumnWidths } from './SalesCostCell';
import SalesTotalCost from './SalesTotalCost';
import { useSalesPickCharges } from './sales-pick-charges';
import SalesPickChargeLine from './SalesPickChargeLine';
import SalesFabricCostRows from './SalesFabricCostRows';
import SalesPickDefaults from './SalesPickDefaults';
import { resolveFabricGst, resolvePickRate, useSalesFabricPricing } from './sales-fabric-pricing';
import { cleanupBeamFiles } from './beam-file-cleanup';
import { applySharedWarp, hasWarpEntries } from './shared-warp';
import { applySharedHeading } from './shared-heading';
import type { EdgeKind, SavedSheet, SheetDetails, YarnRow } from './sheet-types';
import { calculateAveragePick, calculateWeft, migrateWeftCard } from './weft-calculations';
import { calculateWpm, hydrateWpm, syncSelvedge } from './wpm-calculations';
import { calculateWarpCard, migrateLegacyWarpMarker, nextWarpMarker, warpRowMarker } from './warp-calculations';
import { spreadsheetTarget, shouldDeferYarnEnter, type NavigationKey } from './spreadsheet-navigation';
import { applyLibraryYarn, getYarnSuggestions, useYarnLibrary } from './yarn-library-store';

const newRow = (data: Partial<YarnRow> = {}): YarnRow => ({
  id: crypto.randomUUID(),
  marker: data.marker ?? '',
  rowLabel: data.rowLabel,
  yarn: data.yarn ?? '',
  denier: data.denier ?? '',
  rxp: data.rxp ?? '',
  wpm: data.wpm ?? '',
  wpmManual: data.wpmManual ?? false,
  card: data.card ?? '',
  cardManual: data.cardManual ?? false,
  highlight: data.highlight ?? false,
});
const today = new Date().toISOString().slice(0, 10);
const initial: SavedSheet = {
  blankTemplateVersion: 1,
  weftFormulaVersion: 1,
  details: {
    brand: '',
    date: today,
    designNo: '',
    width: '',
    warp: '1',
    onLoomPick: '',
    designHeight: '',
    totalMeters: '100',
    referenceWpm: '',
    referenceWeight: '',
    warpNote: "Lino end's",
    weftWastage: '10',
    weftTotalCard: null,
  },
  warpRows: [newRow({ marker: '1' })],
  weftRows: [newRow({ marker: '1', rowLabel: '1' })],
  edgeRows: { selvedge: newRow(), lino: newRow() },
  swatch: null,
  swatchScale: 100,
  swatchScaleY: 100,
  cellFormats: {},
};

function createBlankSheet(weftCount = 1): SavedSheet {
  return {
    ...initial,
    details: { ...initial.details, date: new Date().toISOString().slice(0, 10) },
    warpRows: [newRow({ marker: '1' })],
    weftRows: Array.from({ length: Math.max(1, Math.floor(weftCount)) }, (_, index) => newRow({ marker: String(index + 1), rowLabel: String(index + 1) })),
    edgeRows: { selvedge: newRow(), lino: newRow() },
    cellFormats: {},
  };
}

function readSaved(savedSheet?: SavedSheet, savedStorageKey = legacySheetKey): SavedSheet {
  const hydrateRows = (rows: YarnRow[], defaults: YarnRow[], width: string, kind: 'warpRows' | 'weftRows') =>
    rows.map((row, index) => {
      const sample = defaults[index];
      const wpm = hydrateWpm(row.rxp, row.denier, width, row.wpm, row.wpmManual);
      return {
        ...row,
        marker: kind === 'warpRows'
          ? warpRowMarker(row.marker, index)
          : row.marker?.trim() ? row.marker : String(index + 1),
        rowLabel: kind === 'weftRows' ? row.rowLabel ?? row.marker ?? String(index + 1) : row.rowLabel,
        ...wpm,
        cardManual: row.cardManual ?? (
          kind === 'warpRows' && index === 0 && row.card.trim() !== '' &&
          Number(row.card) !== Math.round(Number(width) * Number(row.rxp))
        ),
        highlight: row.highlight ?? sample?.highlight ?? false,
      };
    });
  try {
    const stored = savedSheet ?? JSON.parse(localStorage.getItem(savedStorageKey) ?? 'null') as SavedSheet | null;
    if (stored) {
      const parsed = stored;
      // One-time user-requested clearing of the previously filled example paper.
      // New entries carry this marker and are preserved on every later reload.
      if (parsed.blankTemplateVersion !== 1) return createBlankSheet();
      if (parsed.details && parsed.warpRows?.length && parsed.weftRows?.length) {
        const details = { ...initial.details, ...parsed.details, warp: migrateLegacyWarpMarker(parsed.details.warp ?? initial.details.warp) };
        details.designNo = details.designNo.toUpperCase();
        if (!details.totalMeters.trim()) details.totalMeters = '100';
        if (/^lino$/i.test(details.warpNote.trim())) details.warpNote = "Lino end's";
        const weftRows = hydrateRows(parsed.weftRows, initial.weftRows, details.width, 'weftRows');
        return {
          ...parsed,
          swatchScale: typeof parsed.swatchScale === 'number' && Number.isFinite(parsed.swatchScale)
            ? Math.max(10, parsed.swatchScale) : 100,
          swatchScaleY: typeof parsed.swatchScaleY === 'number' && Number.isFinite(parsed.swatchScaleY)
            ? Math.max(10, parsed.swatchScaleY) : (parsed.swatchScale ?? 100),
          cellFormats: parsed.cellFormats ?? {},
          weftFormulaVersion: 1,
          details,
          edgeRows: {
            selvedge: syncSelvedge({ ...initial.edgeRows.selvedge, ...parsed.edgeRows?.selvedge }),
            lino: syncSelvedge({ ...initial.edgeRows.lino, ...parsed.edgeRows?.lino }),
          },
          warpRows: hydrateRows(parsed.warpRows, initial.warpRows, details.width, 'warpRows'),
          weftRows: parsed.weftFormulaVersion === 1 ? weftRows
            : weftRows.map((row) => migrateWeftCard(row, details.designHeight)),
        };
      }
    }
  } catch {
    // Keep the blank-safe starter sheet when local storage is unavailable.
  }
  return {
    ...initial,
    warpRows: hydrateRows(initial.warpRows, initial.warpRows, initial.details.width, 'warpRows'),
    weftRows: hydrateRows(initial.weftRows, initial.weftRows, initial.details.width, 'weftRows'),
  };
}

function number(value: string) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function cardValue(row: YarnRow, dimension: string) {
  return row.card.trim()
    ? number(row.card)
    : Math.round(number(row.rxp) * number(dimension));
}

function warpCardDisplay(row: YarnRow, width: string, index: number) {
  if (index === 0 && !row.cardManual) return calculateWarpCard(width, row.rxp);
  return row.card || (number(row.rxp) ? String(cardValue(row, width)) : '');
}

function recalculateRowWpm(row: YarnRow, width: string): YarnRow {
  return { ...row, wpm: calculateWpm(row.rxp, row.denier, width), wpmManual: false };
}

function fmt(value: number, places = 3) {
  return value.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: places });
}

function fmtFixed(value: number, places = 3) {
  return value.toLocaleString('en-US', { useGrouping: false, minimumFractionDigits: places, maximumFractionDigits: places });
}

function navigatePaperCell(event: KeyboardEvent<HTMLInputElement>) {
  const { key, currentTarget: input } = event;
  if (!['Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(key)) return;
  // Let the browser use vertical arrows to open and move through yarn suggestions.
  if (input.list && (key === 'ArrowUp' || key === 'ArrowDown')) return;
  // Let Enter accept a matching native yarn suggestion first. Enter from the
  // accepted full name then moves to the next production-sheet cell.
  if (!event.shiftKey && input.list && key === 'Enter' && shouldDeferYarnEnter(
    input.value, Array.from(input.list.options, (option) => option.value), input.dataset.acceptedYarn,
  )) return;

  const cell = input.closest('td');
  const row = cell?.parentElement;
  const paper = input.closest('.paper');
  if (!cell || !row || !paper) return;
  const rows = Array.from(paper.querySelectorAll<HTMLTableRowElement>('.sheet-table tbody tr'));
  const rowIndex = rows.indexOf(row as HTMLTableRowElement);
  if (rowIndex < 0) return;

  const positionedCells = rows.map((tableRow) => {
    let column = 0;
    return Array.from(tableRow.cells).map((tableCell) => {
      const positioned = { cell: tableCell, column };
      column += tableCell.colSpan;
      return positioned;
    });
  });
  const rowCells = positionedCells.map((cells) => cells
    .filter(({ cell: tableCell }) => tableCell.querySelector('input.paper-input:not([readonly])'))
    .map(({ column }) => column));
  const atTextBoundary = key === 'ArrowLeft'
    ? input.selectionStart === 0 && input.selectionEnd === 0
    : key === 'ArrowRight'
      ? input.selectionStart === input.value.length && input.selectionEnd === input.value.length
      : false;
  const target = spreadsheetTarget(
    rowCells,
    rowIndex,
    positionedCells[rowIndex].find((entry) => entry.cell === cell)!.column,
    key as NavigationKey,
    atTextBoundary,
  );
  if (!target) return;
  const nextInput = positionedCells[target.rowIndex]?.find(({ column }) => column === target.cellIndex)?.cell.querySelector<HTMLInputElement>('input.paper-input:not([readonly])');
  if (!nextInput) return;
  event.preventDefault();
  nextInput.focus();
  nextInput.select();
}

function EntryReminder() {
  return <svg className="entry-reminder no-print" aria-hidden="true" focusable="false" data-testid="entry-reminder">
    <rect x="1" y="1" pathLength="100" rx="2" />
  </svg>;
}

function PaperInput({
  label,
  value,
  type = 'text',
  onChange,
  onBlur,
  className = '',
  list,
  readOnly = false,
  requiredEntry = false,
  title,
  placeholder,
}: {
  label: string;
  value: string;
  type?: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  className?: string;
  list?: string;
  readOnly?: boolean;
  requiredEntry?: boolean;
  title?: string;
  placeholder?: string;
}) {
  return (
    <span className="paper-field">
      {requiredEntry && !value.trim() && <EntryReminder />}
      <span className="paper-field-value" aria-hidden="true" title={list ? value : undefined}>{value || '\u00a0'}</span>
      <input
        className={`paper-input ${className}`}
        aria-label={label}
        aria-required={requiredEntry || undefined}
        data-testid={`input-${label.toLowerCase().replace(/\W+/g, '-')}`}
        type={type}
        list={list}
        title={title ?? (list ? value : undefined)}
        placeholder={placeholder}
        autoComplete={list ? 'off' : undefined}
        value={value}
        readOnly={readOnly}
        tabIndex={readOnly ? -1 : undefined}
        onChange={(event) => {
          if (readOnly) return;
          const input = event.currentTarget;
          if (input.list) {
            const selected = Array.from(input.list.options).find((option) => option.value === input.value);
            input.dataset.acceptedYarn = selected?.dataset.yarnName ?? '';
          }
          onChange?.(input.value);
        }}
        onBlur={onBlur}
        onKeyDown={navigatePaperCell}
      />
    </span>
  );
}

function AppWorkspace({ tabId, beamName, pageName, onPendingUploadsChange, activeSection: requestedSection, onSectionChange, salesTab, beams, salesDesignId, onOpenSalesDesign, copiedDesign, onCopyDesign }: {
  copiedDesign: CopiedDesign | null;
  onCopyDesign: (design: CopiedDesign) => void;
  tabId: string;
  beamName: string;
  pageName: string;
  onPendingUploadsChange: (tabId: string, paperIds: string[]) => void;
  activeSection: WorkspaceSection;
  onSectionChange: (section: WorkspaceSection) => void;
  salesTab: SalesTab;
  beams: WorkspaceBeam[];
  salesDesignId: string | null;
  onOpenSalesDesign: (row: SalesCostRow) => void;
}) {
  const activeSection = canAccessUserAdmin() ? requestedSection : assignedWorkspaceSection();
  const isMatching = activeSection === 'matching';
  const { yarns, storageError, addYarn, updateYarn, deleteYarn, resetLibrary } = useYarnLibrary();
  const yarnSuggestions = useMemo(() => getYarnSuggestions(yarns), [yarns]);
  const [sidebarVisible, setSidebarVisible] = useState(true);
  const [howToUseOpen, setHowToUseOpen] = useState(false);
  const navigateSection = (section: WorkspaceSection) => {
    if (activeSection === section) return true;
    onSectionChange(section);
    return true;
  };
  const showDesigner = activeSection === 'designer' || activeSection === 'matching' || (activeSection === 'sales' && salesTab === 'designer');
  const showSalesCost = activeSection === 'sales' && salesTab === 'designer';
  const tabKeys = workspaceStorageKeys(tabId);
  const pickCharges = useSalesPickCharges(tabKeys.salesPickCharges);
  const fabricPricing = useSalesFabricPricing(tabKeys.salesFabricPricing);
  const readTabSaved = useCallback((savedSheet?: SavedSheet) => readSaved(savedSheet, tabKeys.legacySheet), [tabKeys.legacySheet]);
  const { sheet, setSheet, documents, sharedWarp, sharedHeading, activeId, editing, startDesign, openDesign, copyDesign, selectWeft, deleteDesign, backToPapers, applyWarp, resetWarp, applyTitle, resetTitle, applyWeft, resetWeft, recordFileOwner, storageError: workspaceStorageError } = usePaperWorkspace(readTabSaved, createBlankSheet, tabKeys.archive, tabKeys.legacySheet, isMatching ? nextMatchingPaperNumber : undefined);
  useEffect(() => {
    const moduleId = isMatching ? 'matching' : 'papers';
    // Designer paper edits are persisted on every change, not unsaved dialogs.
    // Blocking the entire module here prevented live updates in an open paper.
    setSyncDraftOpen(moduleId, isMatching && editing);
    return () => setSyncDraftOpen(moduleId, false);
  }, [editing, isMatching]);
  const salesCosting = useSalesCosting(beams, tabId, documents, {
    yarns, yarnError: storageError,
    currentPage: {
      overrides: pickCharges.values, gst: fabricPricing.gst, weftDefaults: fabricPricing.weftDefaults,
      gstWeftDefaults: fabricPricing.gstWeftDefaults,
      error: pickCharges.blocked || fabricPricing.pageBlocked ? 'Could not read the Pick Rate / GST settings for this page.' : '',
    },
    globalDefault: fabricPricing.globalDefault,
    globalGstDefault: fabricPricing.globalGstDefault,
    globalGstError: fabricPricing.globalGstBlocked ? 'Could not read the default GST for all papers.' : '',
    globalError: fabricPricing.globalBlocked ? 'Could not read the default Pick Rate for all papers.' : '',
    error: [storageError, pickCharges.error, fabricPricing.error].filter(Boolean).join(' ') || null,
  });
  const effectivePickCharges = useMemo(() => Object.fromEntries(documents.map(document => [
    document.id, resolvePickRate(document.id, document.sheet.weftRows.length, pickCharges.values, fabricPricing.weftDefaults, fabricPricing.globalDefault),
  ])), [documents, pickCharges.values, fabricPricing.weftDefaults, fabricPricing.globalDefault]);
  const currentPickRate = activeId ? resolvePickRate(activeId, sheet.weftRows.length, pickCharges.values, fabricPricing.weftDefaults, fabricPricing.globalDefault) : '';
  const effectiveGst = (id: string | null, count: number) => {
    const entered = id ? fabricPricing.gst[id] : undefined;
    const scoped = fabricPricing.gstWeftDefaults[String(count)];
    if (fabricPricing.pageBlocked || (entered === undefined && scoped === undefined && fabricPricing.globalGstBlocked)) return '';
    return resolveFabricGst(entered, scoped, fabricPricing.globalGstDefault);
  };
  const effectiveGstPercents = Object.fromEntries(documents.map(document => [
    document.id, effectiveGst(document.id, document.sheet.weftRows.length),
  ]));
  const currentFabricGst = effectiveGst(activeId, sheet.weftRows.length);
  useEffect(() => {
    if (activeSection === 'sales' && salesTab === 'designer' && salesDesignId) openDesign(salesDesignId);
  }, [salesDesignId, activeSection, salesTab, openDesign]);
  const [uploadingPaperIds, setUploadingPaperIds] = useState<string[]>([]);
  const reportPendingUploads = useCallback((paperIds: string[]) => {
    setUploadingPaperIds(paperIds);
    onPendingUploadsChange(tabId, paperIds);
  }, [onPendingUploadsChange, tabId]);
  useEffect(() => () => onPendingUploadsChange(tabId, []), [onPendingUploadsChange, tabId]);
  const [paperFileDeleteBusy, setPaperFileDeleteBusy] = useState(false);
  const [paperFileDeleteError, setPaperFileDeleteError] = useState<string | null>(null);
  const templateSheets = useMemo(() => sharedWarp || sharedHeading ? Object.fromEntries(
    Array.from({ length: 12 }, (_, index) => {
      let template = createBlankSheet(index + 1);
      if (sharedWarp) template = applySharedWarp(template, sharedWarp);
      if (sharedHeading) template = applySharedHeading(template, sharedHeading);
      return [index + 1, template];
    }),
  ) : undefined, [sharedWarp, sharedHeading]);
  const [paperChoices, setPaperChoices] = useState(() => readPaperChoices(undefined, tabKeys.paperChoices));
  const [paperQuality, setPaperQuality] = useState(() => {
    const saved = readPaperQualityNames(undefined, tabKeys.qualityNames);
    return isMatching ? { ...saved, names: matchingQualityNames(saved.names) } : saved;
  });
  useEffect(() => {
    const hydrate = (event: Event) => {
      if ((event as CustomEvent).detail !== (isMatching ? 'matching' : 'papers')) return;
      setPaperChoices(readPaperChoices(undefined, tabKeys.paperChoices));
      const saved = readPaperQualityNames(undefined, tabKeys.qualityNames);
      setPaperQuality(isMatching ? { ...saved, names: matchingQualityNames(saved.names) } : saved);
    };
    window.addEventListener(hydrationEvent, hydrate);
    return () => window.removeEventListener(hydrationEvent, hydrate);
  }, [isMatching, tabKeys.paperChoices, tabKeys.qualityNames]);
  const [resetOpen, setResetOpen] = useState(false);
  const [pasteDesignOpen, setPasteDesignOpen] = useState(false);
  const [warpAction, setWarpAction] = useState<'apply' | 'reset' | null>(null);
  const warpActionTrigger = useRef<HTMLButtonElement | null>(null);
  const [titleAction, setTitleAction] = useState<'apply' | 'reset' | null>(null);
  const titleActionTrigger = useRef<HTMLButtonElement | null>(null);
  const [weftAction, setWeftAction] = useState<'apply' | 'reset' | null>(null);
  const weftActionTrigger = useRef<HTMLButtonElement | null>(null);
  const [deleteDesignId, setDeleteDesignId] = useState<string | null>(null);
  const deleteTrigger = useRef<HTMLButtonElement | null>(null);
  const resetTrigger = useRef<HTMLButtonElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  const designSummaries = useMemo(() => documents.map(document => ({
    id: document.id,
    title: document.sheet.details.designNo.trim() || 'Untitled design',
    isCopy: document.copyMarker === true,
    weftCount: document.sheet.weftRows.length,
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
    sheet: document.sheet,
  })), [documents]);
  const designToDelete = designSummaries.find(document => document.id === deleteDesignId) ?? null;

  const warpTotals = useMemo(
    () => ({
      rxp: sheet.warpRows.reduce((sum, row) => sum + number(row.rxp), 0) + Object.values(sheet.edgeRows).reduce((sum, row) => sum + number(row.rxp), 0),
      wpm: sheet.warpRows.reduce((sum, row) => sum + number(row.wpm), 0) + Object.values(sheet.edgeRows).reduce((sum, row) => sum + number(row.wpm), 0),
      card: sheet.warpRows.reduce((sum, row, index) => sum + number(warpCardDisplay(row, sheet.details.width, index)), 0) + Object.values(sheet.edgeRows).reduce((sum, row) => sum + number(row.card), 0),
    }),
    [sheet.warpRows, sheet.edgeRows, sheet.details.width],
  );
  const weftCalculations = useMemo(
    () => sheet.weftRows.map((row) => calculateWeft(row, sheet.details)),
    [sheet.weftRows, sheet.details.designHeight, sheet.details.width, sheet.details.weftWastage],
  );
  const weftErrors = weftCalculations.flatMap((result, index) =>
    result.error ? [`Weft ${sheet.weftRows[index].rowLabel ?? index + 1}: ${result.error}`] : []);
  const weftTotals = useMemo(
    () => ({
      rxp: weftCalculations.reduce((sum, result) => sum + (result.averagePick ?? 0), 0),
      wpm: weftCalculations.reduce((sum, result) => sum + (result.wpm ?? 0), 0),
      card: sheet.weftRows.reduce((sum, row) => sum + number(row.card), 0),
    }),
    [sheet.weftRows, weftCalculations],
  );
  const totalWpm = warpTotals.wpm + weftTotals.wpm;
  const displayedWpm = sheet.details.referenceWpm.trim() || (weftErrors.length ? '' : fmtFixed(totalWpm));
  const weight = (sheet.details.referenceWpm.trim() ? number(sheet.details.referenceWpm) : totalWpm) * number(sheet.details.totalMeters) * 0.94;
  const displayedTotalCard = sheet.details.weftTotalCard ?? fmt(weftTotals.card);
  const totalAveragePick = calculateAveragePick(displayedTotalCard, sheet.details.designHeight);
  const totalCardMismatch = sheet.details.weftTotalCard !== null && totalAveragePick.error === null
    && Number(displayedTotalCard) !== weftTotals.card;

  const updateDetail = (key: keyof SheetDetails, value: string) =>
    setSheet((current) => {
      const next = { ...current, details: { ...current.details, [key]: key === 'designNo' ? value.toUpperCase() : value } };
      if (key === 'onLoomPick') next.details.onLoomPickManual = Boolean(value.trim());
      if (key === 'totalMeters' || key === 'referenceWpm' || key === 'width' || key === 'designHeight' || key === 'weftWastage') {
        next.details.referenceWeight = '';
      }
      if (key === 'weftWastage' || key === 'designHeight') next.details.referenceWpm = '';
      if (key === 'width') {
        next.details.referenceWpm = '';
        next.edgeRows = {
          selvedge: syncSelvedge(current.edgeRows.selvedge),
          lino: syncSelvedge(current.edgeRows.lino),
        };
        next.warpRows = current.warpRows.map((row, index) =>
          recalculateRowWpm(
            index === 0
              ? { ...row, card: '', cardManual: false }
              : number(row.card) === Math.round(number(row.rxp) * number(current.details.width))
                ? { ...row, card: '' } : row,
            value,
          ),
        );
      }
      return next;
    });
  const updateRow = (kind: 'warpRows' | 'weftRows', id: string, key: keyof YarnRow, value: string) =>
    setSheet((current) => {
      let formulaInputsChanged = key === 'denier' || key === 'rxp' ||
        (kind === 'weftRows' && (key === 'card' || key === 'yarn'));
      const rows = current[kind].map((row) => {
        if (row.id !== id) return row;
        const dimension = kind === 'warpRows' ? current.details.width : current.details.designHeight;
        if (key === 'yarn') {
          const selectedRow = applyLibraryYarn(row, value, yarns);
          if (selectedRow.denier !== row.denier) {
            formulaInputsChanged = true;
            return kind === 'warpRows' ? recalculateRowWpm(selectedRow, current.details.width) : selectedRow;
          }
          return selectedRow;
        }
        if (kind === 'warpRows' && current.warpRows[0]?.id === id && key === 'card') {
          return { ...row, card: value, cardManual: Boolean(value.trim()) };
        }
        if (kind === 'weftRows' && key === 'card') {
          return { ...row, card: value };
        }
        if (key === 'wpm') {
          return value.trim()
            ? { ...row, wpm: value, wpmManual: true }
            : recalculateRowWpm(row, current.details.width);
        }
        const firstWarpAveragePickChanged = kind === 'warpRows' && current.warpRows[0]?.id === id && key === 'rxp';
        const automaticCard = key === 'rxp' &&
          (firstWarpAveragePickChanged || number(row.card) === Math.round(number(row.rxp) * number(dimension)));
        const updated = {
          ...row,
          [key]: value,
          ...(automaticCard ? { card: '', ...(firstWarpAveragePickChanged ? { cardManual: false } : {}) } : {}),
        };
        return key === 'denier' || key === 'rxp'
          ? recalculateRowWpm(updated, current.details.width)
          : updated;
      });
      return {
        ...current,
        details: key === 'wpm' || formulaInputsChanged
          ? { ...current.details, referenceWpm: '', referenceWeight: '' }
          : current.details,
        [kind]: rows,
      };
    });
  const updateEdgeRow = (kind: EdgeKind, key: 'yarn' | 'denier' | 'rxp' | 'wpm' | 'card', value: string) =>
    setSheet((current) => {
      const updated = key === 'yarn'
        ? applyLibraryYarn(current.edgeRows[kind], value, yarns)
        : { ...current.edgeRows[kind], [key]: value };
      if (key === 'wpm') updated.wpmManual = Boolean(value.trim());
      return {
        ...current,
        details: { ...current.details, referenceWpm: '', referenceWeight: '' },
        edgeRows: {
          ...current.edgeRows,
          [kind]: syncSelvedge(updated, key !== 'wpm' || !value.trim()),
        },
      };
    });

  const addRow = (kind: 'warpRows' | 'weftRows') =>
    setSheet((current) => kind === 'weftRows' && current.weftRows.length >= 12 ? current : ({
      ...current,
      details: { ...current.details, referenceWpm: '', referenceWeight: '' },
      [kind]: [...current[kind], newRow({
        rowLabel: kind === 'weftRows' ? String(current.weftRows.length + 1) : undefined,
        marker: kind === 'warpRows'
          ? nextWarpMarker(current.warpRows.map((row, index) => index === 0 ? current.details.warp : row.marker))
          : String(current.weftRows.length + 1),
      })],
    }));
  const removeRow = (kind: 'warpRows' | 'weftRows', id: string) =>
    setSheet((current) => ({
      ...current,
      details: current[kind].length > 1 ? { ...current.details, referenceWpm: '', referenceWeight: '' } : current.details,
      [kind]: current[kind].length > 1 ? current[kind].filter((row) => row.id !== id) : current[kind],
    }));

  const handleUpload = (file?: File) => {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/bmp', 'image/x-ms-bmp'].includes(file.type) && !/\.(jpe?g|png|bmp)$/i.test(file.name)) {
      window.alert('Choose a JPG, PNG, or BMP image.');
      if (uploadRef.current) uploadRef.current.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setSheet((current) => ({ ...current, swatch: String(reader.result), swatchScale: 100, swatchScaleY: 100 }));
      if (uploadRef.current) uploadRef.current.value = '';
    };
    reader.readAsDataURL(file);
  };

  const resetSheet = () => {
    setSheet(createBlankSheet(sheet.weftRows.length));
    if (uploadRef.current) uploadRef.current.value = '';
    setResetOpen(false);
  };

  const weftWastageControl = (
    <span className="weft-wastage-control no-print">Weft wastage <PaperInput label="Weft wastage percentage" value={sheet.details.weftWastage} onChange={(value) => updateDetail('weftWastage', value)} />%</span>
  );

  const deckProps = {
    matching: isMatching,
    gstPercents: showSalesCost ? effectiveGstPercents : undefined,
    rpms: showSalesCost ? fabricPricing.rpm : undefined,
    pickCharges: showSalesCost ? effectivePickCharges : undefined,
    costYarns: showSalesCost ? yarns : undefined,
    uploadingPaperIds,
    templateSheets,
    paperChoices,
    qualityNames: paperQuality.names,
    onQualityNameChange: (count: number, value: string) => {
      const names = { ...paperQuality.names, [count]: value };
      setPaperQuality({ names, error: savePaperQualityNames(names, undefined, tabKeys.qualityNames) });
    },
    selectedWeft: editing ? sheet.weftRows.length : null,
    designs: designSummaries,
    activeDesignId: activeId,
    storageError: [workspaceStorageError, paperQuality.error].filter(Boolean).join(' ') || null,
    onChoicesChange: (choices: number[]) => {
      const error = savePaperChoices(choices, undefined, tabKeys.paperChoices);
      if (!error) setPaperChoices(normalizePaperChoices(choices));
      return error;
    },
    onSelectWeft: (count: number) => selectWeft(count, paperQuality.names[count]),
    onOpenDesign: (id: string) => {
      const target = designSummaries.find(document => document.id === id);
      openDesign(id, target ? paperQuality.names[target.weftCount] : undefined);
    },
    onCopyDesign: (id: string) => copyDesign(id),
    onNewPaper: () => startDesign(sheet.weftRows.length, paperQuality.names[sheet.weftRows.length]),
    onDeleteDesign: (id: string) => {
      setPaperFileDeleteError(null);
      deleteTrigger.current = document.activeElement instanceof HTMLButtonElement ? document.activeElement : null;
      setDeleteDesignId(id);
    },
  };

  const singlePaperExport = <SinglePaperExport matching={isMatching} sheet={sheet} costYarns={showSalesCost ? yarns : undefined} pickCharge={showSalesCost ? currentPickRate : undefined} gstPercent={showSalesCost ? currentFabricGst : undefined} rpm={activeId ? fabricPricing.rpm[activeId] : undefined} />;
  return (
    <WorkspaceZoomProvider>
    <CellFormattingProvider formats={sheet.cellFormats} onFormatsChange={(update) =>
      setSheet((current) => ({ ...current, cellFormats: update(current.cellFormats) }))
    }>
    <div className={`app-shell${sidebarVisible ? '' : ' sidebar-hidden'}`}>
      <button
        type="button"
        className="sidebar-toggle no-print"
        aria-label={sidebarVisible ? 'Hide sidebar' : 'Show sidebar'}
        title={sidebarVisible ? 'Hide sidebar' : 'Show sidebar'}
        aria-expanded={sidebarVisible}
        aria-controls="main-sidebar"
        onClick={() => setSidebarVisible((visible) => !visible)}
        data-testid="toggle-sidebar"
      >
        {sidebarVisible ? <PanelLeftClose size={19} /> : <PanelLeftOpen size={19} />}
      </button>
      <aside id="main-sidebar" className="app-sidebar no-print" hidden={!sidebarVisible}>
        <WorkspaceNavigation activeSection={activeSection}
          onDesigner={() => { if (navigateSection('designer')) backToPapers(); }}
          onYarn={() => { if (canAccessUserAdmin()) navigateSection('yarn'); }}
          onMatching={() => { if (canAccessWorkspaceSection('matching')) navigateSection('matching'); }}
          onLoomShed={() => { if (canAccessWorkspaceSection('loom-shed')) navigateSection('loom-shed'); }}
          onAdmin={() => { if (canAccessUserAdmin()) navigateSection('sales'); }} />
        <div className="sidebar-fill-guide">
          <HowToUse open={howToUseOpen} onOpenChange={setHowToUseOpen} />
          <FillGuide key={showDesigner && editing ? activeId ?? 'draft' : 'overview'} available={showDesigner && editing && !isMatching} warpIds={sheet.warpRows.map((row) => row.id)} weftIds={sheet.weftRows.map((row) => row.id)} paused={howToUseOpen || resetOpen || pasteDesignOpen || warpAction !== null || titleAction !== null || weftAction !== null || designToDelete !== null} />
        </div>
      </aside>
      {showDesigner && !editing && (
        <WorkspaceZoomSurface className="deck-main no-print"><PaperDeck {...deckProps} editing={false}
          overviewExportActions={<BulkPaperExport matching={isMatching} designs={designSummaries} beamName={beamName} pageName={pageName} costYarns={showSalesCost ? yarns : undefined} pickCharges={showSalesCost ? effectivePickCharges : undefined} gstPercents={showSalesCost ? effectiveGstPercents : undefined} rpms={fabricPricing.rpm} compact />} /></WorkspaceZoomSurface>
      )}
      <PaperEditorViewport hidden={!showDesigner || !editing}>
        <div className="utility-strip no-print">
          <div className="editor-navigation-actions">
            <button className="pd-btn" type="button" onClick={backToPapers} data-testid="button-back-to-papers">Back to papers</button>
            <DesignClipboardActions key={activeId ?? 'draft'} sheet={sheet} copied={copiedDesign}
              onCopy={onCopyDesign} onPaste={setSheet} onDialogChange={setPasteDesignOpen} />
          </div>
          <div className="top-actions">
          <button className="btn" type="button" disabled={!hasWarpEntries(sheet)}
            onClick={event => { warpActionTrigger.current = event.currentTarget; setWarpAction('apply'); }}
            data-testid="button-apply-warp">Apply Warp Details</button>
          <button className="btn" type="button"
            onClick={event => { warpActionTrigger.current = event.currentTarget; setWarpAction('reset'); }}
            data-testid="button-reset-warp">Reset Warp Details</button>
          <button className="btn" type="button"
            onClick={event => { titleActionTrigger.current = event.currentTarget; setTitleAction('reset'); }}
            data-testid="button-reset-title">Reset Title</button>
          <button className="btn" type="button" disabled={!sheet.details.brand.trim()}
            onClick={event => { titleActionTrigger.current = event.currentTarget; setTitleAction('apply'); }}
            data-testid="button-apply-title">Apply Title</button>
          <span className="weft-action-pair">
            <button className="btn" type="button"
              onClick={event => { weftActionTrigger.current = event.currentTarget; setWeftAction('reset'); }}
              data-testid="button-reset-weft">Reset Weft Details</button>
            <button className="btn" type="button"
              onClick={event => { weftActionTrigger.current = event.currentTarget; setWeftAction('apply'); }}
              data-testid="button-apply-weft">Apply Weft Details</button>
          </span>
          </div>
          {showDesigner && editing && <div className="history-export-actions">
            <BulkPaperExport matching={isMatching} designs={designSummaries} beamName={beamName} pageName={pageName} weftCount={sheet.weftRows.length} costYarns={showSalesCost ? yarns : undefined} pickCharges={showSalesCost ? effectivePickCharges : undefined} gstPercents={showSalesCost ? effectiveGstPercents : undefined} rpms={fabricPricing.rpm} compact />
          </div>}
        </div>

        <section className="paper-stage has-design-history" aria-label="Production paper editor">
          <div className="paper-scroll-pane" role="region" aria-label="Main production paper" title="Scroll here to move the working paper" tabIndex={0} data-testid="paper-scroll-pane">
          <article className={`paper${isMatching ? ' matching-paper' : ''}${showSalesCost ? ' sales-cost-paper' : ''}`} data-testid="production-sheet">
            <PaperInput
              label="Brand"
              value={sheet.details.brand}
              onChange={(value) => updateDetail('brand', value)}
              className="paper-brand"
              placeholder="Enter Title"
              title="Click to enter or edit the title"
            />
            <div className="paper-date">
              <PaperInput
                label="Date"
                type="date"
                value={sheet.details.date}
                onChange={(value) => updateDetail('date', value)}
                className="paper-date-input"
              />
            </div>
            <div className="paper-design">
              <span className="design-label">{isMatching ? 'MATCHING NO-' : 'DESIGN NO-'}</span>
              <span className="design-title-field">
                {needsDesignNumberEntry(sheet, documents.find(document => document.id === activeId)) && <EntryReminder />}
                <span className="design-title-copy" aria-hidden="true">{sheet.details.designNo || '\u00a0'}{'\u200b'}</span>
                <textarea
                  aria-label={isMatching ? 'Matching number' : 'Design number'}
                  aria-required="true"
                  data-testid="input-design-number"
                  rows={1}
                  value={sheet.details.designNo}
                  onChange={(event) => updateDetail('designNo', event.currentTarget.value)}
                  className="paper-input design-input"
                />
              </span>
            </div>

            {isMatching ? <>
              <MatchingPaperTables sheet={sheet} warp={sheet.warpRows} weft={sheet.weftRows}
                onAdd={kind => addRow(kind === 'warp' ? 'warpRows' : 'weftRows')}
                onRemove={(kind, id) => removeRow(kind === 'warp' ? 'warpRows' : 'weftRows', id)}
                renderField={(kind, row, index, field) => {
                  const group = kind === 'warp' ? 'warpRows' : 'weftRows';
                  const name = kind === 'warp' ? 'Warp' : 'Weft';
                  if (field === 'yarn') return <YarnInput label={`${name} ${index + 1} yarn`} value={row.yarn}
                    onChange={value => updateRow(group, row.id, 'yarn', value)} suggestions={yarnSuggestions} onKeyDown={navigatePaperCell} />;
                  if (field === 'denier') return <PaperInput label={`${name} ${index + 1} denier`} value={row.denier}
                    onChange={value => updateRow(group, row.id, 'denier', value)} />;
                  return <PaperInput label={`${name} ${index + 1} row label`}
                    value={kind === 'weft' ? row.rowLabel ?? String(index + 1) : index === 0 ? sheet.details.warp : row.marker ?? String(index + 1)}
                    onChange={value => kind === 'warp' && index === 0 ? updateDetail('warp', value)
                      : updateRow(group, row.id, kind === 'weft' ? 'rowLabel' : 'marker', value)} />;
                }} />
            </> : <>
            <FormattedTable tableId="warp" className="sheet-table" aria-label="Warp production values">
              <colgroup>{(showSalesCost ? salesPaperColumnWidths : [21.5, 8, 7.5, 9, 26.01, 7.49, 10.48, 10.02]).map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup>
              <thead><tr><th colSpan={3}></th><th>Denier</th><th className="yarn-heading">YARN</th><th>R × P</th><th>W. P/M</th><th className="card-cell">CARD</th>{showSalesCost && <th className="sales-cost-heading" title="Yarn Total Rate (₹/kg) × W. P/M (kg/m)">COST</th>}</tr></thead>
              <tbody>
                <tr className="table-spacer" aria-hidden="true"><td colSpan={showSalesCost ? 9 : 8}></td></tr>
                {sheet.warpRows.map((row, index) => (
                  <tr key={row.id} data-testid={`row-warp-${row.id}`}>
                    {index === 0 ? <>
                      <td className="label-cell row-add-anchor"><button className="paper-row-add no-print" type="button" aria-label="Add Warp row" title="Add Warp row" onClick={() => addRow('warpRows')} data-testid="button-add-warp"><Plus size={13} /></button><div className="cell-pair"><span>WIDTH (in)</span><PaperInput label="Width" title="Fabric width in inches" value={sheet.details.width} onChange={(value) => updateDetail('width', value)} /></div></td>
                      <td className="subhead">WARP</td>
                      <td><PaperInput label="Warp" value={sheet.details.warp} onChange={(value) => updateDetail('warp', value)} /></td>
                    </> : <>
                      <td></td><td></td><td><PaperInput label={`Warp ${index + 1} number or label`} value={row.marker ?? warpRowMarker(undefined, index)} onChange={(value) => updateRow('warpRows', row.id, 'marker', value)} /></td>
                    </>}
                    <td><PaperInput label={`Warp ${index + 1} denier`} value={row.denier} onChange={(value) => updateRow('warpRows', row.id, 'denier', value)} /></td>
                    <td className="row-yarn"><YarnInput label={`Warp ${index + 1} yarn`} value={row.yarn} onChange={(value) => updateRow('warpRows', row.id, 'yarn', value)} suggestions={yarnSuggestions} onKeyDown={navigatePaperCell} /></td>
                    <td><PaperInput label={`Warp ${index + 1} R x P`} value={row.rxp} onChange={(value) => updateRow('warpRows', row.id, 'rxp', value)} /></td>
                    <td><PaperInput label={`Warp ${index + 1} W.P/M`} value={row.wpm} readOnly /></td>
                    <td className="card-cell card-editor-cell">
                      <PaperInput label={`Warp ${index + 1} card`} value={warpCardDisplay(row, sheet.details.width, index)} readOnly={index === 0} onChange={index === 0 ? undefined : (value) => updateRow('warpRows', row.id, 'card', value)} />
                      <button className="paper-row-remove no-print" type="button" aria-label={`Remove warp row ${index + 1}`} onClick={() => removeRow('warpRows', row.id)} data-testid={`button-remove-warp-${row.id}`}><Trash2 size={12} /></button>
                    </td>
                    {showSalesCost && <SalesCostCell row={row} wpm={row.wpm} yarns={yarns} label={`Warp ${index + 1} cost`} />}
                  </tr>
                ))}
                {(['selvedge', 'lino'] as const).map((kind) => (
                  <tr key={kind === 'selvedge' ? 'warp-selvedge-label' : 'warp-selvedge-value'} data-testid={kind === 'selvedge' ? 'warp-selvedge-label' : 'warp-selvedge-value'}>
                    <td></td>
                    <td className="warp-note edge-label" colSpan={2}>
                      {kind === 'selvedge' ? "Selvedge end's" : <PaperInput label="Lino label" value={sheet.details.warpNote} onChange={(value) => updateDetail('warpNote', value)} />}
                    </td>
                    <td><PaperInput label={`${kind} denier`} value={sheet.edgeRows[kind].denier} onChange={(value) => updateEdgeRow(kind, 'denier', value)} /></td>
                    <td className="row-yarn"><YarnInput label={`${kind} yarn`} value={sheet.edgeRows[kind].yarn} onChange={(value) => updateEdgeRow(kind, 'yarn', value)} suggestions={yarnSuggestions} onKeyDown={navigatePaperCell} /></td>
                    <td><PaperInput label={`${kind} R x P`} value="" readOnly /></td>
                    <td><PaperInput label={`${kind} W.P/M`} value={sheet.edgeRows[kind].wpm} readOnly /></td>
                    <td className="card-cell"><PaperInput label={`${kind} card`} value={sheet.edgeRows[kind].card} onChange={(value) => updateEdgeRow(kind, 'card', value)} /></td>
                    {showSalesCost && <SalesCostCell row={sheet.edgeRows[kind]} wpm={sheet.edgeRows[kind].wpm} yarns={yarns} label={`${kind} cost`} />}
                  </tr>
                ))}
              </tbody>
            </FormattedTable>
            <div className="loom-summary">
              <FormatBox formatKey="loom-pick" className="on-loom-pick">ON LOOM PICK&nbsp; <PaperInput label="On loom pick" value={sheet.details.onLoomPick} onChange={(value) => updateDetail('onLoomPick', value)} title="Automatic from Weft 1 R × P. Edit to override; clear to use automatic." className="summary-input" /></FormatBox>
              {sheet.weftRows.length === 1 && weftWastageControl}
              <span className="loom-rule" />
            </div>

            <div className="table-gap" />
            <FormattedTable tableId="weft" className="sheet-table" aria-label="Weft production values">
              <colgroup>{(showSalesCost ? salesPaperColumnWidths : [21.5, 8, 7.5, 9, 26.01, 7.49, 10.48, 10.02]).map((width, index) => <col key={index} style={{ width: `${width}%` }} />)}</colgroup>
              <tbody>
                {sheet.weftRows.map((row, index) => (
                  <tr key={row.id} className={index === 0 ? 'band' : ''} data-testid={`row-weft-${row.id}`}>
                    {index === 0 ? (
                      <>
                        <td className="height-cell row-add-anchor"><button className="paper-row-add no-print" type="button" aria-label="Add Weft row" title={sheet.weftRows.length >= 12 ? 'Maximum 12 Weft rows' : 'Add Weft row'} disabled={sheet.weftRows.length >= 12} onClick={() => addRow('weftRows')} data-testid="button-add-weft"><Plus size={13} /></button><div className="cell-pair"><span className="dimension-label">DESIGN HEIGHT (in)</span><PaperInput label="Design height" requiredEntry title="Enter Design Height in inches" value={sheet.details.designHeight} onChange={(value) => updateDetail('designHeight', value)} /></div></td>
                        <td className="subhead">WEFT</td>
                        <td><PaperInput label={`Weft ${index + 1} row label`} value={row.rowLabel ?? String(index + 1)} onChange={(value) => updateRow('weftRows', row.id, 'rowLabel', value)} /></td>
                      </>
                    ) : <><td className="weft-wastage-cell">{index === sheet.weftRows.length - 1 && weftWastageControl}</td><td></td><td><PaperInput label={`Weft ${index + 1} row label`} value={row.rowLabel ?? String(index + 1)} onChange={(value) => updateRow('weftRows', row.id, 'rowLabel', value)} /></td></>}
                    <td><PaperInput label={`Weft ${index + 1} denier`} value={row.denier} onChange={(value) => updateRow('weftRows', row.id, 'denier', value)} /></td>
                    <td className="row-yarn"><YarnInput label={`Weft ${index + 1} yarn`} value={row.yarn} onChange={(value) => updateRow('weftRows', row.id, 'yarn', value)} suggestions={yarnSuggestions} onKeyDown={navigatePaperCell} /></td>
                    <td><PaperInput label={`Weft ${index + 1} R x P`} value={weftCalculations[index].averagePick === null ? '' : fmt(weftCalculations[index].averagePick)} readOnly title="Average Pick = Weft Card / Design Height (inches)" /></td>
                    <td><PaperInput label={`Weft ${index + 1} W.P/M`} value={weftCalculations[index].wpm === null ? '' : fmtFixed(weftCalculations[index].wpm)} readOnly title="Average Pick × Denier × Width × (1 + Weft Wastage / 100) / 9000000" /></td>
                    <td className="card-cell card-editor-cell">
                      <PaperInput label={`Weft ${index + 1} card`} requiredEntry title={`Enter CARD for Weft ${index + 1}`} value={row.card} onChange={(value) => updateRow('weftRows', row.id, 'card', value)} />
                      <button className="paper-row-remove no-print" type="button" aria-label={`Remove weft row ${index + 1}`} onClick={() => removeRow('weftRows', row.id)} data-testid={`button-remove-weft-${row.id}`}><Trash2 size={12} /></button>
                    </td>
                    {showSalesCost && <SalesCostCell row={row} wpm={weftCalculations[index].wpm} yarns={yarns} label={`Weft ${index + 1} cost`} />}
                  </tr>
                ))}
              </tbody>
            </FormattedTable>
            <div className="sheet-summary">
            <button ref={resetTrigger} className="btn btn-quiet sheet-reset no-print" type="button" onClick={() => setResetOpen(true)} data-testid="button-reset"><RotateCcw size={14} /> Reset</button>
            <div className="totals">
              <div className="total-line"><FormatBox formatKey="total-label">TOTAL</FormatBox><FormatBox formatKey="total-rxp"><PaperInput label="Weft average pick" value={totalAveragePick.value === null ? '' : fmt(totalAveragePick.value)} readOnly title="Total Weft Card / Design Height (inches)" /></FormatBox><FormatBox formatKey="total-wpm"><PaperInput label="Reference total W.P/M — clear for automatic sum" value={displayedWpm} readOnly /></FormatBox><FormatBox formatKey="total-card" className="card-cell"><PaperInput label="Weft total card" value={displayedTotalCard} readOnly /></FormatBox></div>
              {showSalesCost ? <SalesPickChargeLine rate={currentPickRate} averagePick={totalAveragePick.value}>
                <PaperInput label="Pick Rate" value={currentPickRate}
                  onChange={value => { if (activeId) pickCharges.onChange(activeId, value); }}
                  readOnly={!activeId || pickCharges.blocked} title="Enter Pick Rate; rate × Average Pick = Weaving Charge per metre" />
              </SalesPickChargeLine> : <div className="total-line">
                <FormatBox formatKey="total-meters"><PaperInput label="Total meters" value={sheet.details.totalMeters} onChange={(value) => updateDetail('totalMeters', value)} className="summary-input total-meters-input" /></FormatBox>
                <FormatBox formatKey="meters-label">MTR</FormatBox>
                <FormatBox formatKey="total-weight" className="weight-value"><PaperInput label="Reference weight — clear for calculated weight" value={weftErrors.length ? '' : fmtFixed(weight)} readOnly /></FormatBox>
                <FormatBox formatKey="weight-label">Weight</FormatBox>
              </div>}
              {showSalesCost && <SalesFabricCostRows sheet={sheet} yarns={yarns} rate={currentPickRate} averagePick={totalAveragePick.value} gstPercent={currentFabricGst}
                rpm={activeId ? fabricPricing.rpm[activeId] : undefined} rpmDisabled={!activeId || fabricPricing.pageBlocked}
                onRpmChange={value => { if (activeId) fabricPricing.setRpm(activeId, value); }}>
                <PaperInput label="Fabric GST percentage" value={currentFabricGst ?? ''}
                  onChange={value => { if (activeId) fabricPricing.setGst(activeId, value); }}
                  readOnly={!activeId || fabricPricing.pageBlocked} title="GST % on Fabric Cost (yarn cost + Pick Charge); enter 0 when no GST applies" />
              </SalesFabricCostRows>}
              <div className="weft-total-help no-print">
                {sheet.details.weftTotalCard !== null && <button type="button" onClick={() => setSheet((current) => ({ ...current, details: { ...current.details, weftTotalCard: null } }))}>Use row Card sum</button>}
                {totalAveragePick.error && (sheet.details.designHeight.trim() || sheet.weftRows.some((row) => row.card.trim())) && <span role="alert">{totalAveragePick.error}</span>}
                {totalCardMismatch && <span role="status">Entered Total Card differs from row Cards ({fmt(weftTotals.card)}). Average Pick uses your total; yarn weights still use each row&apos;s Card.</span>}
              </div>
            </div>
            {showSalesCost && <SalesTotalCost sheet={sheet} yarns={yarns} />}
            </div>
            </>}
            {showSalesCost && <div className="sales-pricing-controls no-print">
              <SalesPickDefaults key={`${activeId}:${sheet.weftRows.length}`} rate={currentPickRate} weftCount={sheet.weftRows.length}
                pageDefault={fabricPricing.weftDefaults[String(sheet.weftRows.length)]} globalDefault={fabricPricing.globalDefault}
                pageBlocked={fabricPricing.pageBlocked} globalBlocked={fabricPricing.globalBlocked} onSet={fabricPricing.setDefault} />
              <SalesPickDefaults key={`gst:${activeId}:${sheet.weftRows.length}`} kind="gst" rate={currentFabricGst} weftCount={sheet.weftRows.length}
                pageDefault={fabricPricing.gstWeftDefaults[String(sheet.weftRows.length)]} globalDefault={fabricPricing.globalGstDefault}
                pageBlocked={fabricPricing.pageBlocked} globalBlocked={fabricPricing.globalGstBlocked} onSet={fabricPricing.setGstDefault} />
              {fabricPricing.error && <p role="alert">{fabricPricing.error}</p>}
              {pickCharges.error && <p role="alert">{pickCharges.error}</p>}
            </div>}
            <div className="calculation-note no-print">
              {!isMatching && weftErrors.length > 0 && <p role="alert">{weftErrors.join(' ')}</p>}
              {(sheet.details.referenceWpm.trim() || sheet.details.referenceWeight.trim()) && <p>Saved manual total/weight override is active. Clear it or change a Weft input to use automatic totals.</p>}
            </div>

            {!isMatching && <div className="swatch-wrap">
              <input
                ref={uploadRef}
                className="hidden-file-input"
                type="file"
                accept=".jpg,.jpeg,.png,.bmp,image/jpeg,image/png,image/bmp"
                onChange={(event) => handleUpload(event.target.files?.[0])}
                aria-label="Upload design image"
                data-testid="input-swatch-upload"
              />
              {sheet.swatch ? <ResizableSwatch src={sheet.swatch} scale={sheet.swatchScale} scaleY={sheet.swatchScaleY}
                onScale={(swatchScale, swatchScaleY) => setSheet((current) => ({ ...current, swatchScale, swatchScaleY }))}
                onReplace={() => uploadRef.current?.click()} /> : <button
                className="swatch-frame"
                type="button"
                onClick={() => uploadRef.current?.click()}
                aria-label="Insert design image"
                data-testid="swatch-preview"
              >
                <span className="swatch-placeholder">INSERT IMAGE<br />PNG/JPG/BMP</span>
              </button>}
              {sheet.swatch && (
                <button
                  className="swatch-remove no-print"
                  type="button"
                  aria-label="Remove design image"
                  onClick={() => { setSheet((current) => ({ ...current, swatch: null, swatchScale: 100, swatchScaleY: 100 })); if (uploadRef.current) uploadRef.current.value = ''; }}
                  data-testid="button-remove-swatch"
                ><X size={13} /></button>
              )}
            </div>}
            {!isMatching && singlePaperExport}
          </article>
          {isMatching && <div className="matching-paper-actions no-print">
            <button ref={resetTrigger} className="btn btn-quiet" type="button" onClick={() => setResetOpen(true)} data-testid="button-reset"><RotateCcw size={14} /> Reset</button>
            {singlePaperExport}
          </div>}
          <DesignFiles paperId={activeId} onFilesChange={recordFileOwner} onPendingPapersChange={reportPendingUploads} />
          </div>
          {showDesigner && editing && <PaperDeck {...deckProps} editing />}
        </section>
      </PaperEditorViewport>
      {activeSection === 'loom-shed' && canAccessWorkspaceSection('loom-shed') && <WorkspaceZoomSurface className="loom-shed-surface no-print">
        <LoomShedWorkspace yarns={yarns} />
      </WorkspaceZoomSurface>}
      {activeSection === 'yarn' && <WorkspaceZoomSurface className="sales-section no-print">
        <h1>Yarn Library</h1>
        {getTeamContext()?.ownerId ? <CompanyYarnLibrary ownerId={getTeamContext()!.ownerId} /> :
          <YarnLibrary yarns={yarns} onAdd={addYarn} onUpdate={updateYarn} onDelete={deleteYarn} onReset={resetLibrary} storageError={storageError} />}
      </WorkspaceZoomSurface>}
      {activeSection === 'sales' && !showDesigner && (
        <WorkspaceZoomSurface className="sales-section no-print" labelledBy={salesTab === 'yarn' ? 'sales-title' : undefined}>
          {salesTab === 'yarn' && <><h1 id="sales-title">Yarn Library</h1>
            {getTeamContext()?.ownerId ? <CompanyYarnLibrary ownerId={getTeamContext()!.ownerId} /> :
              <YarnLibrary yarns={yarns} onAdd={addYarn} onUpdate={updateYarn} onDelete={deleteYarn} onReset={resetLibrary} storageError={storageError} />}</>}
          {salesTab === 'costing' && <SalesCostingView {...salesCosting} onOpenDesign={onOpenSalesDesign} />}
          {salesTab === 'settings' && <SalesSettingsNotice />}
        </WorkspaceZoomSurface>
      )}
      <div className="workspace-zoom-dock no-print" data-testid="workspace-zoom-dock">
        <WorkspaceDockStatus />
        {showDesigner && editing && <span className="workspace-weft-indicator" data-testid="workspace-weft-indicator">{sheet.weftRows.length} Weft</span>}
        <WorkspaceZoomControls />
      </div>
      <ResetSheetDialog open={resetOpen} weftCount={sheet.weftRows.length} onOpenChange={setResetOpen} onConfirm={resetSheet} onRestoreFocus={() => resetTrigger.current?.focus()} />
      {warpAction && <WarpDetailsDialog key={warpAction} action={warpAction} onCancel={() => setWarpAction(null)}
        onConfirm={scope => {
          if (warpAction === 'apply') applyWarp();
          else resetWarp(scope);
          setWarpAction(null);
        }}
        onRestoreFocus={() => warpActionTrigger.current?.focus()} />}
      {titleAction && <TitleDetailsDialog key={titleAction} action={titleAction} title={sheet.details.brand}
        onCancel={() => setTitleAction(null)}
        onConfirm={scope => {
          if (titleAction === 'apply') applyTitle();
          else resetTitle(scope);
          setTitleAction(null);
        }}
        onRestoreFocus={() => titleActionTrigger.current?.focus()} />}
      {weftAction && <WeftDetailsDialog key={weftAction} action={weftAction} count={sheet.weftRows.length}
        onCancel={() => setWeftAction(null)}
        onConfirm={scope => {
          if (weftAction === 'apply') applyWeft();
          else resetWeft(scope);
          setWeftAction(null);
        }}
        onRestoreFocus={() => weftActionTrigger.current?.focus()} />}
      <PaperDeleteDialog target={designToDelete} onCancel={() => setDeleteDesignId(null)}
        busy={paperFileDeleteBusy} error={paperFileDeleteError}
        hasFiles={Boolean(documents.find(document => document.id === designToDelete?.id)?.designFileOwners?.length)}
        onConfirm={async () => {
          if (!designToDelete || uploadingPaperIds.includes(designToDelete.id)) return;
          const owners = documents.find(document => document.id === designToDelete.id)?.designFileOwners ?? [];
          setPaperFileDeleteBusy(true);
          setPaperFileDeleteError(null);
          try {
            if (owners.length) {
              const user = await getDesignFileUser();
              if (!user || owners.some(owner => owner !== user.id)) {
                throw new Error('Sign in with the account that owns these design files before deleting this paper. If multiple accounts attached files, remove their files first.');
              }
              await deletePaperDesignFiles(designToDelete.id);
            }
            deleteDesign(designToDelete.id);
            setDeleteDesignId(null);
          } catch (error) {
            setPaperFileDeleteError(error instanceof Error ? error.message : 'Files could not be deleted. Your paper was kept. Please try again.');
          } finally {
            setPaperFileDeleteBusy(false);
          }
        }}
        onRestoreFocus={() => {
          if (deleteTrigger.current?.isConnected) deleteTrigger.current.focus();
          else (document.querySelector<HTMLButtonElement>('main:not([hidden]) [data-testid="button-new-design"]') ?? document.querySelector<HTMLButtonElement>('[data-testid="nav-designer"]'))?.focus();
        }}
      />
    </div>
    </CellFormattingProvider>
    </WorkspaceZoomProvider>
  );
}

function WorkspaceDockStatus() {
  const status = useContext(WorkspaceDockContext);
  return status ? <div className="workspace-dock-status">{status}</div> : null;
}

type WorkspaceSection = 'designer' | 'yarn' | 'sales' | 'matching' | 'loom-shed';
function WorkspaceApp({ activeSection, setActiveSection }: {
  activeSection: WorkspaceSection; setActiveSection: (section: WorkspaceSection) => void;
}) {
  // Kept above the keyed Page workspace so copying survives Beam/Page navigation.
  // Session-only: no extra image copies in localStorage or the operating-system clipboard.
  const [copiedDesign, setCopiedDesign] = useState<CopiedDesign | null>(null);
  const [salesTab, setSalesTab] = useState<SalesTab>('yarn');
  const [salesDesignId, setSalesDesignId] = useState<string | null>(null);
  const {
    beams, activeBeamId, addBeam, selectBeam, renameBeam, setBeamColor, removeBeam,
    tabs, activeTabId, storageError, addTab, selectTab, renameTab, setTabColor, removeTab,
  } = useWorkspaceBeams(activeSection === 'matching' ? matchingPaperOptions : undefined);
  const [pendingUploadsByTab, setPendingUploadsByTab] = useState<Record<string, string[]>>({});
  const reportPendingUploads = useCallback((tabId: string, paperIds: string[]) => {
    setPendingUploadsByTab(current => ({ ...current, [tabId]: paperIds }));
  }, []);
  const pendingTabIds = Object.entries(pendingUploadsByTab).filter(([, paperIds]) => paperIds.length > 0).map(([id]) => id);
  const deleteBeam = useCallback(async (id: string): Promise<string | null> => {
    const beam = beams.find(item => item.id === id);
    if (!beam || beams.length <= 1) return 'Keep at least one beam. No data was removed.';
    if (beam.tabs.some(tab => pendingUploadsByTab[tab.id]?.length)) {
      return 'Wait for uploads to finish before deleting this beam. No data was removed.';
    }
    const cleanup = await cleanupBeamFiles(beam.tabs.map(tab => tab.id));
    if (cleanup.error) return cleanup.error;
    const error = removeBeam(id);
    if (error) return cleanup.removedFileGroups ? `Attached files were deleted. ${error}` : error;
    setPendingUploadsByTab(current => Object.fromEntries(
      Object.entries(current).filter(([tabId]) => !beam.tabs.some(tab => tab.id === tabId)),
    ));
    return null;
  }, [beams, pendingUploadsByTab, removeBeam]);
  const deleteTab = useCallback(async (id: string): Promise<string | null> => {
    if (tabs.length <= 1 || !tabs.some(tab => tab.id === id)) return 'Keep at least one page set. No data was removed.';
    if (pendingUploadsByTab[id]?.length) return 'Wait for uploads to finish before deleting this tab. No data was removed.';

    const fileInfo = readWorkspaceTabFileOwners(id);
    if (fileInfo.error) return fileInfo.error;
    const filesByPaper = fileInfo.records.filter(record => record.ownerIds.length > 0);

    let removedFileGroups = 0;
    try {
      if (filesByPaper.length) {
        const user = await getDesignFileUser();
        const owners = filesByPaper.flatMap(record => record.ownerIds);
        if (!user || owners.some(owner => owner !== user.id)) {
          return 'Sign in with the account that owns every attached file. The tab and papers were kept.';
        }
        for (const record of filesByPaper) {
          await deletePaperDesignFiles(record.paperId);
          removedFileGroups += 1;
        }
      }

      const storageError = clearWorkspaceTabStorage(id);
      if (storageError) return removedFileGroups
        ? `Attached files were deleted. ${storageError}`
        : storageError;

      removeTab(id);
      setPendingUploadsByTab(current => {
        const next = { ...current };
        delete next[id];
        return next;
      });
      return null;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'File cleanup failed.';
      return removedFileGroups
        ? `Some attached files were deleted, but the tab and papers were kept. ${message} Retry to finish cleanup.`
        : `${message} The tab and papers were kept.`;
    }
  }, [pendingUploadsByTab, removeTab, tabs]);
  const selectSalesTab = (tab: SalesTab) => { setSalesDesignId(null); setSalesTab(tab); };
  const openSalesDesign = (row: SalesCostRow) => {
    selectBeam(row.beamId);
    selectTab(row.pageId);
    setSalesDesignId(row.designId);
    setSalesTab('designer');
  };
  const showHierarchy = activeSection === 'designer' || activeSection === 'matching' || (activeSection === 'sales' && salesTab === 'designer');
  return <div className={`workspace-app${activeSection === 'sales' ? ' is-sales' : ''}${activeSection === 'sales' && showHierarchy ? ' is-sales-designer' : ''}`}>
    {activeSection === 'sales' && <SalesNavigation activeTab={salesTab} onSelect={selectSalesTab} />}
    {showHierarchy && <BeamTabBar beams={beams} activeBeamId={activeBeamId} onSelect={id => { setSalesDesignId(null); selectBeam(id); }} onAdd={addBeam} onRename={renameBeam}
      onColorChange={setBeamColor} onDelete={deleteBeam} pendingTabIds={pendingTabIds} />}
    {showHierarchy && <WorkspaceTabBar
      key={activeBeamId}
      tabs={tabs}
      activeTabId={activeTabId}
      storageError={storageError}
      onSelect={id => { setSalesDesignId(null); selectTab(id); }}
      onAdd={addTab}
      onRename={renameTab}
      onColorChange={setTabColor}
      onDelete={deleteTab}
      pendingTabIds={pendingTabIds}
    />}
    <div className="workspace-app-content" id="active-workspace-content">
      <AppWorkspace key={activeTabId} tabId={activeTabId}
        copiedDesign={copiedDesign} onCopyDesign={setCopiedDesign}
        activeSection={activeSection} onSectionChange={section => { setSalesDesignId(null); setActiveSection(canAccessUserAdmin() ? section : assignedWorkspaceSection()); }}
        salesTab={salesTab} beams={beams} salesDesignId={salesDesignId}
        onOpenSalesDesign={openSalesDesign}
        beamName={beams.find(beam => beam.id === activeBeamId)?.name ?? 'Beam'}
        pageName={tabs.find(tab => tab.id === activeTabId)?.name ?? 'Page'}
        onPendingUploadsChange={reportPendingUploads} />
    </div>
  </div>;
}

function App() {
  const [requestedSection, setActiveSection] = useState<WorkspaceSection>('designer');
  const activeSection = canAccessUserAdmin() ? requestedSection : assignedWorkspaceSection();
  // Remount only when switching between the independently saved paper systems.
  return <WorkspaceApp key={activeSection === 'matching' ? 'matching' : 'designer'}
    activeSection={activeSection} setActiveSection={setActiveSection} />;
}

export default App;
