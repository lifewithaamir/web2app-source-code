import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { scrollToCurrentLocation, scrollToTop } from '../src/lib/scroll-navigation';

describe('public page scroll behavior', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  afterEach(() => {
    document.body.replaceChildren();
    window.history.replaceState({}, '', '/');
    vi.restoreAllMocks();
  });

  it('starts a route at the top when it has no page anchor', () => {
    window.history.replaceState({}, '', '/status');

    scrollToCurrentLocation();

    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it('keeps direct links to page sections in the right place', () => {
    const section = document.createElement('section');
    section.id = 'how';
    section.scrollIntoView = vi.fn();
    document.body.append(section);
    window.history.replaceState({}, '', '/#how');

    scrollToCurrentLocation();

    expect(section.scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    expect(window.scrollTo).not.toHaveBeenCalled();
  });

  it('can return a scrolled homepage to the top', () => {
    scrollToTop();

    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });
});
