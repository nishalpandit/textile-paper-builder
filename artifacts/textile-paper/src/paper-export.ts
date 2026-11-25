import type { PaperDesignSummary } from './PaperDeck';

/** Safe Windows/macOS folder names, without losing the user's Unicode names. */
export function exportName(value: string, fallback: string) {
  const clean = value.normalize('NFC').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-')
    .replace(/[. ]+$/g, '').trim().slice(0, 120).replace(/[. ]+$/g, '');
  if (!clean || clean === '.' || clean === '..') return fallback;
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(clean) ? `_${clean}` : clean;
}

export function planPaperExport(designs: PaperDesignSummary[], beamName: string, pageName: string) {
  const used = new Set<string>();
  return {
    beam: exportName(beamName, 'Beam'),
    page: exportName(pageName, 'Page'),
    papers: designs.map(design => {
      const base = exportName(
        `${design.sheet.details.designNo.trim() || `Untitled-${design.weftCount}Weft`}${design.isCopy ? ' (Copy)' : ''}`,
        'Untitled',
      );
      let name = `${base}.jpg`;
      let index = 2;
      while (used.has(name.toLocaleLowerCase())) name = `${base} (${index++}).jpg`;
      used.add(name.toLocaleLowerCase());
      return { design, name };
    }),
  };
}

// Minimal browser File System Access contracts; unsupported browsers use explicit ZIP download.
export type ExportDirectory = {
  getDirectoryHandle(name: string, options: { create: boolean }): Promise<ExportDirectory>;
  getFileHandle(name: string, options?: { create: boolean }): Promise<{
    createWritable(): Promise<{ write(blob: Blob): Promise<void>; close(): Promise<void>; abort(): Promise<void> }>;
  }>;
};
export type FolderPickerWindow = Window & {
  showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<ExportDirectory>;
};

/** Never overwrite an existing design in a previously exported folder. */
export async function writePaperJpg(folder: ExportDirectory, requestedName: string, blob: Blob) {
  const base = requestedName.replace(/\.jpg$/i, '');
  let name = requestedName;
  let index = 2;
  for (;;) {
    try {
      await folder.getFileHandle(name);
      name = `${base} (${index++}).jpg`;
    } catch (error) {
      if (!(error instanceof Error) || error.name !== 'NotFoundError') throw error;
      break;
    }
  }
  const file = await folder.getFileHandle(name, { create: true });
  const writer = await file.createWritable();
  try {
    await writer.write(blob);
    await writer.close();
  } catch (error) {
    await writer.abort().catch(() => {});
    throw error;
  }
  return name;
}

export function downloadExport(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function paperExportHeight(paper: Pick<HTMLElement, 'classList' | 'scrollHeight'>) {
  return paper.classList?.contains('matching-paper')
    ? Math.max(1, Math.ceil(paper.scrollHeight))
    : Math.max(1040, paper.scrollHeight);
}

export async function renderPaperJpg(paper: HTMLElement) {
  await document.fonts.ready;
  await Promise.all(Array.from(paper.querySelectorAll('img')).map(image => image.decode()));
  const { toJpeg } = await import('html-to-image');
  return toJpeg(paper, {
    quality: 0.98, pixelRatio: 2, backgroundColor: '#ffffff',
    width: 720, height: paperExportHeight(paper),
    style: { zoom: '1', transform: 'none', margin: '0', boxShadow: 'none' },
    skipFonts: true,
  });
}
