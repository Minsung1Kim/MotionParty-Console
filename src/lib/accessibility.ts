// Read the live media query without allocating a new listener/object every frame.
let reducedMotion: MediaQueryList | undefined;
export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  reducedMotion ??= window.matchMedia('(prefers-reduced-motion: reduce)');
  return reducedMotion.matches;
}
