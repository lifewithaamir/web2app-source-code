import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = process.cwd();
const localeDirectory = path.join(root, 'src/lib/i18n/locales');
const messagesFile = path.join(root, 'src/lib/i18n/messages.ts');
const loaderFile = path.join(root, 'src/lib/i18n.tsx');
const contractFile = path.resolve(root, '../mobile/constants/app-build-contract.json');
const appFile = path.join(root, 'src/App.tsx');
const sourceMessages = await fs.readFile(messagesFile, 'utf8');
const appSource = await fs.readFile(appFile, 'utf8');
const contract = JSON.parse(await fs.readFile(contractFile, 'utf8'));
const sourceKeys = [...sourceMessages.matchAll(/^\s{2}([A-Za-z]\w*):/gm)].map((match) => match[1]);
const usedKeys = new Set([...appSource.matchAll(/ENGLISH_MESSAGES\.([A-Za-z]\w*)/g)].map((match) => match[1]));

describe('site localization', () => {
  it('loads every language supported by Android builds', async () => {
    const loaderSource = await fs.readFile(loaderFile, 'utf8');
    for (const language of contract.languages) {
      expect(loaderSource).toMatch(new RegExp(`\\b${language.code}:\\s*\\(\\)\\s*=>\\s*import\\(`));
      await fs.access(path.join(localeDirectory, `${language.code}.ts`));
    }
  });

  it('provides each message used by the public site in every non-English locale', async () => {
    for (const language of contract.languages.filter((item) => item.code !== 'en')) {
      const source = await fs.readFile(path.join(localeDirectory, `${language.code}.ts`), 'utf8');
      const body = source.match(/const messages:[\s\S]*?= \{([\s\S]*?)\n\};/)?.[1];
      expect(body, `${language.code} locale exports a message object`).toBeTruthy();
      const translatedKeys = new Set([...body.matchAll(/\b([A-Za-z]\w*):/g)].map((match) => match[1]));
      const requiredKeys = sourceKeys.filter((key) => !key.startsWith('public') || usedKeys.has(key));
      expect(requiredKeys.filter((key) => !translatedKeys.has(key)), `${language.code} missing public messages`).toEqual([]);
    }
  });

  it('defines the customer-facing build status and request message set', () => {
    const publicKeys = [
      'publicConfirmationReady',
      'publicConfirmationFailed',
      'publicEstimatedReady',
      'publicEstimatedWait',
      'publicBuildProgressLabel',
      'publicPinExpiredCopy',
      'publicInvalidPin',
      'publicDownloadRetention',
      'publicPaymentInstructionsCopy',
      'publicNoPaymentMethods',
      'publicLogoFormatError',
      'publicEstimatedWaitTemplate',
      'publicStepCount',
      'publicRequestReceivedAt',
      'publicExpiresAt',
      'publicSuccessfulDownloads',
    ];
    for (const key of publicKeys) expect(sourceKeys, `${key} exists in the English source`).toContain(key);
  });

  it('saves one app-wide language choice and loads only that locale', async () => {
    const source = await fs.readFile(loaderFile, 'utf8');
    expect(source).toMatch(/webtoappcloud-language/);
    expect(source).toMatch(/localStorage\.setItem\(STORAGE_KEY, next\)/);
    expect(source).toMatch(/localeLoaders\[language\]\(\)/);
    expect(source).not.toMatch(/import\s+\*\s+as\s+\w+\s+from\s+['"]\.\/i18n\/locales/);
  });

  it('caches a selected locale chunk after it is visited without precaching every language', async () => {
    const serviceWorker = await fs.readFile(path.join(publicDirectory(), 'sw.js'), 'utf8');
    const shellList = serviceWorker.match(/const SHELL_URLS = \[([\s\S]*?)\];/)?.[1] ?? '';
    expect(shellList).not.toMatch(/locales|\.js/);
    expect(serviceWorker).toMatch(/url\.origin !== self\.location\.origin/);
    expect(serviceWorker).toMatch(/caches\.open\(CACHE_NAME\)\.then\(\(cache\) => cache\.put\(request, copy\)\)/);
  });
});

function publicDirectory() {
  return path.join(root, 'public');
}
