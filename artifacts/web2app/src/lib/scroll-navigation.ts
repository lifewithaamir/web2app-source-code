export function scrollToTop() {
  window.scrollTo(0, 0);
}

export function scrollToCurrentLocation() {
  const rawHash = window.location.hash.slice(1);
  if (rawHash) {
    let id = rawHash;
    try {
      id = decodeURIComponent(rawHash);
    } catch {
      // Keep the browser-provided fragment if it is malformed.
    }
    const target = document.getElementById(id);
    if (target) {
      if (typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ block: 'start' });
      } else {
        const scrollMargin = Number.parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
        const top = Math.max(0, window.scrollY + target.getBoundingClientRect().top - scrollMargin);
        const reducedMotion = typeof window.matchMedia === 'function' &&
          window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top, behavior: reducedMotion ? 'auto' : 'smooth' });
      }
      return;
    }
  }
  scrollToTop();
}
