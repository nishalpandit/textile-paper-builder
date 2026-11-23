import type { SavedSheet } from '../sheet-types';
import { samplePaperDesigns, type SamplePaperDesign } from './sample-paper-catalog';

/**
 * Public demonstration only. Never loaded from, or written to, a user's
 * archive. PaperThumbnail calculates its totals using the normal paper logic.
 */
export function createSamplePaperSheet(baseUrl: string, design: SamplePaperDesign = samplePaperDesigns[0]): SavedSheet {
  const index = samplePaperDesigns.findIndex(item => item.slug === design.slug);
  if (index < 0) throw new Error('Unknown public sample paper.');
  const width = 56 + (index % 5) * 2;
  const rowIds = design.colors.map((_, colorIndex) => `sample-${design.slug}-${colorIndex}`);
  const textColor = (hex: string) => {
    const rgb = [1, 3, 5].map(offset => parseInt(hex.slice(offset, offset + 2), 16));
    return rgb[0] * .299 + rgb[1] * .587 + rgb[2] * .114 > 155 ? '#17233c' : '#ffffff';
  };
  return {
    blankTemplateVersion: 1,
    weftFormulaVersion: 1,
    details: {
      brand: 'TEXTILE PAPER BUILDER',
      date: 'DEMONSTRATION SHEET',
      designNo: `DEMO-${String(index + 1).padStart(2, '0')} · ${design.name.toUpperCase()}`,
      width: String(width),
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
      { id: 'sample-warp', marker: '1', rowLabel: '1', yarn: 'POLYESTER FDY', denier: '75', rxp: '120', wpm: (width * 120 * 75 / 9_000_000).toFixed(3), card: String(width * 120) },
    ],
    edgeRows: {
      selvedge: { id: 'sample-selvedge', marker: '', yarn: 'POLYESTER', denier: '75', rxp: '', wpm: '0.002', card: '240' },
      lino: { id: 'sample-lino', marker: '', yarn: 'POLYESTER', denier: '100', rxp: '', wpm: '0.001', card: '48' },
    },
    weftRows: design.yarns.map((yarn, colorIndex) => ({
      id: rowIds[colorIndex], marker: String(colorIndex + 1), rowLabel: String(colorIndex + 1),
      yarn, denier: ['150', '150', '120', '100'][colorIndex],
      rxp: '', wpm: '', card: ['320', '256', '192', '128'][colorIndex],
    })),
    cellFormats: Object.fromEntries(design.colors.map((backgroundColor, colorIndex) => [
      `weft:${rowIds[colorIndex]}:4`, { backgroundColor, color: textColor(backgroundColor) },
    ])),
    swatch: `${baseUrl}welcome-samples/${design.slug}.jpg`,
    swatchScale: 100,
    swatchScaleY: 100,
  };
}
