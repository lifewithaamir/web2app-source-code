import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App, { AdminApp, PublicApp } from '../src/App';

const mocks = vi.hoisted(() => ({
  config: {
    brandName: 'WebToApp Cloud',
    slogan: 'Practical apps for the businesses behind the web.',
    downloadFeeUsd: 5,
    downloadFeeRequired: false,
    playStoreOfferUsd: 0,
    buildEstimateMinutes: 25,
    buildEstimateSampleCount: 0,
    buildEstimateSource: 'configured_fallback',
    siteUrl: 'https://webtoappcloud.com',
    demoVideoTitle: 'A quick look at the build process',
    demoVideoEmbedUrl: null,
    googleTagId: null,
    activeAds: [],
    paymentMethods: [],
    contacts: [] as { category: string; labelName: string; phoneNumber: string; messageTemplate: string }[],
  },
  adminContacts: [] as { id: number; category: string; labelName: string; phoneNumber: string; messageTemplate: string; isActive: boolean }[],
  configError: false,
  captcha: { id: 'mock-captcha', imageDataUrl: 'data:image/png;base64,AA==' },
  currentStatus: null as unknown,
  nextStatus: null as unknown,
  createResponse: null as unknown,
  adminAuthenticated: false,
  adminSessionError: null as unknown,
  adminLogoutError: null as unknown,
  adminLoginOptions: { totpEnabled: false, captchaRequired: true },
  adminLoginOptionsLoading: false,
  adminDashboardRefetch: vi.fn(),
  adminDashboardLoading: true,
  adminGitHubActionsCapacityResult: {
    includedMinutes: 2000,
    usedMinutes: 100,
    remainingMinutes: 1900,
    estimatedApkBuilds: 31,
    estimatedAabBuilds: 31,
    apkAverageMinutes: 60,
    aabAverageMinutes: 60,
    maxParallelBuilds: 2,
    source: 'repository_estimate',
    scope: 'repository',
    unlimited: false,
    note: 'Repository-only estimate.',
    billingUrl: 'https://github.com/settings/billing/usage',
    queuedBuilds: 0,
    waitingForRunner: 0,
    runningBuilds: 0,
  },
  updateGitHubActionsAllowance: vi.fn(),
  adminTotpEnabled: false,
  adminSiteSettings: {
    demoVideoTitle: 'A quick look at the build process',
    demoVideoUrl: null,
    playStoreOfferUsd: 0,
    downloadFeeRequired: false,
    appRequestLimitEnabled: true,
    appRequestLimitHours: 12,
    googleTagId: null,
  },
  adminAppsQueryArgs: [] as unknown[],
  adminAppsResult: { items: [], page: 1, pageSize: 10, total: 11 } as unknown,
  restartAdminBuild: vi.fn(),
  adminPlayStoreQueryArgs: [] as unknown[],
  adminPlayStoreResult: { items: [], page: 1, pageSize: 10, total: 0 } as unknown,
  adminSystemLogsQueryArgs: [] as unknown[],
  adminSystemLogsResult: { items: [], page: 1, pageSize: 20, total: 0 } as unknown,
  createRequest: vi.fn(),
  accessRequest: vi.fn(),
  logoutRequest: vi.fn(),
  downloadAvailabilityRequest: vi.fn(() => Promise.resolve({
    data: { available: true },
    error: null,
  })),
  currentStatusRefetch: vi.fn(() => Promise.resolve({ data: mocks.currentStatus })),
  adminLogin: vi.fn(),
  adminLogout: vi.fn(),
  redirectToAdminLogin: vi.fn(),
  checkRequestEligibility: vi.fn().mockResolvedValue({
    allowed: true,
    retryAfterSeconds: 0,
    retryAt: null,
    reason: null,
  }),
  checkPlayStorePackageName: vi.fn(),
  verifySavedSigningKey: vi.fn(),
  generatePlayStoreRequest: vi.fn(),
  requestSigningSourceUpload: vi.fn().mockResolvedValue({
    uploadUrl: '/test-signing-upload',
    objectKey: 'playstore/test-signing-source.zip',
  }),
  completeSigningSourceUpload: vi.fn().mockResolvedValue({ success: true }),
  updateContact: vi.fn(),
  updateSiteSettings: vi.fn(),
  downloadRequest: vi.fn(),
  uploadUrlRequest: vi.fn(),
  clipboardWrite: vi.fn(),
}));

async function chooseWebsiteFeatureChoices(
  user: ReturnType<typeof userEvent.setup>,
  pullToRefresh = true,
  backToTop = false,
) {
  await user.click(screen.getByTestId(`radio-pull-to-refresh-${pullToRefresh ? 'yes' : 'no'}`));
  await user.click(screen.getByTestId(`radio-back-to-top-${backToTop ? 'yes' : 'no'}`));
}

vi.mock('../src/lib/admin-session-navigation', () => ({
  redirectToAdminLogin: mocks.redirectToAdminLogin,
}));

vi.mock('@workspace/api-client-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@workspace/api-client-react')>();

  return {
    ...actual,
    useGetPublicConfig: vi.fn(() => ({
      data: mocks.configError ? undefined : mocks.config,
      isLoading: false,
      isError: mocks.configError,
      refetch: vi.fn(),
    })),
    useCheckAppRequestEligibility: vi.fn(() => ({
      isPending: false,
      mutateAsync: mocks.checkRequestEligibility,
    })),
    useGetAdminSession: vi.fn(() => ({
      data: mocks.adminAuthenticated
        ? { authenticated: true, username: 'admin', expiresAt: '2026-11-04T12:00:00.000Z' }
        : mocks.adminSessionError ? undefined : { authenticated: false, username: null },
      isLoading: false,
      isError: Boolean(mocks.adminSessionError),
      error: mocks.adminSessionError,
      refetch: vi.fn(),
    })),
    useListAdminApps: vi.fn((params: unknown) => {
      mocks.adminAppsQueryArgs.push(params);
      return { data: mocks.adminAppsResult, isLoading: false, isError: false, refetch: vi.fn() };
    }),
    useRestartAdminAppBuild: vi.fn(() => ({
      isPending: false,
      isError: false,
      error: null,
      reset: vi.fn(),
      mutate: (input: unknown, callbacks?: { onSuccess?: (result: unknown) => void }) => {
        mocks.restartAdminBuild(input);
        callbacks?.onSuccess?.({ success: true });
      },
    })),
    useGetAdminSiteSettings: vi.fn(() => ({
      data: mocks.adminSiteSettings,
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    })),
    useUpdateAdminSiteSettings: vi.fn(() => ({
      isPending: false,
      isError: false,
      mutate: (input: unknown, callbacks?: { onSuccess?: (data: unknown) => void }) => {
        mocks.updateSiteSettings(input);
        const data = (input as { data: typeof mocks.adminSiteSettings }).data;
        mocks.adminSiteSettings = { ...data };
        callbacks?.onSuccess?.(mocks.adminSiteSettings);
      },
    })),
    useListAdminPlayStoreRequests: vi.fn((params: unknown) => {
      mocks.adminPlayStoreQueryArgs.push(params);
      return {
        data: mocks.adminPlayStoreResult,
        isLoading: false,
        isError: false,
        isFetching: false,
        refetch: vi.fn(),
      };
    }),
    useCheckAdminPlayStorePackageName: vi.fn(() => ({
      isPending: false,
      mutateAsync: mocks.checkPlayStorePackageName,
    })),
    useVerifyAdminPlayStoreSigningKey: vi.fn(() => ({
      isPending: false,
      mutateAsync: mocks.verifySavedSigningKey,
    })),
    useGenerateAdminPlayStorePackage: vi.fn(() => ({
      isPending: false,
      isError: false,
      variables: null,
      mutateAsync: async (input: unknown) => {
        mocks.generatePlayStoreRequest(input);
      },
      mutate: (input: unknown, callbacks?: { onSuccess?: () => void }) => {
        mocks.generatePlayStoreRequest(input);
        callbacks?.onSuccess?.();
      },
    })),
    useRequestAdminPlayStoreSigningSourceUpload: vi.fn(() => ({
      isPending: false,
      mutateAsync: mocks.requestSigningSourceUpload,
    })),
    useCompleteAdminPlayStoreSigningSourceUpload: vi.fn(() => ({
      isPending: false,
      mutateAsync: mocks.completeSigningSourceUpload,
    })),
    useListAdminSystemLogs: vi.fn((params: unknown) => {
      mocks.adminSystemLogsQueryArgs.push(params);
      const page = (params as { page?: number }).page ?? 1;
      return {
        data: { ...(mocks.adminSystemLogsResult as object), page },
        isLoading: false,
        isError: false,
        refetch: vi.fn(),
      };
    }),
    useAdminLogin: vi.fn(() => ({
      isPending: false,
      isError: false,
      mutate: (input: unknown, callbacks?: { onSuccess?: (result: unknown) => void | Promise<void> }) => {
        mocks.adminLogin(input);
        mocks.adminAuthenticated = true;
        mocks.adminSessionError = null;
        void callbacks?.onSuccess?.({
          authenticated: true,
          username: 'admin',
          expiresAt: new Date('2026-11-04T12:00:00.000Z'),
        });
      },
      reset: vi.fn(),
    })),
    useAdminLogout: vi.fn(() => ({
      isPending: false,
      isError: Boolean(mocks.adminLogoutError),
      error: mocks.adminLogoutError,
      mutate: (_input: unknown, callbacks?: {
        onSuccess?: (response: { success: boolean }) => void;
        onError?: (error: unknown) => void;
      }) => {
        mocks.adminLogout();
        if (mocks.adminLogoutError) {
          if ((mocks.adminLogoutError as { status?: number }).status === 401) {
            mocks.adminAuthenticated = false;
          }
          callbacks?.onError?.(mocks.adminLogoutError);
          return;
        }
        mocks.adminAuthenticated = false;
        callbacks?.onSuccess?.({ success: true });
      },
      reset: vi.fn(),
    })),
    useGetAdminLoginOptions: vi.fn(() => ({
      data: mocks.adminLoginOptionsLoading ? undefined : mocks.adminLoginOptions,
      isLoading: mocks.adminLoginOptionsLoading,
      isFetching: mocks.adminLoginOptionsLoading,
      isError: false,
      refetch: vi.fn(async () => ({ data: mocks.adminLoginOptions })),
    })),
    useGetAdminDashboard: vi.fn(() => ({
      data: mocks.adminDashboardLoading ? undefined : {
        dailyVisitors: 1,
        returningVisitors: 0,
        totalApps: 0,
        buildsInProgress: 0,
        readyApps: 0,
        unlockedApps: 0,
        playStoreInquiries: 0,
        activity: [],
      },
      isLoading: mocks.adminDashboardLoading,
      isFetching: false,
      isError: false,
      refetch: mocks.adminDashboardRefetch,
    })),
    useGetAdminGitHubActionsCapacity: vi.fn(() => ({
      data: mocks.adminGitHubActionsCapacityResult,
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
    })),
    useUpdateAdminGitHubActionsCapacity: vi.fn(() => ({
      isPending: false,
      isError: false,
      isSuccess: false,
      reset: vi.fn(),
      mutate: (input: unknown, callbacks?: { onSuccess?: (data: unknown) => void }) => {
        mocks.updateGitHubActionsAllowance(input);
        const includedMinutes = (input as { data: { includedMinutes: number } }).data.includedMinutes;
        mocks.adminGitHubActionsCapacityResult = {
          ...mocks.adminGitHubActionsCapacityResult,
          includedMinutes,
          remainingMinutes: Math.max(0, includedMinutes - (mocks.adminGitHubActionsCapacityResult.usedMinutes ?? 0)),
        };
        callbacks?.onSuccess?.(mocks.adminGitHubActionsCapacityResult);
      },
    })),
    useGetAdminTotpSecurity: vi.fn(() => ({
      data: { enabled: mocks.adminTotpEnabled },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    })),
    useStartAdminTotpSetup: vi.fn(() => ({
      isPending: false,
      isError: false,
      error: null,
      mutate: vi.fn(),
    })),
    useEnableAdminTotp: vi.fn(() => ({
      isPending: false,
      isError: false,
      error: null,
      mutate: vi.fn(),
    })),
    useReplaceAdminTotp: vi.fn(() => ({
      isPending: false,
      isError: false,
      error: null,
      mutate: vi.fn(),
    })),
    useCreateCaptcha: vi.fn(() => ({
      data: mocks.captcha,
      isPending: false,
      mutate: vi.fn(),
      reset: vi.fn(),
    })),
    useRequestUploadUrl: vi.fn(() => ({ mutateAsync: mocks.uploadUrlRequest })),
    useRecordContactClick: vi.fn(() => ({ mutate: vi.fn() })),
    useListContacts: vi.fn(() => ({ data: mocks.adminContacts, isLoading: false, isError: false, refetch: vi.fn() })),
    useListPaymentMethods: vi.fn(() => ({ data: [], isLoading: false, isError: false, refetch: vi.fn() })),
    useCreatePaymentMethod: vi.fn(() => ({ isPending: false, isError: false, mutate: vi.fn() })),
    useUpdatePaymentMethod: vi.fn(() => ({ isPending: false, isError: false, mutate: vi.fn() })),
    useDeletePaymentMethod: vi.fn(() => ({ isPending: false, isError: false, mutate: vi.fn() })),
    useCreateContact: vi.fn(() => ({ isPending: false, isError: false, mutate: vi.fn() })),
    useUpdateContact: vi.fn(() => ({
      isPending: false,
      isError: false,
      mutate: (input: unknown, callbacks?: { onSuccess?: () => void }) => {
        mocks.updateContact(input);
        callbacks?.onSuccess?.();
      },
    })),
    useDeleteContact: vi.fn(() => ({ isPending: false, isError: false, mutate: vi.fn() })),
    useCreateAppRequest: vi.fn(() => ({
      isPending: false,
      isError: false,
      reset: vi.fn(),
      mutate: (input: unknown, callbacks: { onSuccess: (response: unknown) => void }) => {
        mocks.createRequest(input);
        callbacks.onSuccess(mocks.createResponse ?? {
          pin: '482913',
          status: 'queued',
          expiresAt: '2026-10-28T12:00:00.000Z',
          createdAt: '2026-10-28T11:00:00.000Z',
          estimatedReadyAt: '2026-10-28T11:50:00.000Z',
          queueNumber: 2,
          estimatedWaitMinutes: 50,
        });
      },
    })),
    useAccessAppStatus: vi.fn(() => ({
      isPending: false,
      isError: false,
      reset: vi.fn(),
      mutate: (input: unknown, callbacks: { onSuccess: (response?: unknown) => void }) => {
        mocks.accessRequest(input);
        mocks.currentStatus = mocks.nextStatus;
        callbacks.onSuccess(mocks.currentStatus);
      },
    })),
    useLogoutAppSession: vi.fn(() => ({
      isPending: false,
      mutate: (input: unknown) => mocks.logoutRequest(input),
    })),
    useCheckCurrentAppDownloadAvailability: vi.fn(() => ({
      data: { available: true },
      isFetching: false,
      refetch: () => mocks.downloadAvailabilityRequest(),
      reset: vi.fn(),
    })),
    useGetCurrentAppStatus: vi.fn(() => ({
      data: mocks.currentStatus,
      refetch: mocks.currentStatusRefetch,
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

vi.mock('../src/lib/device-fingerprint', () => ({
  createDeviceFingerprint: vi.fn().mockResolvedValue(undefined),
}));

const readyUnlockedBuild = {
  pin: '482913',
  appName: 'Northside Bakery',
  websiteUrl: 'https://northside.example',
  status: 'ready',
  isUnlocked: true,
  downloadCount: 2,
  createdAt: '2026-10-25T09:00:00.000Z',
  expiresAt: '2026-10-28T09:00:00.000Z',
};

let restoreClipboard: (() => void) | undefined;
let restoreObjectUrlMethods: (() => void) | undefined;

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

function stubLogoImagePreparation() {
  const createObjectUrlDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
  const revokeObjectUrlDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');
  let objectUrlCount = 0;
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    value: vi.fn(() => `blob:logo-preview-${++objectUrlCount}`),
  });
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    value: vi.fn(),
  });
  restoreObjectUrlMethods = () => {
    if (createObjectUrlDescriptor) {
      Object.defineProperty(URL, 'createObjectURL', createObjectUrlDescriptor);
    } else {
      Reflect.deleteProperty(URL, 'createObjectURL');
    }
    if (revokeObjectUrlDescriptor) {
      Object.defineProperty(URL, 'revokeObjectURL', revokeObjectUrlDescriptor);
    } else {
      Reflect.deleteProperty(URL, 'revokeObjectURL');
    }
  };
  vi.stubGlobal('Image', class {
    naturalWidth = 640;
    naturalHeight = 480;
    onload: (() => void) | null = null;
    set src(_value: string) {
      this.onload?.();
    }
  });
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    clearRect: vi.fn(),
    drawImage: vi.fn(),
  } as unknown as CanvasRenderingContext2D);
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((callback) => {
    callback(new Blob(['prepared logo'], { type: 'image/webp' }));
  });
}

