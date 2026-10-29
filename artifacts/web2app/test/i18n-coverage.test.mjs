import assert from "node:assert/strict";
import fs from "node:fs/promises";
import test from "node:test";
import contract from "../../mobile/constants/app-build-contract.json" with { type: "json" };

const localeDirectory = new URL("../src/lib/i18n/locales/", import.meta.url);
const messagesFile = new URL("../src/lib/i18n/messages.ts", import.meta.url);
const loaderFile = new URL("../src/lib/i18n.tsx", import.meta.url);
const sourceMessages = await fs.readFile(messagesFile, "utf8");
const sourceKeys = [...sourceMessages.matchAll(/^\s{2}([A-Za-z]\w*):/gm)].map((match) => match[1]);

test("site language loader covers every Android build language", async () => {
  const loaderSource = await fs.readFile(loaderFile, "utf8");
  for (const language of contract.languages) {
    assert.match(loaderSource, new RegExp(`\\b${language.code}:\\s*\\(\\)\\s*=>\\s*import\\(`));
    await fs.access(new URL(`${language.code}.ts`, localeDirectory));
  }
});

test("every non-English site locale translates the shared UI catalog", async () => {
  for (const language of contract.languages.filter((item) => item.code !== "en")) {
    const source = await fs.readFile(new URL(`${language.code}.ts`, localeDirectory), "utf8");
    const body = source.match(/const messages:[\s\S]*?= \{([\s\S]*?)\n\};/)?.[1];
    assert.ok(body, `${language.code} locale exports a message object`);
    const translatedKeys = new Set([...body.matchAll(/\b([A-Za-z]\w*):/g)].map((match) => match[1]));
    const missing = sourceKeys.filter((key) => !translatedKeys.has(key));
    assert.deepEqual(missing, [], `${language.code} is missing translations`);
  }
});

test("language selection is saved under one app-wide preference", async () => {
  const source = await fs.readFile(loaderFile, "utf8");
  assert.match(source, /webtoappcloud-language/);
  assert.match(source, /localStorage\.setItem\(STORAGE_KEY, next\)/);
  assert.match(source, /localeLoaders\[language\]\(\)/);
});
