import type { SavedSheet } from '../sheet-types';

/**
 * Public demonstration only. Never loaded from, or written to, a user's
 * archive. PaperThumbnail calculates its totals using the normal paper logic.
 */
export function createSamplePaperSheet(baseUrl: string): SavedSheet {
  return {
    blankTemplateVersion: 1,
    weftFormulaVersion: 1,
    details: {
      brand: 'TEXTILE PAPER BUILDER',
      date: 'DEMONSTRATION SHEET',
      designNo: 'JQ-024 · FLORAL JACQUARD',
      width: '60',
      warp: '1',
      onLoomPick: '',
      onLoomPickManual: false,
      designHeight: '8',
      totalMeters: '100',
      referenceWpm: '',
      referenceWeight: '',
      warpNote: '',
      weftWastage: '10',
      weftTotalCard: null,
    },
    warpRows: [
      { id: 'sample-warp', marker: '1', rowLabel: '1', yarn: 'POLYESTER FDY', denier: '75', rxp: '120', wpm: '0.060', card: '7200' },
    ],
    edgeRows: {
      selvedge: { id: 'sample-selvedge', marker: '', yarn: 'POLYESTER', denier: '75', rxp: '', wpm: '0.002', card: '240' },
      lino: { id: 'sample-lino', marker: '', yarn: 'POLYESTER', denier: '100', rxp: '', wpm: '0.001', card: '48' },
    },
    weftRows: [
      { id: 'sample-navy', marker: '1', rowLabel: '1', yarn: 'NAVY POLYESTER', denier: '150', rxp: '', wpm: '', card: '320' },
      { id: 'sample-teal', marker: '2', rowLabel: '2', yarn: 'TEAL POLYESTER', denier: '150', rxp: '', wpm: '', card: '256' },
      { id: 'sample-crimson', marker: '3', rowLabel: '3', yarn: 'CRIMSON VISCOSE', denier: '120', rxp: '', wpm: '', card: '192' },
      { id: 'sample-gold', marker: '4', rowLabel: '4', yarn: 'GOLD VISCOSE', denier: '100', rxp: '', wpm: '', card: '128' },
    ],
    cellFormats: {
      'weft:sample-navy:4': { backgroundColor: '#143a4a', color: '#ffffff' },
      'weft:sample-teal:4': { backgroundColor: '#267b80', color: '#ffffff' },
      'weft:sample-crimson:4': { backgroundColor: '#b62925', color: '#ffffff' },
      'weft:sample-gold:4': { backgroundColor: '#cc9a47', color: '#202d35' },
    },
    swatch: `${baseUrl}sample-color-jacquard.jpg`,
    swatchScale: 100,
    swatchScaleY: 100,
  };
}