beforeEach(() => {
  window.sessionStorage.clear();
  mocks.configError = false;
  mocks.config.downloadFeeUsd = 5;
  mocks.config.downloadFeeRequired = false;
  mocks.config.playStoreOfferUsd = 0;
  mocks.config.buildEstimateMinutes = 25;
  mocks.config.buildEstimateSampleCount = 0;
  mocks.config.buildEstimateSource = 'configured_fallback';
  mocks.config.activeAds = [];
  mocks.config.paymentMethods = [];
  mocks.config.contacts = [];
  mocks.adminContacts = [];
  mocks.currentStatus = null;
  mocks.nextStatus = null;
  mocks.createResponse = null;
  mocks.adminAuthenticated = false;
  mocks.adminSessionError = null;
  mocks.adminLogoutError = null;
  mocks.adminLogout.mockClear();
  mocks.redirectToAdminLogin.mockClear();
  mocks.adminDashboardRefetch.mockReset().mockResolvedValue({ isError: false });
  mocks.adminLoginOptions = { totpEnabled: false, captchaRequired: true };
  mocks.adminLoginOptionsLoading = false;
  mocks.adminDashboardLoading = true;
  mocks.adminGitHubActionsCapacityResult = {
    includedMinutes: 2000,
    usedMinutes: 100,
    remainingMinutes: 1900,
    estimatedApkBuilds: 31,
    estimatedAabBuilds: 31,
    apkAverageMinutes: 60,
    aabAverageMinutes: 60,
    maxParallelBuilds: 2,
    source: 'repository_estimate',
    scope: 'repository',
    unlimited: false,
    note: 'Repository-only estimate.',
    billingUrl: 'https://github.com/settings/billing/usage',
    queuedBuilds: 0,
    waitingForRunner: 0,
    runningBuilds: 0,
  };
  mocks.updateGitHubActionsAllowance.mockReset();
  mocks.adminTotpEnabled = false;
  mocks.adminSiteSettings = {
    demoVideoTitle: 'A quick look at the build process',
    demoVideoUrl: null,
    playStoreOfferUsd: 0,
    downloadFeeRequired: false,
    appRequestLimitEnabled: true,
    appRequestLimitHours: 12,
    googleTagId: null,
  };
  mocks.adminAppsQueryArgs.length = 0;
  mocks.adminAppsResult = { items: [], page: 1, pageSize: 10, total: 11 };
  mocks.adminPlayStoreQueryArgs.length = 0;
  mocks.adminPlayStoreResult = { items: [], page: 1, pageSize: 10, total: 0 };
  mocks.adminSystemLogsQueryArgs.length = 0;
  mocks.adminSystemLogsResult = { items: [], page: 1, pageSize: 20, total: 0 };
  mocks.createRequest.mockClear();
  mocks.checkRequestEligibility.mockReset();
  mocks.checkRequestEligibility.mockResolvedValue({
    allowed: true,
    retryAfterSeconds: 0,
    retryAt: null,
    reason: null,
  });
  mocks.accessRequest.mockClear();
  mocks.adminLogin.mockReset();
  mocks.generatePlayStoreRequest.mockClear();
  mocks.verifySavedSigningKey.mockReset().mockResolvedValue({ available: true });
  mocks.checkPlayStorePackageName.mockImplementation(
    async (input: { pin: string; data: { applicationId: string } }) => ({
      applicationId: input.data.applicationId,
      available: true,
      suggestedApplicationId: input.data.applicationId,
    }),
  );
  mocks.checkPlayStorePackageName.mockClear();
  mocks.updateContact.mockClear();
  mocks.updateSiteSettings.mockClear();
  mocks.downloadRequest.mockClear();
  mocks.currentStatusRefetch.mockClear();
  mocks.uploadUrlRequest.mockReset();
  mocks.clipboardWrite.mockResolvedValue(undefined);
  goTo('/create');
});

describe('app request cooldown', () => {
  it('shows the native PWA prompt and hides the install button after acceptance', async () => {
    goTo('/');
    render(<PublicApp />);
    const installButton = await screen.findByTestId('button-install-pwa');
    const prompt = vi.fn().mockResolvedValue(undefined);
    const installEvent = Object.assign(
      new Event('beforeinstallprompt', { cancelable: true }),
      {
        prompt,
        userChoice: Promise.resolve({ outcome: 'accepted' as const, platform: 'web' }),
      },
    );
    window.dispatchEvent(installEvent);
    expect(installEvent.defaultPrevented).toBe(true);

    fireEvent.click(installButton);
    await waitFor(() => expect(prompt).toHaveBeenCalledOnce());
    await waitFor(() => expect(screen.queryByTestId('button-install-pwa')).toBeNull());
  });

  it('shows branded manual installation instructions when no native prompt is available', async () => {
    goTo('/');
    render(<PublicApp />);
    fireEvent.click(await screen.findByTestId('button-install-pwa'));

    const dialog = await screen.findByTestId('dialog-pwa-install');
    expect(dialog.textContent).toContain('WebToApp Cloud');
    expect(dialog.textContent).toContain('Add WebToApp Cloud to your home screen');
    expect(screen.getByTestId('text-pwa-install-instructions').textContent).toBeTruthy();
  });

  it('hides the PWA install button when the website is running in standalone mode', async () => {
    const originalMatchMedia = Object.getOwnPropertyDescriptor(window, 'matchMedia');
    const mediaQuery = {
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: vi.fn(() => mediaQuery),
    });
    try {
      goTo('/');
      render(<PublicApp />);
      await screen.findByTestId('link-create-app');
      expect(screen.queryByTestId('button-install-pwa')).toBeNull();
    } finally {
      if (originalMatchMedia) {
        Object.defineProperty(window, 'matchMedia', originalMatchMedia);
      } else {
        Reflect.deleteProperty(window, 'matchMedia');
      }
    }
  });

  it('keeps the public and admin SPA entry points on their own route trees', async () => {
    goTo('/');
    const publicView = render(<PublicApp />);
    expect(await screen.findByTestId('link-create-app')).toBeTruthy();
    expect(screen.queryByTestId('input-admin-login-id')).toBeNull();
    publicView.unmount();

    goTo('/admin/login');
    render(<AdminApp />);
    expect(await screen.findByTestId('input-admin-login-id')).toBeTruthy();
    expect(screen.queryByTestId('button-install-pwa')).toBeNull();
  });

  it('checks the build limit before the homepage button opens the form', async () => {
    goTo('/');
    mocks.checkRequestEligibility.mockResolvedValueOnce({
      allowed: false,
      retryAfterSeconds: 12 * 60 * 60,
      retryAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
      reason: 'cooldown',
    });

    render(<App />);
    await userEvent.click(screen.getByTestId('link-create-app'));

    expect((await screen.findByTestId('link-create-app')).textContent).toMatch(/New build request in \d+h \d+m/);
    expect(screen.queryByTestId('form-create-app')).toBeNull();
    expect(mocks.createRequest).not.toHaveBeenCalled();
  });

  it('blocks a direct create-page visit before loading the CAPTCHA or form', async () => {
    goTo('/create');
    mocks.checkRequestEligibility.mockResolvedValueOnce({
      allowed: false,
      retryAfterSeconds: 12 * 60 * 60,
      retryAt: new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString(),
      reason: 'cooldown',
    });

    render(<App />);

    expect(await screen.findByTestId('request-cooldown')).toBeTruthy();
    expect(screen.queryByTestId('form-create-app')).toBeNull();
    expect(screen.getByText(/hashed device fingerprint/i)).toBeTruthy();
    expect(screen.getByText(/next app build request in about/i)).toBeTruthy();
  });

  it('saves the enabled state and selected cooldown duration from admin settings', async () => {
    goTo('/admin/video-settings');
    mocks.adminAuthenticated = true;
    render(<App />);

    const toggle = await screen.findByTestId('input-app-request-limit-enabled');
    await userEvent.click(toggle);
    fireEvent.change(screen.getByTestId('input-app-request-limit-hours'), {
      target: { value: '24' },
    });
    await userEvent.click(screen.getByTestId('button-save-video-settings'));

    await waitFor(() => expect(mocks.updateSiteSettings).toHaveBeenCalledWith({
      data: expect.objectContaining({
        appRequestLimitEnabled: false,
        appRequestLimitHours: 24,
      }),
    }));
  });
});

