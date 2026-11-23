import PaperThumbnail from '../PaperThumbnail';
import { createSamplePaperSheet } from './sample-paper-sheet';
import '../paper-deck.css';

const sampleSheet = createSamplePaperSheet(import.meta.env.BASE_URL);

export default function SamplePaperPreview() {
  return (
    <div
      className="welcome-sample-paper"
      role="img"
      aria-label="इस ऐप की अपनी बड़ी 4-Weft नमूना पेपर शीट, Warp और Weft विवरण तथा रंगीन फूलदार जकार्ड डिज़ाइन के साथ"
      data-testid="img-sample-paper"
    >
      <PaperThumbnail weftCount={sampleSheet.weftRows.length} sheet={sampleSheet} />
    </div>
  );
}
