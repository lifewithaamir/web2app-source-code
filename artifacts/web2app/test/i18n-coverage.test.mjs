import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import ts from 'typescript';

const root = process.cwd();
const localeDirectory = path.join(root, 'src/lib/i18n/locales');
const messagesFile = path.join(root, 'src/lib/i18n/messages.ts');
const loaderFile = path.join(root, 'src/lib/i18n.tsx');
const contractFile = path.resolve(root, '../mobile/constants/app-build-contract.json');
const appFile = path.join(root, 'src/App.tsx');
const sourceMessages = await fs.readFile(messagesFile, 'utf8');
const appSource = await fs.readFile(appFile, 'utf8');
const appSourceFile = ts.createSourceFile('App.tsx', appSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const contract = JSON.parse(await fs.readFile(contractFile, 'utf8'));
const sourceKeys = [...sourceMessages.matchAll(/^\s{2}([A-Za-z]\w*):/gm)].map((match) => match[1]);
const directKeys = new Set([...appSource.matchAll(/ENGLISH_MESSAGES\.([A-Za-z]\w*)/g)].map((match) => match[1]));
const jsxSourceStrings = new Set();
function collectJsxSourceStrings(node) {
  if (ts.isJsxText(node)) {
    const value = node.text.replace(/\s+/g, ' ').trim();
    if (value) jsxSourceStrings.add(value);
  }
  if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)) {
    jsxSourceStrings.add(node.initializer.text);
  }
  if (ts.isJsxExpression(node) && node.expression) {
    const collectLiteral = (child) => {
      if (ts.isStringLiteral(child) || ts.isNoSubstitutionTemplateLiteral(child)) {
        jsxSourceStrings.add(child.text);
      }
      ts.forEachChild(child, collectLiteral);
    };
    collectLiteral(node.expression);
  }
  ts.forEachChild(node, collectJsxSourceStrings);
}
collectJsxSourceStrings(appSourceFile);
const messageSourceFile = ts.createSourceFile('messages.ts', sourceMessages, ts.ScriptTarget.Latest, true);
let englishMessageObject;
function findEnglishMessageObject(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(messageSourceFile) === 'ENGLISH_MESSAGES') {
    englishMessageObject = node.initializer;
    while (ts.isAsExpression(englishMessageObject)) englishMessageObject = englishMessageObject.expression;
  }
  ts.forEachChild(node, findEnglishMessageObject);
}
findEnglishMessageObject(messageSourceFile);
const englishMessageEntries = englishMessageObject.properties
  .filter((property) => ts.isPropertyAssignment(property) && ts.isStringLiteral(property.initializer))
  .map((property) => [property.name.getText(messageSourceFile).replace(/^['"]|['"]$/g, ''), property.initializer.text]);
const establishedEnglishValues = new Set(
  englishMessageEntries.filter(([key]) => !key.startsWith('public')).map(([, value]) => value),
);
const requiredPublicKeys = new Set(
  englishMessageEntries
    .filter(([key, value]) =>
      key.startsWith('public') &&
      (directKeys.has(key) || jsxSourceStrings.has(value)) &&
      (directKeys.has(key) || !establishedEnglishValues.has(value)),
    )
    .map(([key]) => key),
);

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
      const requiredKeys = sourceKeys.filter((key) => !key.startsWith('public') || requiredPublicKeys.has(key));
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