afterEach(() => {
  cleanup();
  delete window.WebToApp;
  vi.useRealTimers();
  restoreClipboard?.();
  restoreClipboard = undefined;
  restoreObjectUrlMethods?.();
  restoreObjectUrlMethods = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('public mobile navigation', () => {
  it('closes the menu when the user taps outside it', () => {
    render(<App />);

    const menuButton = screen.getByTestId('button-menu');
    fireEvent.click(menuButton);
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');

    fireEvent.pointerDown(document.body);
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
  });

  it('closes the menu after selecting a navigation link', () => {
    render(<App />);

    const menuButton = screen.getByTestId('button-menu');
    fireEvent.click(menuButton);
    fireEvent.click(screen.getByTestId('link-status'));

    expect(screen.getByTestId('button-menu').getAttribute('aria-expanded')).toBe('false');
  });

  it('scrolls to the How it works section when clicked from the home page', () => {
    goTo('/');
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(<App />);

    fireEvent.click(screen.getByTestId('link-how'));

    expect(window.location.hash).toBe('#how');
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth' }));
  });

  it('returns to the home page and scrolls to How it works from another public page', async () => {
    goTo('/status');
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(<App />);

    fireEvent.click(screen.getByTestId('link-how'));

    await waitFor(() => {
      expect(window.location.pathname).toBe('/');
      expect(window.location.hash).toBe('#how');
      expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ behavior: 'smooth' }));
    });
  });

  it('takes the header logo and product name back to the homepage', async () => {
    goTo('/status');
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(<App />);

    const brandLink = screen.getAllByTestId('link-brand')[0];
    expect(brandLink.getAttribute('href')).toBe('/');
    expect(brandLink.textContent).toContain('WebToApp');
    fireEvent.click(brandLink);

    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });
});

