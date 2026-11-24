import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import PaperThumbnail from '../PaperThumbnail';
import { createSamplePaperSheet } from './sample-paper-sheet';
import { samplePaperDesigns } from './sample-paper-catalog';
import {
  armSampleTimer, nextSampleRotation, SAMPLE_FADE_MS, shouldPauseSamples, shuffleSampleOrder,
} from './sample-paper-rotation';
import '../paper-deck.css';

const sheets = samplePaperDesigns.map(design => createSamplePaperSheet(import.meta.env.BASE_URL, design));
const loadedImages = new Map<string, Promise<void>>();

function preloadImage(url: string): Promise<void> {
  const cached = loadedImages.get(url);
  if (cached) return cached;
  const request = new Promise<void>((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      if (image.decode) void image.decode().then(resolve, reject);
      else resolve();
    };
    image.onerror = () => reject(new Error('Sample image could not be loaded.'));
    image.src = url;
  }).catch(error => { loadedImages.delete(url); throw error; });
  loadedImages.set(url, request);
  return request;
}

export default function SamplePaperPreview() {
  const [rotation, setRotation] = useState(() => ({ order: shuffleSampleOrder(sheets.length), position: 0 }));
  const upcoming = useMemo(() => nextSampleRotation(rotation), [rotation]);
  const currentIndex = rotation.order[rotation.position];
  const nextIndex = upcoming.order[upcoming.position];
  const [previousIndex, setPreviousIndex] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [imageState, setImageState] = useState({ ready: false, error: false });
  const [retry, setRetry] = useState(0);
  const advanceRef = useRef<() => void>(() => {});

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updateMotion = () => setReducedMotion(preference.matches);
    const updateVisibility = () => setHidden(document.hidden);
    updateMotion(); updateVisibility();
    preference.addEventListener('change', updateMotion);
    document.addEventListener('visibilitychange', updateVisibility);
    return () => {
      preference.removeEventListener('change', updateMotion);
      document.removeEventListener('visibilitychange', updateVisibility);
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setImageState({ ready: false, error: false });
    // Only the visible image and the next one are requested, never all twelve
    // full papers at once. A failed image cannot advance into an empty swatch.
    void Promise.all([preloadImage(sheets[currentIndex].swatch!), preloadImage(sheets[nextIndex].swatch!)])
      .then(() => { if (alive) setImageState({ ready: true, error: false }); })
      .catch(() => { if (alive) setImageState({ ready: false, error: true }); });
    return () => { alive = false; };
  }, [currentIndex, nextIndex, retry]);

  advanceRef.current = () => {
    if (!imageState.ready || previousIndex !== null) return;
    if (!reducedMotion) setPreviousIndex(currentIndex);
    setRotation(upcoming);
  };

  const paused = shouldPauseSamples({ focused, reducedMotion, hidden });
  useEffect(() => armSampleTimer(() => advanceRef.current(), !paused && imageState.ready),
    [paused, imageState.ready, currentIndex]);
  useEffect(() => {
    if (previousIndex === null) return;
    const timer = setTimeout(() => setPreviousIndex(null), SAMPLE_FADE_MS);
    return () => clearTimeout(timer);
  }, [previousIndex]);

  const sample = samplePaperDesigns[currentIndex];
  return (
    <div
      className="welcome-sample-shell"
      data-testid="sample-slideshow"
      data-paused={paused ? 'true' : 'false'}
      onFocusCapture={() => setFocused(true)}
      onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false); }}
    >
      <div className="welcome-sample-paper" role="img"
        aria-label={`Sample paper ${sample.name}, a colorful 4-weft jacquard sheet`}
        data-testid="img-sample-paper" data-design={sample.slug}>
        {previousIndex !== null && <div className="welcome-sample-layer welcome-sample-layer-out" aria-hidden="true">
          <PaperThumbnail weftCount={4} sheet={sheets[previousIndex]} />
        </div>}
        <div key={sample.slug} className={`welcome-sample-layer${previousIndex === null ? '' : ' welcome-sample-layer-in'}`}>
          <PaperThumbnail weftCount={4} sheet={sheets[currentIndex]} />
        </div>
      </div>
      <div className="welcome-sample-label">
        <span className="welcome-sample-name" title={sample.name} data-testid="sample-design-name">{sample.name}</span>
      </div>
      {imageState.error && <div className="welcome-sample-error" role="alert">
        Could not load the sample image.
        <button type="button" onClick={() => setRetry(value => value + 1)} aria-label="Reload sample image">
          <RotateCcw size={11} /> Try again
        </button>
      </div>}
    </div>
  );
}
