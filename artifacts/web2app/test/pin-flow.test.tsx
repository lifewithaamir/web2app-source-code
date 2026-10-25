import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';

const mocks = vi.hoisted(() => ({
  config: {
    brandName: 'WebToApp Cloud',
    slogan: 'Practical apps for the businesses behind the web.',
    downloadFeeUsd: 5,
    playStoreOfferUsd: 0,
    buildEstimateMinutes: 25,
    siteUrl: 'https://webtoappcloud.com',
    demoVideoTitle: 'A quick look at the build process',
    demoVideoEmbedUrl: null,
    googleTagId: null,
    activeAds: [],
    paymentMethods: [],
    contacts: [],
  },
  captcha: { id: 'mock-captcha', imageDataUrl: 'data:image/png;base64,AA==' },
  currentStatus: null as unknown,
  nextStatus: null as unknown,
  createRequest: vi.fn(),
  accessRequest: vi.fn(),
  downloadRequest: vi.fn(),
  clipboardWrite: vi.fn(),
}));

vi.mock('@workspace/api-client-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@workspace/api-client-react')>();

  return {
    ...actual,
    useGetPublicConfig: vi.fn(() => ({
      data: mocks.config,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    })),
    useCreateCaptcha: vi.fn(() => ({
      data: mocks.captcha,
      isPending: false,
      mutate: vi.fn(),
    })),
    useRequestUploadUrl: vi.fn(() => ({ mutateAsync: vi.fn() })),
    useRecordContactClick: vi.fn(() => ({ mutate: vi.fn() })),
    useCreateAppRequest: vi.fn(() => ({
      isPending: false,
      isError: false,
      reset: vi.fn(),
      mutate: (input: unknown, callbacks: { onSuccess: (response: unknown) => void }) => {
        mocks.createRequest(input);
        callbacks.onSuccess({
          pin: '482913',
          status: 'building',
          expiresAt: '2026-10-28T12:00:00.000Z',
        });
      },
    })),
    useAccessAppStatus: vi.fn(() => ({
      isPending: false,
      isError: false,
      reset: vi.fn(),
      mutate: (input: unknown, callbacks: { onSuccess: () => void }) => {
        mocks.accessRequest(input);
        mocks.currentStatus = mocks.nextStatus;
        callbacks.onSuccess();
      },
    })),
    useGetCurrentAppStatus: vi.fn(() => ({
      data: mocks.currentStatus,
      refetch: vi.fn(() => Promise.resolve({ data: mocks.currentStatus })),
    })),
    useDownloadCurrentApp: vi.fn(() => ({
      isFetching: false,
      isError: false,
      refetch: vi.fn(() => {
        mocks.downloadRequest();
        return Promise.resolve({ data: new Blob(['mock apk bytes']) });
      }),
    })),
  };
});

const readyUnlockedBuild = {
  pin: '482913',
  appName: 'Northside Bakery',
  websiteUrl: 'https://northside.example',
  status: 'ready',
  isUnlocked: true,
  createdAt: '2026-10-25T09:00:00.000Z',
  expiresAt: '2026-10-28T09:00:00.000Z',
};

let restoreClipboard: (() => void) | undefined;

function stubClipboardWriteText() {
  const originalDescriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: { writeText: mocks.clipboardWrite },
  });
  restoreClipboard = () => {
    if (originalDescriptor) {
      Object.defineProperty(navigator, 'clipboard', originalDescriptor);
    } else {
      Reflect.deleteProperty(navigator, 'clipboard');
    }
  };
}

function goTo(path: string) {
  window.history.replaceState({}, '', path);
}

beforeEach(() => {
  mocks.currentStatus = null;
  mocks.nextStatus = null;
  mocks.createRequest.mockClear();
  mocks.accessRequest.mockClear();
  mocks.downloadRequest.mockClear();
  mocks.clipboardWrite.mockResolvedValue(undefined);
  goTo('/create');
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  restoreClipboard?.();
  restoreClipboard = undefined;
  vi.restoreAllMocks();
});