describe('customer PIN return flow', () => {
  it('requires an explicit yes or no for both website controls and submits those choices', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(await screen.findByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    expect((screen.getByTestId('radio-pull-to-refresh-yes') as HTMLInputElement).checked).toBe(false);
    expect((screen.getByTestId('radio-pull-to-refresh-no') as HTMLInputElement).checked).toBe(false);
    expect((screen.getByTestId('radio-back-to-top-yes') as HTMLInputElement).checked).toBe(false);
    expect((screen.getByTestId('radio-back-to-top-no') as HTMLInputElement).checked).toBe(false);

    await user.click(screen.getByTestId('button-submit-app'));
    expect(mocks.createRequest).not.toHaveBeenCalled();
    expect(screen.getByTestId('website-feature-error').textContent).toContain(
      'Choose Yes or No for both features before submitting.',
    );

    await chooseWebsiteFeatureChoices(user, true, false);
    await user.click(screen.getByTestId('button-submit-app'));
    await waitFor(() => expect(mocks.createRequest).toHaveBeenCalledWith({
      data: expect.objectContaining({
        enablePullToRefresh: true,
        enableBackToTop: false,
      }),
    }));
  });

  it('replaces the square-bracket PIN placeholder in the Play Store WhatsApp message', async () => {
    mocks.config.contacts = [{
      category: 'playstore_publishing',
      labelName: 'Play Store publishing',
      phoneNumber: '+1 555 123 4567',
      messageTemplate: 'Hello! My App PIN is: [Enter PIN]. Please share the details.',
    }];

    const user = userEvent.setup();
    render(<App />);

    await user.type(await screen.findByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'www.northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await chooseWebsiteFeatureChoices(user);
    await user.click(screen.getByTestId('button-submit-app'));

    expect(mocks.createRequest).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ websiteUrl: 'https://www.northside.example/' }),
    }));
    const contactLink = await screen.findByTestId('link-created-playstore-contact') as HTMLAnchorElement;
    const message = new URL(contactLink.href).searchParams.get('text');
    expect(message).toBe('Hello! My App PIN is: 482913. Please share the details.');
    expect(message).not.toContain('[Enter PIN]');
    expect(message).not.toContain('PIN: 482913');
  });

  it('submits a direct private IPv4 address as an HTTP WebView URL', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(await screen.findByTestId('input-app-name'), 'Local dashboard');
    await user.click(screen.getByTestId('radio-url-ip'));
    await user.type(screen.getByTestId('input-website-url'), '192.168.1.1');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await chooseWebsiteFeatureChoices(user);
    await user.click(screen.getByTestId('button-submit-app'));

    expect(mocks.createRequest).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ websiteUrl: 'http://192.168.1.1/' }),
    }));
  });

  it('automatically selects and preserves a manually entered HTTP scheme', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(await screen.findByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'http://www.northside.example/shop');
    expect((screen.getByTestId('radio-url-http') as HTMLInputElement).checked).toBe(true);
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await chooseWebsiteFeatureChoices(user);
    await user.click(screen.getByTestId('button-submit-app'));

    expect(mocks.createRequest).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ websiteUrl: 'http://www.northside.example/shop' }),
    }));
  });

  it('completes a plain website address when the URL field loses focus', async () => {
    const user = userEvent.setup();
    render(<App />);

    const urlInput = await screen.findByTestId('input-website-url');
    await user.type(await screen.findByTestId('input-app-name'), 'Northside Bakery');
    await user.type(urlInput, 'www.northside.example');
    await user.tab();

    expect((urlInput as HTMLInputElement).value).toBe('https://www.northside.example/');
  });

  it('shows configured ads on the homepage after substantial publisher content', () => {
    goTo('/');
    mocks.config.playStoreOfferUsd = 47.5;
    mocks.config.contacts = [{
      category: 'playstore_publishing',
      labelName: 'Play Store publishing',
      phoneNumber: '+1 555 123 4567',
      messageTemplate: 'I would like help publishing my app. My App PIN is [Enter PIN].',
    }] as never[];
    mocks.config.activeAds = [
      { id: 1, name: 'Header banner', placement: 'header', clientId: 'ca-pub-1234567890123456', slotId: '1111111111', format: 'auto', responsive: true },
      { id: 2, name: 'Sidebar unit', placement: 'sidebar', clientId: 'ca-pub-1234567890123456', slotId: '2222222222', format: 'auto', responsive: true },
      { id: 3, name: 'Content unit', placement: 'content', clientId: 'ca-pub-1234567890123456', slotId: '3333333333', format: 'auto', responsive: true },
      { id: 4, name: 'Footer unit', placement: 'footer', clientId: 'ca-pub-1234567890123456', slotId: '4444444444', format: 'auto', responsive: true },
    ] as unknown as typeof mocks.config.activeAds;
    render(<App />);

    expect(screen.getByTestId('playstore-promo')).toBeTruthy();
    expect(screen.getByTestId('text-playstore-offer-price').textContent).toBe('$47.50');
    const publishingLink = screen.getByTestId('link-playstore-inquiry') as HTMLAnchorElement;
    expect(publishingLink.textContent).toContain('Contact for publishing');
    expect(publishingLink.getAttribute('href')).toContain('wa.me/15551234567');
    const publishingMessage = new URL(publishingLink.href).searchParams.get('text') ?? '';
    expect(publishingMessage).toContain('I would like to learn more about Google Play publishing');
    expect(publishingMessage).not.toMatch(/PIN|\[Enter PIN\]/i);
    expect(publishingLink.querySelector('.whatsapp-mark')).toBeTruthy();
    expect(document.querySelector('.google-play-mark')).toBeTruthy();
    expect(document.querySelector('.ad-header ins')).toBeNull();
    expect(document.querySelector('.ad-sidebar ins')).toBeNull();
    expect(document.querySelector('.ad-content ins')).toBeTruthy();
    expect(document.querySelector('.ad-footer ins')).toBeTruthy();
  });

  it('does not render ads on the PIN-entry utility page', () => {
    goTo('/status');
    mocks.config.activeAds = [
      { id: 1, name: 'Header banner', placement: 'header', clientId: 'ca-pub-1234567890123456', slotId: '1111111111', format: 'auto', responsive: true },
      { id: 2, name: 'Content unit', placement: 'content', clientId: 'ca-pub-1234567890123456', slotId: '3333333333', format: 'auto', responsive: true },
      { id: 3, name: 'Footer unit', placement: 'footer', clientId: 'ca-pub-1234567890123456', slotId: '4444444444', format: 'auto', responsive: true },
    ] as unknown as typeof mocks.config.activeAds;
    render(<App />);

    expect(document.querySelector('.ad-header ins')).toBeNull();
    expect(document.querySelector('.ad-content ins')).toBeNull();
    expect(document.querySelector('.ad-footer ins')).toBeNull();
  });

  it('does not render ads on the build request form', () => {
    goTo('/create');
    mocks.config.activeAds = [
      { id: 1, name: 'Header banner', placement: 'header', clientId: 'ca-pub-1234567890123456', slotId: '1111111111', format: 'auto', responsive: true },
      { id: 2, name: 'Content unit', placement: 'content', clientId: 'ca-pub-1234567890123456', slotId: '3333333333', format: 'auto', responsive: true },
      { id: 3, name: 'Footer unit', placement: 'footer', clientId: 'ca-pub-1234567890123456', slotId: '4444444444', format: 'auto', responsive: true },
    ] as unknown as typeof mocks.config.activeAds;
    render(<App />);

    expect(document.querySelector('.ad-header ins')).toBeNull();
    expect(document.querySelector('.ad-content ins')).toBeNull();
    expect(document.querySelector('.ad-footer ins')).toBeNull();
  });

  it('renders a clear public footer with navigation and no admin link', () => {
    goTo('/');
    render(<App />);

    expect(screen.getByTestId('sticky-public-header').classList.contains('public-header-sticky')).toBe(true);
    expect(screen.getByTestId('footer-public')).toBeTruthy();
    expect(screen.getByTestId('link-footer-how').getAttribute('href')).toBe('/#how');
    expect(screen.getByTestId('link-footer-start').getAttribute('href')).toBe('/create');
    expect(screen.getByTestId('link-footer-status').getAttribute('href')).toBe('/status');
    expect(screen.getByTestId('link-footer-about').getAttribute('href')).toBe('/about');
    expect(screen.getByTestId('link-footer-privacy').getAttribute('href')).toBe('/privacy-policy');
    expect(screen.getByTestId('link-footer-terms').getAttribute('href')).toBe('/terms');
    expect(screen.queryByTestId('link-footer-admin')).toBeNull();
  });

  it('renders the full About page inside the public app router', async () => {
    goTo('/about');
    render(<App />);

    expect(await screen.findByRole('heading', { name: /A simpler way to bring your website to Android/i })).toBeTruthy();
    expect(screen.getByText(/Your website remains the experience inside the app/i)).toBeTruthy();
  });

  it('keeps a visible tutorial title and direct link when a video embed is configured', () => {
    goTo('/');
    mocks.config.demoVideoEmbedUrl = 'https://www.youtube-nocookie.com/embed/tutorial-id';
    mocks.config.demoVideoTitle = 'How the build works';
    render(<App />);

    expect(screen.getByText('VIDEO WALKTHROUGH')).toBeTruthy();
    const tutorialLink = screen.getByRole('link', { name: /Open tutorial/i }) as HTMLAnchorElement;
    expect(tutorialLink.href).toBe(mocks.config.demoVideoEmbedUrl);
  });

  it('uses the configured homepage inquiry message without requiring an app PIN', () => {
    mocks.config.contacts = [{
      category: 'general_inquiry',
      labelName: 'Ask a question',
      phoneNumber: '+1 555 123 4567',
      messageTemplate: 'Hello! I have a general question about WebToApp Cloud.',
    }];
    render(<App />);

    const link = screen.getByTestId('link-support-contact-0') as HTMLAnchorElement;
    const message = new URL(link.href).searchParams.get('text') ?? '';
    expect(message).toBe('Hello! I have a general question about WebToApp Cloud.');
    expect(message).not.toMatch(/PIN|\[Enter PIN\]/i);
  });

  it('falls back to a PIN-free homepage question when no general contact exists', () => {
    mocks.config.contacts = [{
      category: 'playstore_publishing',
      labelName: 'Play Store publishing',
      phoneNumber: '+1 555 123 4567',
      messageTemplate: 'I need help. My App PIN is [Enter PIN].',
    }];
    render(<App />);

    const link = screen.getByTestId('link-support-contact-0') as HTMLAnchorElement;
    const message = new URL(link.href).searchParams.get('text') ?? '';
    expect(link.textContent).toContain('Ask a question');
    expect(message).toBe('Hello! I have a question about WebToApp Cloud. Please share more information.');
    expect(message).not.toMatch(/PIN|\[Enter PIN\]/i);
  });

  it('lets admins toggle a general inquiry contact and add PIN-free templates', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminContacts = [{
      id: 19,
      category: 'general_inquiry',
      labelName: 'Homepage questions',
      phoneNumber: '+1 555 123 4567',
      messageTemplate: 'Hello! I have a question about WebToApp Cloud.',
      isActive: true,
    }];
    goTo('/admin/settings');
    render(<App />);

    expect(screen.getByText(/Homepage inquiries · Active/)).toBeTruthy();
    await userEvent.click(screen.getByTestId('button-toggle-contact-19'));
    expect(mocks.updateContact).toHaveBeenCalledWith({
      id: 19,
      data: {
        category: 'general_inquiry',
        labelName: 'Homepage questions',
        phoneNumber: '+1 555 123 4567',
        messageTemplate: 'Hello! I have a question about WebToApp Cloud.',
        isActive: false,
      },
    });

    await userEvent.click(screen.getByTestId('button-add-contact'));
    expect((screen.getByTestId('select-contact-category') as HTMLSelectElement).value).toBe('general_inquiry');
    expect(screen.getByTestId('contact-template-hint').textContent).toContain('Do not include a PIN placeholder');
  });

  it('uploads the selected logo without CAPTCHA and keeps CAPTCHA on app submission', async () => {
    const user = userEvent.setup();
    stubLogoImagePreparation();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }));
    mocks.uploadUrlRequest.mockResolvedValue({
      uploadUrl: 'https://storage.example/upload',
      objectKey: '/objects/northside-logo.webp',
      publicUrl: 'https://storage.example/northside-logo.webp',
    });

    render(<App />);
    await user.upload(
      await screen.findByTestId('input-logo-file'),
      new File(['source image'], 'northside.png', { type: 'image/png' }),
    );
    await screen.findByText('Logo selected · 1:1');
    expect(mocks.uploadUrlRequest).not.toHaveBeenCalled();
    expect(screen.getByTestId('img-upload-logo-thumbnail').getAttribute('data-logo-ratio')).toBe('1:1');
    expect(screen.getByTestId('logo-selected-preview')).toBeTruthy();
    expect((screen.getByTestId('img-upload-logo-thumbnail').parentElement as HTMLElement).style.width).toBe('112px');
    expect((screen.getByTestId('img-upload-logo-thumbnail').parentElement as HTMLElement).style.height).toBe('112px');

    const logoInput=await screen.findByTestId('input-logo-file') as HTMLInputElement;
    const inputClick=vi.spyOn(logoInput,'click');
    await user.click(screen.getByTestId('button-change-logo'));
    expect(inputClick).toHaveBeenCalled();
    await user.upload(
      logoInput,
      new File(['replacement image'], 'replacement.png', { type: 'image/png' }),
    );
    await screen.findByText('Logo selected · 1:1');
    await user.click(screen.getByTestId('button-remove-logo'));
    expect(screen.queryByTestId('img-upload-logo-thumbnail')).toBeNull();
    expect(screen.queryByTestId('button-remove-logo')).toBeNull();

    await user.upload(
      logoInput,
      new File(['final source image'], 'northside.png', { type: 'image/png' }),
    );
    await screen.findByText('Logo selected · 1:1');
    await user.selectOptions(screen.getByTestId('select-logo-ratio'),'16:9');
    await waitFor(() => {
      expect(screen.getByTestId('img-upload-logo-thumbnail').getAttribute('data-logo-ratio')).toBe('16:9');
    });
    expect((screen.getByTestId('img-upload-logo-thumbnail').parentElement as HTMLElement).style.width).toBe('112px');
    expect((screen.getByTestId('img-upload-logo-thumbnail').parentElement as HTMLElement).style.height).toBe('63px');

    await user.type(await screen.findByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await chooseWebsiteFeatureChoices(user);
    await user.click(screen.getByTestId('button-submit-app'));

    await waitFor(() => {
      expect(mocks.uploadUrlRequest).toHaveBeenCalledWith({
        data: expect.objectContaining({
          fileName: 'northside-16x9.webp',
          contentType: 'image/webp',
          purpose: 'app_logo',
        }),
      });
    });
    expect(mocks.uploadUrlRequest.mock.calls[0][0].data).not.toHaveProperty('captchaId');
    expect(mocks.uploadUrlRequest.mock.calls[0][0].data).not.toHaveProperty('captchaAnswer');
    expect(mocks.createRequest).toHaveBeenCalledWith({
      data: expect.objectContaining({
        logoObjectKey: '/objects/northside-logo.webp',
        captchaId: 'mock-captcha',
        captchaAnswer: '1234',
      }),
    });
  });

  it('shows upload errors and does not submit an unbranded request', async () => {
    const user = userEvent.setup();
    stubLogoImagePreparation();
    mocks.uploadUrlRequest.mockRejectedValueOnce(new Error('Upload URL is unavailable.'));

    render(<App />);
    await user.upload(
      await screen.findByTestId('input-logo-file'),
      new File(['source image'], 'northside.png', { type: 'image/png' }),
    );
    await screen.findByText('Logo selected · 1:1');
    await user.type(await screen.findByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await chooseWebsiteFeatureChoices(user);
    await user.click(screen.getByTestId('button-submit-app'));

    expect((await screen.findByTestId('error-logo-upload')).textContent).toContain(
      'Upload URL is unavailable.',
    );
    expect(mocks.createRequest).not.toHaveBeenCalled();
    expect(screen.queryByTestId('text-created-pin')).toBeNull();
  });

  it('keeps the request unsubmitted when storage rejects the logo bytes', async () => {
    const user = userEvent.setup();
    stubLogoImagePreparation();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    mocks.uploadUrlRequest.mockResolvedValue({
      uploadUrl: 'https://storage.example/upload',
      objectKey: '/objects/northside-logo.webp',
      publicUrl: 'https://storage.example/northside-logo.webp',
    });

    render(<App />);
    await user.upload(
      await screen.findByTestId('input-logo-file'),
      new File(['source image'], 'northside.png', { type: 'image/png' }),
    );
    await screen.findByText('Logo selected · 1:1');
    await user.type(await screen.findByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await chooseWebsiteFeatureChoices(user);
    await user.click(screen.getByTestId('button-submit-app'));

    expect((await screen.findByTestId('error-logo-upload')).textContent).toContain(
      "We couldn't upload your logo. Your app request hasn't been sent; please try again.",
    );
    expect(mocks.createRequest).not.toHaveBeenCalled();
    expect(screen.queryByTestId('text-created-pin')).toBeNull();
  });

  it('removes the fee disclosure and lets the request proceed if public configuration is unavailable', async () => {
    mocks.configError = true;
    render(<App />);

    expect(screen.queryByTestId('notice-fee-disclosure')).toBeNull();
    expect(screen.queryByText(/Loading current fee details/)).toBeNull();
    expect(screen.queryByText(/Could not load current pricing/)).toBeNull();
    expect((await screen.findByTestId('button-submit-app')).hasAttribute('disabled')).toBe(false);
  });

  it('submits the selected theme and fixed English wrapper settings', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(
      (await screen.findByTestId('option-theme-emerald-pro')).querySelector('input')!,
    );
    expect(screen.queryByTestId('language-option-ar')).toBeNull();
    expect(screen.queryByTestId('select-default-language')).toBeNull();
    expect(screen.getByTestId('option-theme-emerald-pro').classList.contains('selected')).toBe(true);
    expect(screen.getByTestId('theme-live-preview').getAttribute('data-theme-id')).toBe('emerald-pro');
    expect(screen.getByTestId('theme-live-preview').textContent).toContain('Emerald Pro');
    expect(screen.getByText('Theme preview')).toBeTruthy();
    expect(screen.getByText(/selected theme looks on the app screen/)).toBeTruthy();
    expect(screen.getByTestId('theme-phone-screen').getAttribute('data-theme-id')).toBe('emerald-pro');
    await user.click(screen.getByTestId('button-preview-splash'));
    expect(screen.getByTestId('theme-phone-screen').getAttribute('data-preview-mode')).toBe('splash');
    await user.type(await screen.findByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await chooseWebsiteFeatureChoices(user);
    await user.click(screen.getByTestId('button-submit-app'));

    expect(mocks.createRequest).toHaveBeenCalledWith({
      data: expect.objectContaining({
        themeColor: '#14532d',
        selectedLanguages: ['en'],
        defaultLanguage: 'en',
      }),
    });
  });

  it('shows the PIN, queue number, and a queue-based estimated wait', async () => {
    const user = userEvent.setup();
    stubClipboardWriteText();
    mocks.config.buildEstimateSampleCount = 3;
    mocks.config.buildEstimateSource = 'recent_successes';

    render(<App />);

    await user.type(await screen.findByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await chooseWebsiteFeatureChoices(user);
    await user.click(screen.getByTestId('button-submit-app'));

    expect((await screen.findByTestId('text-created-pin')).textContent).toContain('482913');
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Your app is in the queue.');
    expect(screen.getByTestId('notice-build-estimate').textContent).toContain('QUEUE');
    expect(screen.getByTestId('notice-build-estimate').textContent).toContain('#2');
    expect(screen.getByTestId('notice-build-estimate').textContent).toContain(
      'Estimated wait: ~50 min',
    );
    expect(screen.getByTestId('notice-build-estimate').textContent).toContain(
      'Based on 3 recent builds',
    );
    expect(screen.getByTestId('notice-build-estimate').textContent).toContain('Estimate includes the current queue');
    expect(screen.getByTestId('created-build-progress')).toBeTruthy();
    expect(screen.getByTestId('apk-activity-animation')).toBeTruthy();
    expect(screen.getByTestId('notice-build-estimate').querySelector('small')).toBeNull();
    expect(screen.getByTestId('link-view-status').textContent).toContain('Track build');

    await user.click(screen.getByTestId('button-copy-pin'));
    expect(mocks.clipboardWrite).toHaveBeenCalledWith('482913');
    expect((await screen.findByTestId('button-copy-pin')).textContent).toContain('PIN copied');
    expect(mocks.createRequest).toHaveBeenCalledTimes(1);
  });

  it('shows a short build-time estimate when the live build has no ETA', async () => {
    const user = userEvent.setup();
    mocks.config.buildEstimateMinutes = 3;
    mocks.config.buildEstimateSampleCount = 5;
    mocks.config.buildEstimateSource = 'recent_successes';
    mocks.createResponse = {
      pin: '482913',
      status: 'queued',
      expiresAt: '2026-10-28T12:00:00.000Z',
      createdAt: '2026-10-28T11:00:00.000Z',
      estimatedReadyAt: null,
      queueNumber: null,
      estimatedWaitMinutes: null,
    };
    mocks.currentStatus = {
      status: 'building',
      estimatedReadyAt: null,
      estimatedWaitMinutes: null,
      githubBuildStartedAt: null,
      githubProgress: {
        runStatus: 'in_progress',
        completedSteps: 8,
        totalSteps: 25,
        currentStep: 'Set up Java',
      },
    };

    render(<App />);
    await user.type(await screen.findByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await chooseWebsiteFeatureChoices(user);
    await user.click(screen.getByTestId('button-submit-app'));

    expect(await screen.findByRole('heading', { level: 1 })).toBeTruthy();
    expect(screen.getByTestId('notice-build-estimate').textContent).toContain('Typical build: about 3 min');
    expect(screen.getByTestId('created-build-progress').textContent).toContain('Live build progress');
    expect(screen.getByTestId('created-build-progress').textContent).not.toContain('GitHub');
    expect(document.querySelector('.success-page-wrap')).toBeTruthy();
  });

  it('automatically opens the PIN download page after the live build becomes ready', async () => {
    const user = userEvent.setup();
    mocks.currentStatus = readyUnlockedBuild;
    goTo('/create');
    render(<App />);

    await user.type(await screen.findByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await chooseWebsiteFeatureChoices(user);
    await user.click(screen.getByTestId('button-submit-app'));

    expect(await screen.findByTestId('button-download-app')).toBeTruthy();
    expect(screen.getByTestId('text-status-app-name').textContent).toContain('Northside Bakery');
    expect(window.sessionStorage.getItem('webtoapp:auto-open-current-build')).toBeNull();
  });

  it('keeps the form visible and shows progress while rechecking request eligibility', async () => {
    const user = userEvent.setup();
    render(<App />);
    const form = await screen.findByTestId('form-create-app');
    await user.type(screen.getByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');

    const allowed = {
      allowed: true,
      retryAfterSeconds: 0,
      retryAt: null,
      reason: null,
    };
    let resolveAvailability!: (value: typeof allowed) => void;
    mocks.checkRequestEligibility.mockImplementationOnce(
      () => new Promise((resolve) => { resolveAvailability = resolve; }),
    );
    await chooseWebsiteFeatureChoices(user);
    await user.click(screen.getByTestId('button-submit-app'));

    expect(screen.getByTestId('form-create-app')).toBe(form);
    expect(screen.queryByTestId('request-availability-loading')).toBeNull();
    const submitButton = screen.getByTestId('button-submit-app');
    expect((submitButton as HTMLButtonElement).disabled).toBe(true);
    expect(submitButton.getAttribute('aria-busy')).toBe('true');
    expect(submitButton.textContent).toContain('Checking');
    expect(submitButton.querySelector('.spin')).toBeTruthy();
    expect(mocks.createRequest).not.toHaveBeenCalled();

    await act(async () => {
      resolveAvailability(allowed);
    });

    expect(await screen.findByTestId('text-created-pin')).toBeTruthy();
    expect(mocks.createRequest).toHaveBeenCalledTimes(1);
  });

  it('shows a manual-save alert and keeps the PIN visible when clipboard access is denied', async () => {
    const user = userEvent.setup();
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {});
    mocks.clipboardWrite.mockRejectedValueOnce(new Error('Clipboard permission denied'));
    stubClipboardWriteText();

    render(<App />);

    await user.type(await screen.findByTestId('input-app-name'), 'Northside Bakery');
    await user.type(screen.getByTestId('input-website-url'), 'https://northside.example');
    await user.type(screen.getByTestId('input-captcha-answer'), '1234');
    await chooseWebsiteFeatureChoices(user);
    await user.click(screen.getByTestId('button-submit-app'));

    const visiblePin = await screen.findByTestId('text-created-pin');
    expect(visiblePin.textContent).toBe('482913');

    await user.click(screen.getByTestId('button-copy-pin'));
    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledWith(
        'Copy failed. Save the PIN manually.',
      );
    });
    expect(mocks.clipboardWrite).toHaveBeenCalledWith('482913');
    expect(screen.getByTestId('text-created-pin').textContent).toBe('482913');
    expect(screen.getByTestId('button-copy-pin').textContent).toContain('Copy PIN');
  });

  it('shows the overdue message when a building request is past its estimate', async () => {
    mocks.config.buildEstimateMinutes = 3;
    mocks.nextStatus = {
      ...readyUnlockedBuild,
      status: 'building',
      isUnlocked: false,
      createdAt: '2026-01-01T09:00:00.000Z',
      githubBuildStartedAt: new Date(Date.now() - 4 * 60_000).toISOString(),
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
      'Still building · estimate passed.',
    );
    expect(screen.getByTestId('text-build-estimate').textContent).toContain(
      'Build is active. Check again soon.',
    );
    expect(mocks.accessRequest).toHaveBeenCalledWith({
      data: { pin: '482913', captchaId: 'mock-captcha', captchaAnswer: '1234' },
    });
  });

  it('calculates the in-progress ETA from build start and hides queue position', async () => {
    mocks.config.buildEstimateMinutes = 3;
    const createdAt = new Date(Date.now() - 10_000).toISOString();
    const buildStartedAt = new Date(Date.now() - 30_000).toISOString();
    const expectedReadyAt = new Date(Date.parse(buildStartedAt) + 3 * 60_000);
    const expectedTime = expectedReadyAt.toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
    });
    mocks.nextStatus = {
      ...readyUnlockedBuild,
      status: 'building',
      isUnlocked: false,
      createdAt,
      githubBuildStartedAt: buildStartedAt,
    };
    goTo('/status');
    render(<App />);

    fireEvent.change(screen.getByTestId('input-pin'), { target: { value: '482913' } });
    fireEvent.change(screen.getByTestId('input-status-captcha'), { target: { value: '1234' } });
    fireEvent.click(screen.getByTestId('button-access-status'));

    const estimate = await screen.findByTestId('text-build-estimate');
    expect(estimate.textContent).toContain(`Estimated ready around ${expectedTime}`);
    expect(estimate.textContent).toContain('Queue and build times can change.');
    expect(estimate.textContent).not.toContain('Queue position');
    expect(screen.getByTestId('apk-activity-animation').textContent).toContain(
      'Preparing your APK',
    );
    expect(screen.getByTestId('apk-activity-progress').getAttribute('aria-valuetext')).toContain(
      '% estimated',
    );
  });

  it('shows a duration estimate when no build start time is available', async () => {
    mocks.config.buildEstimateMinutes = 3;
    mocks.nextStatus = {
      ...readyUnlockedBuild,
      status: 'building',
      isUnlocked: false,
      githubBuildStartedAt: null,
      estimatedReadyAt: null,
      estimatedWaitMinutes: null,
    };
    goTo('/status');
    render(<App />);

    fireEvent.change(screen.getByTestId('input-pin'), { target: { value: '482913' } });
    fireEvent.change(screen.getByTestId('input-status-captcha'), { target: { value: '1234' } });
    fireEvent.click(screen.getByTestId('button-access-status'));

    const estimate = await screen.findByTestId('text-build-estimate');
    expect(estimate.textContent).toContain('Build in progress');
    expect(estimate.textContent).toContain('Typical build time: about 3 min');
    expect(estimate.textContent).not.toContain('Estimated ready around');
  });

  it('explains the maintenance fee and opens the configured WhatsApp unlock contact', async () => {
    mocks.config.downloadFeeRequired = true;
    mocks.config.paymentMethods = [{
      currencyName: 'Mobile wallet',
      extraDetails: 'Send the fee using this account.',
      qrUrl: null,
    }];
    mocks.config.contacts = [{
      category: 'unlock_download',
      labelName: 'Download support',
      phoneNumber: '+1 (555) 123-4567',
      messageTemplate: 'Hi, help me unlock {APP_NAME}; My 6-character App PIN is: [Enter PIN].',
    }];
    mocks.nextStatus = { ...readyUnlockedBuild, isUnlocked: false };
    goTo('/status');
    render(<App />);

    await userEvent.type(screen.getByTestId('input-pin'), '482913');
    await userEvent.type(screen.getByTestId('input-status-captcha'), '1234');
    await userEvent.click(screen.getByTestId('button-access-status'));

    const notice = await screen.findByTestId('notice-download-fee');
    expect(notice.textContent).toContain('$5.00');
    expect(notice.textContent).toContain('server maintenance');
    expect(notice.textContent).toContain('cloud hosting');
    expect(notice.textContent).toContain('final APK');
    expect(await screen.findByTestId('section-payment-instructions')).toBeTruthy();
    expect(screen.getByTestId('public-payment-method-0').textContent).toContain('Mobile wallet');

    const whatsapp = screen.getByTestId('link-unlock-contact-0') as HTMLAnchorElement;
    const whatsappUrl = new URL(whatsapp.href);
    expect(whatsappUrl.host).toBe('wa.me');
    expect(whatsappUrl.pathname).toBe('/15551234567');
    expect(whatsappUrl.searchParams.get('text')).toBe(
      'Hi, help me unlock Northside Bakery; My 6-character App PIN is: 482913.',
    );
  });

  it('keeps a ready download free by default and leaves the Play Store offer visible', async () => {
    mocks.config.downloadFeeRequired = false;
    mocks.config.paymentMethods = [{
      currencyName: 'Mobile wallet',
      extraDetails: 'This should stay hidden while downloads are globally unlocked.',
      qrUrl: null,
    }];
    mocks.config.contacts = [{
      category: 'unlock_download',
      labelName: 'Download support',
      phoneNumber: '+1 555 123 4567',
      messageTemplate: 'Help with [Enter PIN].',
    }];
    mocks.nextStatus = readyUnlockedBuild;
    goTo('/status');
    render(<App />);

    fireEvent.change(screen.getByTestId('input-pin'), { target: { value: '482913' } });
    fireEvent.change(screen.getByTestId('input-status-captcha'), {
      target: { value: '1234' },
    });
    fireEvent.click(screen.getByTestId('button-access-status'));

    expect(await screen.findByTestId('button-download-app')).toBeTruthy();
    expect(screen.getByTestId('notice-download-fee').textContent).toContain('No payment is required');
    expect(screen.queryByTestId('section-payment-instructions')).toBeNull();
    expect(screen.queryByTestId('link-unlock-contact-0')).toBeNull();
    expect(screen.getByTestId('section-playstore-offer')).toBeTruthy();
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
    expect(screen.getByTestId('img-status-brand-logo').getAttribute('src')).toContain('webtoapp-cloud-mark.png');
    expect(screen.getByTestId('text-download-count').textContent).toContain('2');
    expect(screen.getByTestId('status-build-result').textContent).toContain(
      'Your app is ready to download',
    );
    expect(screen.getByTestId('notice-download-retention').textContent).toContain(
      'expire 2 hours after your most recent successful download',
    );
    const downloadLink = screen.getByTestId('button-download-app') as HTMLAnchorElement;
    expect(downloadLink.textContent).toContain('Download APK');
    expect(downloadLink.tagName).toBe('A');
    expect(downloadLink.getAttribute('href')).toBe('/api/apps/current/download');
    expect(mocks.accessRequest).toHaveBeenCalledWith({
      data: { pin: '482913', captchaId: 'mock-captcha', captchaAnswer: '1234' },
    });
    expect(mocks.downloadRequest).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(document.title).toBe('Download App #482913 — WebToApp Cloud');
    });
    const previousLogoutCalls = mocks.logoutRequest.mock.calls.length;
    fireEvent.click(screen.getByTestId('button-check-another'));
    expect(await screen.findByTestId('form-status-access')).toBeTruthy();
    expect(mocks.logoutRequest.mock.calls.length).toBe(previousLogoutCalls + 1);
    expect((screen.getByTestId('input-pin') as HTMLInputElement).value).toBe('');
  });

  it('uses Android DownloadManager bridge for the generated APK download', async () => {
    mocks.nextStatus = readyUnlockedBuild;
    const downloadFile = vi.fn();
    window.WebToApp = { downloadFile };
    goTo('/status');
    render(<App />);

    fireEvent.change(screen.getByTestId('input-pin'), { target: { value: '482913' } });
    fireEvent.change(screen.getByTestId('input-status-captcha'), {
      target: { value: '1234' },
    });
    fireEvent.click(screen.getByTestId('button-access-status'));
    expect(await screen.findByTestId('button-download-app')).toBeTruthy();
    fireEvent.click(screen.getByTestId('button-download-app'));

    await waitFor(() => {
      expect(downloadFile).toHaveBeenCalledWith(
        expect.stringContaining('/api/apps/current/download'),
        'Northside_Bakery.apk',
        'application/vnd.android.package-archive',
      );
    });
    expect(await screen.findByText(/Android is preparing your APK download/)).toBeTruthy();
    delete window.WebToApp;
  });

  it('refreshes an open status page on focus when download access changes', async () => {
    mocks.nextStatus = readyUnlockedBuild;
    goTo('/status');
    const { rerender } = render(<App />);

    fireEvent.change(screen.getByTestId('input-pin'), { target: { value: '482913' } });
    fireEvent.change(screen.getByTestId('input-status-captcha'), {
      target: { value: '1234' },
    });
    fireEvent.click(screen.getByTestId('button-access-status'));
    expect(await screen.findByTestId('button-download-app')).toBeTruthy();

    mocks.currentStatus = { ...readyUnlockedBuild, isUnlocked: false };
    mocks.config.downloadFeeRequired = true;
    mocks.config.paymentMethods = [{
      currencyName: 'Mobile wallet',
      extraDetails: 'Send the fee using this account.',
      qrUrl: null,
    }];
    fireEvent.focus(window);

    await waitFor(() => expect(mocks.currentStatusRefetch).toHaveBeenCalled());
    rerender(<App />);
    expect(screen.queryByTestId('button-download-app')).toBeNull();
    expect(screen.getByTestId('section-payment-instructions')).toBeTruthy();
    expect(screen.getByTestId('notice-download-fee').textContent).toContain(
      'one-time $5.00',
    );
  });

  it('refreshes status after the server denies a download because access was locked', async () => {
    mocks.nextStatus = readyUnlockedBuild;
    goTo('/status');
    mocks.downloadAvailabilityRequest.mockResolvedValueOnce({
      data: undefined,
      error: Object.assign(new Error('This download is not available yet.'), { status: 403 }),
    });
    const { rerender } = render(<App />);

    fireEvent.change(screen.getByTestId('input-pin'), { target: { value: '482913' } });
    fireEvent.change(screen.getByTestId('input-status-captcha'), {
      target: { value: '1234' },
    });
    fireEvent.click(screen.getByTestId('button-access-status'));
    expect(await screen.findByTestId('button-download-app')).toBeTruthy();

    mocks.currentStatus = { ...readyUnlockedBuild, isUnlocked: false };
    mocks.config.downloadFeeRequired = true;
    fireEvent.click(screen.getByTestId('button-download-app'));

    await waitFor(() => expect(mocks.currentStatusRefetch).toHaveBeenCalled());
    rerender(<App />);
    expect(screen.queryByTestId('button-download-app')).toBeNull();
    expect(screen.getByTestId('section-payment-instructions')).toBeTruthy();
    expect(screen.getByTestId('state-error').textContent).toContain(
      'This download is not available yet.',
    );
  });

  it('shows a friendly APK error without exposing the HTTP status', async () => {
    mocks.nextStatus = readyUnlockedBuild;
    mocks.downloadAvailabilityRequest.mockResolvedValueOnce({
      data: undefined,
      error: Object.assign(new Error('The APK file is no longer available.'), { status: 404 }),
    });
    goTo('/status');
    render(<App />);

    fireEvent.change(screen.getByTestId('input-pin'), { target: { value: '482913' } });
    fireEvent.change(screen.getByTestId('input-status-captcha'), {
      target: { value: '1234' },
    });
    fireEvent.click(screen.getByTestId('button-access-status'));
    expect(await screen.findByTestId('status-build')).toBeTruthy();
    fireEvent.click(screen.getByTestId('button-download-app'));

    const error = await screen.findByTestId('state-error');
    expect(error.textContent).toContain("We couldn't find your APK file");
    expect(error.textContent).not.toMatch(/HTTP|404/);
  });

  it('keeps admin sign-in at its dedicated route and includes the CAPTCHA check', async () => {
    goTo('/admin/login');
    render(<App />);

    const accessId = '1234';
    const loginIdField = await screen.findByTestId('input-admin-login-id');
    expect(screen.queryByTestId('input-admin-username')).toBeNull();
    expect(screen.queryByTestId('input-admin-password')).toBeNull();
    expect(screen.getByTestId('input-admin-captcha')).toBeTruthy();
    expect(screen.getByTestId('button-admin-login').hasAttribute('disabled')).toBe(false);
    fireEvent.change(loginIdField, { target: { value: accessId } });
    fireEvent.change(screen.getByTestId('input-admin-captcha'), { target: { value: '1234' } });
    fireEvent.click(screen.getByTestId('button-admin-login'));
    expect(mocks.adminLogin).toHaveBeenCalledWith({
      data: { loginId: accessId, captchaId: 'mock-captcha', captchaAnswer: '1234' },
    });
  });

  it('keeps login factors hidden until the complete sign-in options have loaded', async () => {
    mocks.adminLoginOptionsLoading = true;
    goTo('/admin/login');
    const view = render(<App />);

    expect(screen.getByTestId('admin-login-loading').getAttribute('aria-busy')).toBe('true');
    expect(screen.queryByTestId('input-admin-login-id')).toBeNull();
    expect(screen.queryByTestId('input-admin-captcha')).toBeNull();

    mocks.adminLoginOptionsLoading = false;
    view.rerender(<App />);

    expect(await screen.findByTestId('input-admin-login-id')).toBeTruthy();
    expect(screen.getByTestId('input-admin-captcha')).toBeTruthy();
    expect(screen.queryByTestId('admin-login-loading')).toBeNull();
  });

  it('uses the six-digit authenticator instead of CAPTCHA after enrollment', async () => {
    mocks.adminLoginOptions = { totpEnabled: true, captchaRequired: false };
    goTo('/admin/login');
    render(<App />);

    fireEvent.change(await screen.findByTestId('input-admin-login-id'), {
      target: { value: '1234' },
    });
    fireEvent.change(screen.getByTestId('input-admin-authenticator-code'), {
      target: { value: '483921' },
    });
    expect(screen.queryByTestId('input-admin-captcha')).toBeNull();
    fireEvent.click(screen.getByTestId('button-admin-login'));

    expect(mocks.adminLogin).toHaveBeenCalledWith({
      data: { loginId: '1234', authenticatorCode: '483921' },
    });
  });

  it('opens the dashboard from the successful login response without relying on a stale session check', async () => {
    mocks.adminSessionError = Object.assign(new Error('Admin sign-in required.'), { status: 401 });
    goTo('/admin/login');
    render(<App />);

    fireEvent.change(await screen.findByTestId('input-admin-login-id'), {
      target: { value: '1234' },
    });
    fireEvent.change(screen.getByTestId('input-admin-captcha'), {
      target: { value: '1234' },
    });
    fireEvent.click(screen.getByTestId('button-admin-login'));

    expect(await screen.findByRole('heading', { name: 'Operations overview' })).toBeTruthy();
    expect(mocks.redirectToAdminLogin).not.toHaveBeenCalled();
  });

  it('does not render a protected admin page for an expired session', async () => {
    mocks.adminSessionError = Object.assign(new Error('Admin sign-in required.'), { status: 401 });
    goTo('/admin/apps');
    render(<App />);

    await waitFor(() => {
      expect(screen.queryByTestId('button-admin-logout')).toBeNull();
      expect(mocks.redirectToAdminLogin).toHaveBeenCalled();
    });
    expect(screen.queryByTestId('input-search-app-pin')).toBeNull();
  });

  it('keeps a confirmed admin dashboard visible during a temporary session refresh error', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminSessionError = Object.assign(new Error('Temporary server error.'), { status: 500 });
    goTo('/admin/dashboard');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Operations overview' })).toBeTruthy();
    expect(screen.getByTestId('warning-admin-session-refresh')).toBeTruthy();
    expect(mocks.redirectToAdminLogin).not.toHaveBeenCalled();
  });

  it('shows visible loading and success feedback when dashboard refresh is clicked', async () => {
    mocks.adminAuthenticated = true;
    goTo('/admin/dashboard');
    render(<App />);

    const refreshButton = await screen.findByTestId('button-refresh-dashboard');
    fireEvent.click(refreshButton);

    expect(await screen.findByTestId('status-dashboard-refresh')).toBeTruthy();
    expect(screen.getByTestId('status-dashboard-refresh').textContent).toBe('Refreshing dashboard…');
    expect((refreshButton as HTMLButtonElement).disabled).toBe(true);
    expect(refreshButton.querySelector('.spin')).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByTestId('status-dashboard-refresh').textContent).toBe('Dashboard updated just now');
    });
    expect(mocks.adminDashboardRefetch).toHaveBeenCalledTimes(1);
  });

  it('shows an error message when dashboard refresh fails', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminDashboardRefetch.mockResolvedValue({ isError: true });
    goTo('/admin/dashboard');
    render(<App />);

    fireEvent.click(await screen.findByTestId('button-refresh-dashboard'));

    await waitFor(() => {
      expect(screen.getByTestId('status-dashboard-refresh').textContent).toBe('Refresh failed. Please try again.');
    });
  });

  it('lets an admin change the included GitHub Actions allowance', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminDashboardLoading = false;
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
    goTo('/admin/dashboard');
    render(<App />);

    const allowanceInput = await screen.findByTestId('input-github-actions-allowance');
    expect((allowanceInput as HTMLInputElement).value).toBe('2000');
    fireEvent.change(allowanceInput, { target: { value: '3000' } });
    fireEvent.click(screen.getByTestId('button-save-github-actions-allowance'));

    await waitFor(() => {
      expect(mocks.updateGitHubActionsAllowance).toHaveBeenCalledWith({
        data: { includedMinutes: 3000 },
      });
      expect((screen.getByTestId('input-github-actions-allowance') as HTMLInputElement).value).toBe('3000');
    });
  });

  it('redirects a cached admin session when the server confirms it has expired', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminSessionError = Object.assign(new Error('Admin session expired.'), { status: 401 });
    goTo('/admin/dashboard');
    render(<App />);

    await waitFor(() => expect(mocks.redirectToAdminLogin).toHaveBeenCalled());
    expect(screen.queryByRole('heading', { name: 'Operations overview' })).toBeNull();
  });

  it('clears cached admin state before returning to sign-in after logout', async () => {
    mocks.adminAuthenticated = true;
    goTo('/admin/apps');
    render(<App />);

    fireEvent.click(await screen.findByTestId('button-admin-logout'));

    expect(await screen.findByTestId('input-admin-login-id')).toBeTruthy();
    expect(mocks.adminLogout).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('button-admin-logout')).toBeNull();
  });

  it('returns to admin sign-in when logout detects an expired session', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminLogoutError = Object.assign(new Error('Admin session expired.'), { status: 401 });
    goTo('/admin/apps');
    render(<App />);

    fireEvent.click(await screen.findByTestId('button-admin-logout'));

    await waitFor(() => {
      expect(mocks.redirectToAdminLogin).toHaveBeenCalled();
    });
  });

  it('shows a friendly message if logout fails for a non-session reason', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminLogoutError = Object.assign(new Error('Temporary server issue.'), { status: 503 });
    goTo('/admin/apps');
    render(<App />);

    fireEvent.click(await screen.findByTestId('button-admin-logout'));

    expect(await screen.findByTestId('state-admin-logout-error')).toBeTruthy();
    expect(screen.queryByTestId('input-admin-login-id')).toBeNull();
  });

  it('shows the Play Store packages navigation on a direct admin page load', async () => {
    mocks.adminAuthenticated = true;
    goTo('/admin/google-ads');
    render(<App />);

    expect(await screen.findByTestId('link-admin-playstore')).toBeTruthy();
  });

  it('puts mobile admin links behind the hamburger and closes the drawer after navigation', async () => {
    mocks.adminAuthenticated = true;
    goTo('/admin/dashboard');
    render(<App />);

    const menu = await screen.findByTestId('button-admin-mobile-menu');
    const nav = screen.getByRole('navigation', { name: 'Admin navigation' });
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(menu);
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    expect(nav.getAttribute('data-mobile-open')).toBe('true');

    fireEvent.click(screen.getByTestId('link-admin-apps'));
    expect(await screen.findByRole('heading', { name: 'App requests' })).toBeTruthy();
    expect(screen.getByTestId('button-admin-mobile-menu').getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps the bare /admin path on the branded not-found page', async () => {
    goTo('/admin');
    render(<App />);
    expect(await screen.findByTestId('page-not-found')).toBeTruthy();
  });

  it('shows protected system logs newest-first with details and pagination', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminSystemLogsResult = {
      items: [{
        id: 42,
        level: 'error',
        message: 'API request failed.',
        stack: 'Error: API request failed\n    at route.ts:12:3',
        meta: { method: 'POST', path: '/api/apps', statusCode: 500 },
        occurrenceCount: 30,
        lastSeenAt: '2026-10-29T08:42:00.000Z',
        createdAt: '2026-10-29T08:30:00.000Z',
      }],
      page: 1,
      pageSize: 20,
      total: 21,
    };
    goTo('/admin/logs');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'System logs' })).toBeTruthy();
    expect(screen.getByTestId('link-admin-logs').getAttribute('class')).toContain('active');
    expect(screen.getByText('API request failed.')).toBeTruthy();
    expect(screen.getByTestId('system-log-occurrences-42').textContent).toBe('30 occurrences');
    expect(screen.getByText(/unique log entries/)).toBeTruthy();
    expect(mocks.adminSystemLogsQueryArgs.at(-1)).toMatchObject({ page: 1, pageSize: 20 });

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    fireEvent.click(screen.getByTestId('button-copy-system-log-42'));
    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('API request failed.'));
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Occurrences: 30'));
      expect(writeText).toHaveBeenCalledWith(expect.stringContaining('Last seen:'));
      expect(screen.getByTestId('button-copy-system-log-42').getAttribute('aria-label')).toBe(
        'Log details copied',
      );
    });

    fireEvent.click(screen.getByText('View error details'));
    expect(screen.getByText(/route\.ts:12:3/)).toBeTruthy();
    expect(screen.getByText(/"statusCode": 500/)).toBeTruthy();

    fireEvent.click(screen.getByTestId('button-next-logs'));
    await waitFor(() => {
      expect(mocks.adminSystemLogsQueryArgs.at(-1)).toMatchObject({ page: 2, pageSize: 20 });
    });
    expect(screen.getByText('Page 2 of 2')).toBeTruthy();
  });

  it('lets an admin switch between global free downloads and the payment lock', async () => {
    mocks.adminAuthenticated = true;
    goTo('/admin/apps');
    render(<App />);

    const toggle = await screen.findByTestId('switch-global-download-policy');
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('section-global-download-policy').textContent).toContain(
      'Downloads are unlocked for everyone by default',
    );

    fireEvent.click(toggle);
    expect(mocks.updateSiteSettings).toHaveBeenCalledWith({
      data: {
        ...mocks.adminSiteSettings,
        downloadFeeRequired: true,
      },
    });
  });

  it('shows each request APK download count beside its app profile', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminAppsResult = {
      items: [{
        pin: '609434',
        appName: 'Customer app',
        websiteUrl: 'https://example.com',
        status: 'ready',
        isUnlocked: true,
        downloadCount: 2,
        createdAt: '2026-10-30T09:00:00.000Z',
        expiresAt: '2099-11-02T09:00:00.000Z',
        profileExpiresAt: '2099-11-13T09:00:00.000Z',
        playStoreStatus: 'available',
      }],
      page: 1,
      pageSize: 10,
      total: 1,
    };
    goTo('/admin/apps');
    render(<App />);

    const downloadCount = await screen.findByTestId('text-app-download-count-609434');
    expect(downloadCount.textContent).toContain('APK downloads');
    expect(downloadCount.textContent).toContain('2');
  });

  it('shows failed build details and lets an admin restart the saved request', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminAppsResult = {
      items: [{
        pin: '522237',
        appName: 'Failed customer app',
        websiteUrl: 'https://example.com',
        status: 'failed',
        isUnlocked: true,
        downloadCount: 0,
        createdAt: '2026-11-15T15:00:00.000Z',
        buildQueueEnteredAt: '2026-11-15T15:00:00.000Z',
        buildError: 'GitHub stopped this build (failure) before completion.',
        githubBuildDispatchedAt: '2026-11-15T15:00:05.000Z',
        githubBuildStartedAt: null,
        expiresAt: '2026-11-18T16:00:00.000Z',
        profileExpiresAt: '2026-11-29T15:00:00.000Z',
        playStoreStatus: 'available',
        queueNumber: null,
      }],
      page: 1,
      pageSize: 10,
      total: 1,
    };
    goTo('/admin/apps');
    render(<App />);

    expect((await screen.findByTestId('text-build-error-522237')).textContent).toContain(
      'GitHub stopped this build',
    );
    fireEvent.click(screen.getByTestId('button-restart-app-522237'));

    await waitFor(() => {
      expect(mocks.restartAdminBuild).toHaveBeenCalledWith({ pin: '522237' });
      expect(screen.getByTestId('state-restart-app-success').textContent).toContain(
        'Saved request data',
      );
    });
  });

  it('requires an explicit Play Store package name before starting a package', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminAppsResult = {
      items: [{
        pin: '609434',
        appName: 'Play Store test app',
        websiteUrl: 'https://example.com',
        status: 'ready',
        isUnlocked: true,
        createdAt: '2026-10-30T09:00:00.000Z',
        expiresAt: '2099-11-02T09:00:00.000Z',
        profileExpiresAt: '2099-11-13T09:00:00.000Z',
        playStoreStatus: 'available',
      }],
      page: 1,
      pageSize: 10,
      total: 1,
    };
    goTo('/admin/apps');
    render(<App />);

    fireEvent.click(await screen.findByTestId('button-generate-playstore-609434'));
    expect(mocks.generatePlayStoreRequest).not.toHaveBeenCalled();
    const packageName = await screen.findByTestId('input-playstore-application-id') as HTMLInputElement;
    expect(screen.getByTestId('link-google-play-console').getAttribute('href')).toBe('https://play.google.com/console/');
    expect(screen.getByTestId('text-signing-key-selection').textContent).toContain('No file selected.');
    fireEvent.click(screen.getByTestId('button-suggest-playstore-id'));
    await waitFor(() => {
      expect(packageName.value).toBe('com.webtoappcloud.playstoretestapp');
    });
    expect(screen.getByTestId('text-generated-package-name').textContent).toContain('Generated Package Name:');
    fireEvent.change(packageName, {
      target: { value: 'com.example.customerapp' },
    });
    await screen.findByTestId('state-package-name-available');
    expect((screen.getByTestId('input-playstore-version-name') as HTMLInputElement).value).toBe('1.0.0');
    expect((screen.getByTestId('button-confirm-generate-playstore') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId('button-confirm-generate-playstore'));
    await waitFor(() => {
      expect(mocks.generatePlayStoreRequest).toHaveBeenCalledWith({
        pin: '609434',
        data: { applicationId: 'com.example.customerapp', versionName: '1.0.0' },
      });
    });
  });

  it('offers a unique package-name suggestion when another request already reserved the name', async () => {
    const duplicateName = 'com.webtoappcloud.customerapp';
    const alternativeName = 'com.webtoappcloud.customerapp2';
    mocks.checkPlayStorePackageName.mockImplementation(
      async (input: { pin: string; data: { applicationId: string } }) => ({
        applicationId: input.data.applicationId,
        available: input.data.applicationId !== duplicateName,
        suggestedApplicationId:
          input.data.applicationId === duplicateName
            ? alternativeName
            : input.data.applicationId,
      }),
    );
    mocks.adminAuthenticated = true;
    mocks.adminAppsResult = {
      items: [{
        pin: '609434',
        appName: 'Customer app',
        websiteUrl: 'https://example.com',
        status: 'ready',
        isUnlocked: true,
        createdAt: '2026-10-30T09:00:00.000Z',
        expiresAt: '2099-11-02T09:00:00.000Z',
        profileExpiresAt: '2099-11-13T09:00:00.000Z',
        playStoreStatus: 'available',
      }],
      page: 1,
      pageSize: 10,
      total: 1,
    };
    goTo('/admin/apps');
    render(<App />);
    fireEvent.click(await screen.findByTestId('button-generate-playstore-609434'));
    const packageName = await screen.findByTestId('input-playstore-application-id') as HTMLInputElement;
    fireEvent.change(packageName, { target: { value: duplicateName } });

    await screen.findByTestId('state-package-name-taken');
    expect((screen.getByTestId('button-confirm-generate-playstore') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByTestId('button-use-package-name-suggestion'));

    await screen.findByTestId('state-package-name-available');
    expect(packageName.value).toBe(alternativeName);
    expect((screen.getByTestId('button-confirm-generate-playstore') as HTMLButtonElement).disabled).toBe(false);
  });

  it('uploads a PKCS#12 signing key bundle before starting the Play Store build', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminAppsResult = {
      items: [{
        pin: '609434',
        appName: 'Customer app',
        websiteUrl: 'https://example.com',
        status: 'ready',
        isUnlocked: true,
        createdAt: '2026-10-30T09:00:00.000Z',
        expiresAt: '2099-11-02T09:00:00.000Z',
        profileExpiresAt: '2099-11-13T09:00:00.000Z',
        playStoreStatus: 'available',
      }],
      page: 1,
      pageSize: 10,
      total: 1,
    };
    const keyBytes = new Uint8Array([1, 2, 3]);
    const keyFile = new File([keyBytes], 'upload-key.p12', { type: 'application/x-pkcs12' });
    Object.defineProperty(keyFile, 'arrayBuffer', {
      value: async () => keyBytes.buffer,
    });
    const fetchUpload = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal('fetch', fetchUpload);
    goTo('/admin/apps');
    render(<App />);

    fireEvent.click(await screen.findByTestId('button-generate-playstore-609434'));
    fireEvent.change(screen.getByTestId('input-playstore-application-id'), {
      target: { value: 'com.example.customerapp' },
    });
    fireEvent.change(screen.getByTestId('input-playstore-signing-key'), {
      target: { files: [keyFile] },
    });
    fireEvent.change(screen.getByTestId('input-playstore-key-alias'), {
      target: { value: 'customer-upload-key' },
    });
    fireEvent.change(screen.getByTestId('input-playstore-keystore-password'), {
      target: { value: 'store-secret' },
    });
    fireEvent.change(screen.getByTestId('input-playstore-key-password'), {
      target: { value: 'key-secret' },
    });
    await screen.findByTestId('state-package-name-available');
    expect((screen.getByTestId('input-playstore-version-name') as HTMLInputElement).value).toBe('1.0.0');
    expect((screen.getByTestId('button-confirm-generate-playstore') as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(screen.getByTestId('button-confirm-generate-playstore'));

    await waitFor(() => {
      expect(fetchUpload).toHaveBeenCalledWith('/test-signing-upload', expect.objectContaining({
        method: 'PUT',
        headers: { 'Content-Type': 'application/zip' },
      }));
      expect(mocks.completeSigningSourceUpload).toHaveBeenCalledWith({
        pin: '609434',
        data: { objectKey: 'playstore/test-signing-source.zip' },
      });
      expect(mocks.generatePlayStoreRequest).toHaveBeenCalledWith({
        pin: '609434',
        data: {
          applicationId: 'com.example.customerapp',
          versionName: '1.0.0',
          signingKeySource: 'uploaded',
        },
      });
    });
  });

  it('shows expired customer access and disables ZIP generation after profile retention', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminAppsResult = {
      items: [{
        pin: '609434',
        appName: 'Expired profile',
        websiteUrl: 'https://example.com',
        status: 'expired',
        isUnlocked: false,
        createdAt: '2026-10-01T09:00:00.000Z',
        expiresAt: new Date(Date.now() - 60_000).toISOString(),
        profileExpiresAt: new Date(Date.now() - 60_000).toISOString(),
        playStoreStatus: 'available',
      }],
      page: 1,
      pageSize: 10,
      total: 1,
    };
    goTo('/admin/apps');
    render(<App />);

    expect(await screen.findByText('expired')).toBeTruthy();
    const generateButton = await screen.findByTestId('button-generate-playstore-609434');
    expect((generateButton as HTMLButtonElement).disabled).toBe(true);
    expect(generateButton.textContent).toContain('Profile expired');
    fireEvent.click(generateButton);
    expect(mocks.generatePlayStoreRequest).not.toHaveBeenCalled();
  });

  it('shows only selected Play Store packages and keeps pagination available', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminPlayStoreResult = {
      items: [{
        pin: '609434',
        appName: 'Selected app',
        websiteUrl: 'https://example.com',
        themeColor: '#17243A',
        logoRatio: '1:1',
        logoUrl: null,
        selectedLanguages: ['en'],
        defaultLanguage: 'en',
        status: 'ready',
        customerExpiresAt: '2026-12-02T09:00:00.000Z',
        profileExpiresAt: '2026-12-13T09:00:00.000Z',
        packageStatus: 'ready',
        applicationId: 'com.webtoappcloud.apps.app609434',
        packageError: null,
        packageGeneratedAt: '2026-10-30T09:00:00.000Z',
        packageExpiresAt: '2026-12-02T09:00:00.000Z',
        packageRemovedEarlyAt: null,
        versionName: '1.0.0',
        versionCode: 1,
        keyVaultAvailable: true,
      }],
      page: 1,
      pageSize: 10,
      total: 21,
    };
    goTo('/admin/playstore');
    render(<App />);

    expect(await screen.findByRole('heading', { name: 'Play Store packages' })).toBeTruthy();
    expect(screen.getByTestId('row-playstore-609434')).toBeTruthy();
    expect(screen.getByText('21 selected requests')).toBeTruthy();
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    expect(screen.getByTestId('button-download-playstore-609434')).toBeTruthy();
    fireEvent.click(await screen.findByTestId('button-regenerate-playstore-609434'));
    expect((screen.getByTestId('input-playstore-application-id') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId('input-playstore-version-name') as HTMLInputElement).value).toBe('1.0.1');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await waitFor(() => {
      expect(mocks.adminPlayStoreQueryArgs.at(-1)).toMatchObject({ page: 2, pageSize: 10 });
    });
    expect(screen.getByText('Page 2 of 3')).toBeTruthy();
  });

  it('verifies and selects the saved signing key without exposing its contents', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminPlayStoreResult = {
      items: [{
        pin: '609434',
        appName: 'Selected app',
        websiteUrl: 'https://example.com',
        themeColor: '#17243A',
        logoRatio: '1:1',
        logoUrl: null,
        selectedLanguages: ['en'],
        defaultLanguage: 'en',
        status: 'ready',
        customerExpiresAt: '2026-12-02T09:00:00.000Z',
        profileExpiresAt: '2026-12-13T09:00:00.000Z',
        packageStatus: 'ready',
        applicationId: 'com.webtoappcloud.apps.app609434',
        packageError: null,
        packageGeneratedAt: '2026-10-30T09:00:00.000Z',
        packageExpiresAt: '2026-12-02T09:00:00.000Z',
        packageRemovedEarlyAt: null,
        versionName: '1.0.0',
        versionCode: 1,
        keyVaultAvailable: true,
      }],
      page: 1,
      pageSize: 10,
      total: 1,
    };
    goTo('/admin/playstore');
    render(<App />);

    fireEvent.click(await screen.findByTestId('button-regenerate-playstore-609434'));
    fireEvent.click(await screen.findByTestId('button-use-saved-signing-key'));

    expect(await screen.findByTestId('state-saved-signing-key-selected')).toBeTruthy();
    expect(mocks.verifySavedSigningKey).toHaveBeenCalledWith({ pin: '609434' });
    expect(screen.getByText(/Its file and passwords stay on the server/i)).toBeTruthy();

    const generateButton = await screen.findByTestId('button-confirm-generate-playstore');
    await waitFor(() => expect((generateButton as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(generateButton);
    await waitFor(() => {
      expect(mocks.generatePlayStoreRequest).toHaveBeenCalledWith({
        pin: '609434',
        data: {
          applicationId: 'com.webtoappcloud.apps.app609434',
          versionName: '1.0.1',
          signingKeySource: 'vault',
        },
      });
    });
  });

  it('shows the saved-key error and blocks generation when the vault key is missing', async () => {
    mocks.adminAuthenticated = true;
    mocks.verifySavedSigningKey.mockRejectedValueOnce(
      new Error('No saved signing key is stored for this app. Choose the original .p12 or .pfx file to continue.'),
    );
    mocks.adminPlayStoreResult = {
      items: [{
        pin: '609434',
        appName: 'Selected app',
        websiteUrl: 'https://example.com',
        themeColor: '#17243A',
        logoRatio: '1:1',
        logoUrl: null,
        selectedLanguages: ['en'],
        defaultLanguage: 'en',
        status: 'ready',
        customerExpiresAt: '2026-12-02T09:00:00.000Z',
        profileExpiresAt: '2026-12-13T09:00:00.000Z',
        packageStatus: 'ready',
        applicationId: 'com.webtoappcloud.apps.app609434',
        packageError: null,
        packageGeneratedAt: '2026-10-30T09:00:00.000Z',
        packageExpiresAt: '2026-12-02T09:00:00.000Z',
        packageRemovedEarlyAt: null,
        versionName: '1.0.0',
        versionCode: 1,
        keyVaultAvailable: true,
      }],
      page: 1,
      pageSize: 10,
      total: 1,
    };
    goTo('/admin/playstore');
    render(<App />);

    fireEvent.click(await screen.findByTestId('button-regenerate-playstore-609434'));
    fireEvent.click(await screen.findByTestId('button-use-saved-signing-key'));

    const error = await screen.findByTestId('state-saved-signing-key-error');
    expect(error.textContent).toContain('No saved signing key is stored');
    expect((screen.getByTestId('button-use-saved-signing-key') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('button-confirm-generate-playstore') as HTMLButtonElement).disabled).toBe(true);
    expect(mocks.generatePlayStoreRequest).not.toHaveBeenCalled();
  });

  it('disables saved-key selection when the package list reports no usable vault key', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminPlayStoreResult = {
      items: [{
        pin: '609434',
        appName: 'Selected app',
        websiteUrl: 'https://example.com',
        themeColor: '#17243A',
        logoRatio: '1:1',
        logoUrl: null,
        selectedLanguages: ['en'],
        defaultLanguage: 'en',
        status: 'ready',
        customerExpiresAt: '2026-12-02T09:00:00.000Z',
        profileExpiresAt: '2026-12-13T09:00:00.000Z',
        packageStatus: 'ready',
        applicationId: 'com.webtoappcloud.apps.app609434',
        packageError: null,
        packageGeneratedAt: '2026-10-30T09:00:00.000Z',
        packageExpiresAt: '2026-12-02T09:00:00.000Z',
        packageRemovedEarlyAt: null,
        versionName: '1.0.0',
        versionCode: 1,
        keyVaultAvailable: false,
      }],
      page: 1,
      pageSize: 10,
      total: 1,
    };
    goTo('/admin/playstore');
    render(<App />);

    fireEvent.click(await screen.findByTestId('button-regenerate-playstore-609434'));
    expect((await screen.findByTestId('button-use-saved-signing-key') as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByTestId('button-choose-signing-key') as HTMLButtonElement).disabled).toBe(false);
    expect(mocks.verifySavedSigningKey).not.toHaveBeenCalled();
  });

  it.each([
    { status: 'expired' },
    { status: 'removed_early' },
  ] as const)('allows a retained $status package to be regenerated', async ({ status }) => {
    mocks.adminAuthenticated = true;
    mocks.adminPlayStoreResult = {
      items: [{
        pin: '981736',
        appName: 'WebToAppCloud',
        websiteUrl: 'https://webtoappcloud.com',
        themeColor: '#17243A',
        logoRatio: '1:1',
        logoUrl: null,
        selectedLanguages: ['en'],
        defaultLanguage: 'en',
        status: 'ready',
        customerExpiresAt: '2026-11-02T09:00:00.000Z',
        profileExpiresAt: '2099-11-13T09:00:00.000Z',
        packageStatus: status,
        applicationId: 'com.webtoappcloud.apps.app981736',
        packageError: null,
        packageGeneratedAt: '2026-10-30T09:00:00.000Z',
        packageExpiresAt: null,
        packageRemovedEarlyAt: null,
        signingSourceAvailable: false,
        keyVaultAvailable: true,
        versionName: '1.0.0',
        versionCode: 1,
      }],
      page: 1,
      pageSize: 10,
      total: 1,
    };
    goTo('/admin/playstore');
    render(<App />);

    expect(await screen.findByTestId('button-regenerate-playstore-981736')).toBeTruthy();
    fireEvent.click(screen.getByTestId('button-regenerate-playstore-981736'));
    expect((screen.getByTestId('input-playstore-application-id') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByTestId('input-playstore-version-name') as HTMLInputElement).value).toBe('1.0.1');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mocks.generatePlayStoreRequest).not.toHaveBeenCalled();
  });

  it('lets an administrator request a signing-key recovery by PIN', async () => {
    mocks.adminAuthenticated = true;
    const fetchRecovery = vi.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ message: 'No signing-key backup exists for this request.' }),
    });
    vi.stubGlobal('fetch', fetchRecovery);
    goTo('/admin/playstore');
    render(<App />);

    fireEvent.click(await screen.findByTestId('tab-signing-key-recovery'));
    const pinField = screen.getByTestId('input-signing-recovery-pin');
    fireEvent.change(pinField, { target: { value: '2AB34CD56EF7' } });
    fireEvent.click(screen.getByTestId('button-recover-signing-key'));

    const recoveryError = await screen.findByTestId('state-signing-key-recovery-error');
    expect(recoveryError.textContent).toContain('No signing-key backup exists');
    expect(fetchRecovery).toHaveBeenCalledWith(
      expect.stringContaining('/api/admin/playstore-signing-vault/download'),
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin: '2AB34CD56EF7' }),
        credentials: 'include',
        cache: 'no-store',
      }),
    );
  });

  it('searches app requests by PIN and resets pagination before querying', async () => {
    mocks.adminAuthenticated = true;
    goTo('/admin/apps');
    render(<App />);

    const search = await screen.findByTestId('input-search-app-pin');
    fireEvent.click(screen.getByTestId('button-page-next'));
    await waitFor(() => {
      expect(mocks.adminAppsQueryArgs.at(-1)).toMatchObject({ page: 2, pageSize: 10 });
    });

    fireEvent.change(search, { target: { value: '314206' } });
    fireEvent.click(screen.getByTestId('button-search-app-pin'));
    await waitFor(() => {
      expect(mocks.adminAppsQueryArgs.at(-1)).toMatchObject({
        page: 1,
        pageSize: 10,
        pin: '314206',
      });
    });
  });

  it('loads the paginated build queue oldest-first and displays queue numbers', async () => {
    mocks.adminAuthenticated = true;
    mocks.adminAppsResult = {
      items: [
        {
          pin: '111111',
          appName: 'First request',
          websiteUrl: 'https://first.example',
          status: 'building',
          isUnlocked: false,
          createdAt: '2026-10-25T09:00:00.000Z',
          expiresAt: '2026-10-28T10:00:00.000Z',
          queueNumber: 1,
        },
        {
          pin: '222222',
          appName: 'Second request',
          websiteUrl: 'https://second.example',
          status: 'queued',
          isUnlocked: false,
          createdAt: '2026-10-25T09:01:00.000Z',
          expiresAt: '2026-10-28T10:01:00.000Z',
          queueNumber: 2,
        },
      ],
      page: 1,
      pageSize: 10,
      total: 12,
    };
    goTo('/admin/apps');
    render(<App />);

    expect((await screen.findByTestId('badge-admin-build-queue')).textContent).toBe('12');
    fireEvent.click(await screen.findByTestId('button-tab-build-queue'));

    await waitFor(() => {
      expect(mocks.adminAppsQueryArgs.at(-1)).toMatchObject({
        page: 1,
        pageSize: 10,
        queueOnly: true,
      });
    });
    expect(screen.getByTestId('button-tab-build-queue').getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('badge-admin-build-queue').textContent).toBe('12');
    expect(screen.queryByTestId('select-app-status')).toBeNull();
    expect(screen.getByTestId('text-queue-number-111111').textContent).toBe('#1');
    expect(screen.getByTestId('text-queue-number-222222').textContent).toBe('#2');

    fireEvent.click(screen.getByTestId('button-tab-all-apps'));
    await waitFor(() => {
      expect(mocks.adminAppsQueryArgs.at(-1)).toMatchObject({ page: 1, pageSize: 10 });
      expect(mocks.adminAppsQueryArgs.at(-1)).not.toHaveProperty('queueOnly');
    });
  });
});
