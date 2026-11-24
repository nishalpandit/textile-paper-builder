import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { BookOpen, X } from 'lucide-react';
import './how-to-use.css';

const instructions = [
  {
    title: 'Organize your work with beams and pages',
    text: 'Use New beam to create a beam such as Bright, Roto, or Kota. Use + below it to add a page. Each page has its own 1–12 Weft qualities, designs, and files. Use the pencil to rename it and (…) to change its color.',
  },
  {
    title: 'Choose and name a Weft quality',
    text: 'In Choose papers, select the Weft counts you need and click Apply. Enter a name under Quality name. The number above it shows how many designs that quality contains. Click a paper thumbnail to start.',
  },
  {
    title: 'Enter details directly on the paper',
    text: 'Fill in the title, Design No., Width, Warp, Denier, Yarn, and R × P in their cells. Use + beside Warp or Weft to add a row. Fill in Selvedge and Lino as needed.',
  },
  {
    title: 'Complete the required fields for every design',
    text: 'Give each new paper its own Design No., enter Design Height in inches, and fill in CARD for every Weft row. A quality name does not replace the design number. Cells highlighted in red show missing required details.',
  },
  {
    title: 'Calculations and the Fill guide',
    text: 'Enter CARD and Design Height to calculate Average Pick and W. P/M. You can override ON LOOM PICK when needed. Click Fill guide at the lower left to work through the fields one at a time. Use Next, Back, or Skip to move between fields.',
  },
  {
    title: 'Apply or reset shared details',
    text: 'Use Apply Warp Details to share completed Warp details with the 1–12 Weft qualities on the same page. Use Apply Title for the heading and Apply Weft Details for papers in the same Weft quality. Check what Reset will affect before confirming, or choose Cancel to go back.',
  },
  {
    title: 'Create or copy a paper',
    text: 'Use New paper to start a design in the selected Weft quality. Use + below a thumbnail to create a copy directly beneath it. The copy is labeled Copy until you rename it. Upload any Design Files for the copy separately.',
  },
  {
    title: 'Add design images and source files',
    text: 'Use the blue INSERT IMAGE area to add a JPG, PNG, or BMP image. Use Add files below the paper to attach supported textile files. Sign in if prompted. A paper can hold up to 20 files, each up to 150 MB. Choose Download to get the original file, or hover to see its full name.',
  },
  {
    title: 'Print or export one paper or all papers',
    text: 'Print / JPG at the lower right of the editor applies to the open paper only. Print All | PDF | JPG above the thumbnails exports all saved designs in the open Weft quality on that page. The same controls below the 1–12 Weft overview export saved designs across all qualities on the page. JPG export creates Beam name → Page name → Design No.jpg in your chosen folder. If folder access is unavailable, download and extract the ZIP instead.',
  },
  {
    title: 'Zoom and protect your work',
    text: 'Use the Zoom − and + buttons or slider to resize the view. Use Fit screen to see the paper and its files together. Read the confirmation before deleting a beam or page, since its papers and files may be deleted too. If you see a save warning, keep the tab open until your work is saved.',
  },
];

export default function HowToUse({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    else if (!open && element?.open) element.close();
  }, [open]);

  return <>
    <button ref={trigger} type="button" className="how-to-use-button" data-testid="button-how-to-use"
      aria-haspopup="dialog" aria-expanded={open} aria-controls="how-to-use-dialog"
      onClick={() => onOpenChange(true)}><BookOpen size={17} aria-hidden="true" /><span>How to use</span></button>
    {createPortal(
      <dialog ref={dialog} id="how-to-use-dialog" className="how-to-use-dialog no-print"
        aria-labelledby="how-to-use-title" data-testid="how-to-use-dialog"
        onClose={() => { onOpenChange(false); trigger.current?.focus(); }}>
        <header>
          <div><span className="how-to-use-eyebrow">TEXTILE PAPER SHEET BUILDER</span><h2 id="how-to-use-title">How to use the app</h2></div>
          <button type="button" aria-label="Close how to use" onClick={() => onOpenChange(false)}><X size={21} /></button>
        </header>
        <div className="how-to-use-content">
          <p className="how-to-use-intro">Organize your work in this order: <strong>Beam → Page → Weft quality → Design paper</strong></p>
          <ol>{instructions.map(step => <li key={step.title}><h3>{step.title}</h3><p>{step.text}</p></li>)}</ol>
        </div>
        <footer><button className="btn btn-primary" type="button" onClick={() => onOpenChange(false)}>Got it</button></footer>
      </dialog>, document.body,
    )}
  </>;
}