describe('customer PIN return flow', () => {
  it('updates the live website preview from the typed URL and reflects the selected theme', async () => {
    vi.useFakeTimers();
    render(<App />);

    fireEvent.change(screen.getByTestId('input-website-url'), {
      target: { value: 'https://demo.example' },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    const iframe = screen.getByTestId('iframe-website-preview');
    expect(iframe.getAttribute('src')).toBe('https://demo.example/');
    expect(iframe.getAttribute('sandbox')).toContain('allow-same-origin');

    fireEvent.click(
      screen.getByTestId('option-theme-vibrant-purple').querySelector('input')!,
    );
    expect(screen.getByTestId('text-preview-theme-selection').textContent).toContain(
      'Vibrant Purple theme',
    );
    expect(
      screen.getByTestId('text-preview-theme').querySelector('i')?.getAttribute('style'),
    ).toContain('rgb(217, 70, 239)');
    expect(screen.getByTestId('preview-phone-frame').getAttribute('style')).toContain(
      'rgb(217, 70, 239)',
    );
  });

  it('keeps same-origin website previews sandboxed', async () => {
    vi.useFakeTimers();
    render(<App />);

    fireEvent.change(screen.getByTestId('input-website-url'), {
      target: { value: `${window.location.origin}/same-origin-demo` },
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });

    expect(screen.getByTestId('iframe-website-preview').getAttribute('sandbox')).not.toContain(
      'allow-same-origin',
    );
  });

  it('submits the selected theme and RTL language settings from the form', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      screen.getByTestId('option-theme-emerald-pro').querySelector('input')!,
    );
    await user.click(screen.getByTestId('language-option-ar').querySelector('input')!);
    await user.selectOptions(screen.getByTestId('select-default-language'), 'ar');
    expect(screen.getByTestId('text-preview-theme-selection').textContent).toContain(
      'Emerald Pro theme',
    );
    await user.type(screen.getByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await user.click(screen.getByTestId('button-submit-app'));

    expect(mocks.createRequest).toHaveBeenCalledWith({
      data: expect.objectContaining({
        themeColor: '#14532d',
        selectedLanguages: ['en', 'ar'],
        defaultLanguage: 'ar',
      }),
    });
  });

  it('shows a new PIN, copies it, and explains the typical build estimate', async () => {
    const user = userEvent.setup();
    stubClipboardWriteText();

    render(<App />);

    await user.type(screen.getByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await user.click(screen.getByTestId('button-submit-app'));

    expect((await screen.findByTestId('text-created-pin')).textContent).toContain('482913');
    expect(screen.getByTestId('notice-build-estimate').textContent).toContain(
      'Typical build time: about 25 minutes',
    );
    expect(screen.getByTestId('notice-build-estimate').textContent).toContain(
      'Actual GitHub queue and build times can vary',
    );
    expect(screen.getByTestId('notice-build-estimate').textContent).toContain(
      'this is not a guarantee.',
    );

    await user.click(screen.getByTestId('button-copy-pin'));
    expect(mocks.clipboardWrite).toHaveBeenCalledWith('482913');
    expect((await screen.findByTestId('button-copy-pin')).textContent).toContain('PIN copied');
    expect(mocks.createRequest).toHaveBeenCalledTimes(1);
  });

  it('shows a manual-save alert and keeps the PIN visible when clipboard access is denied', async () => {
    const user = userEvent.setup();
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    mocks.clipboardWrite.mockRejectedValueOnce(new Error('Clipboard permission denied'));
    stubClipboardWriteText();

    render(<App />);

    await user.type(screen.getByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await user.click(screen.getByTestId('button-submit-app'));

    const visiblePin = await screen.findByTestId('text-created-pin');
    expect(visiblePin.textContent).toBe('482913');

    await user.click(screen.getByTestId('button-copy-pin'));
    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        'Could not copy the PIN. Select and save it manually.',
      );
    });
    expect(mocks.clipboardWrite).toHaveBeenCalledWith('482913');
    expect(screen.getByTestId('text-created-pin').textContent).toBe('482913');
    expect(screen.getByTestId('button-copy-pin').textContent).toContain('Copy PIN');
  });

  it('shows the overdue message when a building request is past its estimate', async () => {
    mocks.nextStatus = {
      ...readyUnlockedBuild,
      status: 'building',
      isUnlocked: false,
      createdAt: '2026-01-01T09:00:00.000Z',
    };
    goTo('/status');
    render(<App />);

    await userEvent.type(screen.getByTestId('input-pin'), '482913');
    await userEvent.type(screen.getByTestId('input-status-captcha'), '1234');
    await userEvent.click(screen.getByTestId('button-access-status'));

    expect((await screen.findByTestId('text-status-app-name')).textContent).toContain(
      'Northside Bakery',
    );
    expect(screen.getByTestId('text-build-estimate').textContent).toContain(
      'This build is taking longer than the estimate',
    );
    expect(screen.getByTestId('text-build-estimate').textContent).toContain(
      'Your PIN remains valid for 73 hours; check again shortly.',
    );
    expect(mocks.accessRequest).toHaveBeenCalledWith({
      data: { pin: '482913', captchaId: 'mock-captcha', captchaAnswer: '1234' },
    });
  });

  it('accepts the saved PIN and reaches the ready, unlocked APK download state without downloading', async () => {
    mocks.nextStatus = readyUnlockedBuild;
    goTo('/status');
    render(<App />);

    fireEvent.change(screen.getByTestId('input-pin'), { target: { value: '482913' } });
    fireEvent.change(screen.getByTestId('input-status-captcha'), {
      target: { value: '1234' },
    });
    fireEvent.click(screen.getByTestId('button-access-status'));

    expect((await screen.findByTestId('status-build')).textContent).toContain('ready');
    expect(screen.getByTestId('status-build-result').textContent).toContain(
      'Your app is ready to download',
    );
    expect(screen.getByTestId('button-download-app').textContent).toContain('Download APK');
    expect(mocks.accessRequest).toHaveBeenCalledWith({
      data: { pin: '482913', captchaId: 'mock-captcha', captchaAnswer: '1234' },
    });
    expect(mocks.downloadRequest).not.toHaveBeenCalled();
  });
});
