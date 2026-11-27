import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DeveloperCredit } from '../src/components/developer-credit';
import { LanguageProvider } from '../src/lib/i18n';
import en from '../src/lib/i18n/locales/en';
import de from '../src/lib/i18n/locales/de';
import fr from '../src/lib/i18n/locales/fr';
import es from '../src/lib/i18n/locales/es';
import italian from '../src/lib/i18n/locales/it';
import nl from '../src/lib/i18n/locales/nl';
import pt from '../src/lib/i18n/locales/pt';
import pl from '../src/lib/i18n/locales/pl';
import tr from '../src/lib/i18n/locales/tr';
import ar from '../src/lib/i18n/locales/ar';
import ur from '../src/lib/i18n/locales/ur';
import ru from '../src/lib/i18n/locales/ru';
import zh from '../src/lib/i18n/locales/zh';
import ja from '../src/lib/i18n/locales/ja';
import ko from '../src/lib/i18n/locales/ko';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
  window.localStorage.clear();
  window.history.replaceState({}, '', '/');
});

function renderCredit() {
  return render(<LanguageProvider><DeveloperCredit /></LanguageProvider>);
}

describe('shared footer developer credit', () => {
  it('opens a compact dialog with a randomly selected animal and focuses its close control', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.6);
    renderCredit();

    fireEvent.click(screen.getByTestId('button-developer-credit'));

    const dialog = screen.getByTestId('dialog-developer-credit');
    expect(dialog.getAttribute('role')).toBe('dialog');
    expect(dialog.className).toContain('enter-race');
    expect(dialog.querySelector('.developer-animal-panda')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'CH Aamir Habib' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByTestId('button-close-developer-credit'));
  });

  it('dismisses on Escape and outside click, returning focus to the trigger', () => {
    vi.useFakeTimers();
    renderCredit();
    const trigger = screen.getByTestId('button-developer-credit');
    fireEvent.click(trigger);
    fireEvent.keyDown(document, { key: 'Escape' });
    act(() => { vi.advanceTimersByTime(420); });
    expect(screen.queryByTestId('dialog-developer-credit')).toBeNull();
    expect(document.activeElement).toBe(trigger);

    fireEvent.click(trigger);
    fireEvent.pointerDown(document.body);
    act(() => { vi.advanceTimersByTime(420); });
    expect(screen.queryByTestId('dialog-developer-credit')).toBeNull();
  });

  it('automatically closes after five seconds and provides a manual close button', () => {
    vi.useFakeTimers();
    renderCredit();
    fireEvent.click(screen.getByTestId('button-developer-credit'));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.getByTestId('dialog-developer-credit').className).toContain('is-closing');
    act(() => { vi.advanceTimersByTime(420); });
    expect(screen.queryByTestId('dialog-developer-credit')).toBeNull();

    fireEvent.click(screen.getByTestId('button-developer-credit'));
    fireEvent.click(screen.getByTestId('button-close-developer-credit'));
    act(() => { vi.advanceTimersByTime(420); });
    expect(screen.queryByTestId('dialog-developer-credit')).toBeNull();
  });

  it.each([
    ['en', en], ['de', de], ['fr', fr], ['es', es], ['it', italian], ['nl', nl],
    ['pt', pt], ['pl', pl], ['tr', tr], ['ar', ar], ['ur', ur], ['ru', ru],
    ['zh', zh], ['ja', ja], ['ko', ko],
  ])('has translated popup and accessible labels for %s', (_language, dictionary) => {
    expect(dictionary.developerCreditOpen).toBeTruthy();
    expect(dictionary.developerCreditHello).toBeTruthy();
    expect(dictionary.developerCreditArtworkAlt).toBeTruthy();
  });
});
