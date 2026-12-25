/** Optional tactile vibration on supported mobile WebViews (no audio). */
export function triggerHaptic(enabled: boolean, pattern: number | number[] = 12): void {
  if (!enabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Unsupported on desktop browsers
    }
  }
}
