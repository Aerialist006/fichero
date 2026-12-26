/**
 * Debug flag controlling sample internet domino photos in ScannerView.
 *
 * Defaults to `false` for production builds and GitHub Actions APK releases.
 * To enable locally during testing, run:
 *   VITE_DEBUG_SAMPLES=true npm run dev
 *
 * Sample images in `public/debug-samples/` are gitignored and never pushed to GitHub.
 */
export const DEBUG_SAMPLE_IMAGES =
  import.meta.env.VITE_DEBUG_SAMPLES === 'true';

export interface DebugSamplePhoto {
  id: string;
  label: string;
  src: string;
}

export const DEBUG_SAMPLE_PHOTOS: DebugSamplePhoto[] = DEBUG_SAMPLE_IMAGES
  ? [
      {
        id: 'sample-1',
        label: 'Wood · glare',
        src: '/debug-samples/sample-1.jpg',
      },
      {
        id: 'sample-2',
        label: 'Green felt',
        src: '/debug-samples/sample-2.jpg',
      },
      {
        id: 'sample-3',
        label: 'Antique wood',
        src: '/debug-samples/sample-3.jpg',
      },
      {
        id: 'sample-4',
        label: 'Yellow · color',
        src: '/debug-samples/sample-4.jpg',
      },
    ]
  : [];
