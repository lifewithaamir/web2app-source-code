import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const viewerSource = await fs.readFile(path.join(here, "../app/viewer.tsx"), "utf8");
const policyMatch = viewerSource.match(/const nativeAppPwaPolicy = `([\s\S]*?)`;/);

assert.ok(policyMatch, "viewer should define the early native-app PWA policy");
const policyScript = policyMatch[1];

test("native WebView marks itself and blocks PWA installation prompts", () => {
  const listeners = [];
  const window = {
    addEventListener(type, listener, capture) {
      listeners.push({ type, listener, capture });
    },
  };

  vm.runInNewContext(policyScript, { window });

  assert.equal(window.__WEBTOAPPCLOUD_NATIVE_APP__, true);
  assert.equal(window.__WEBTOAPPCLOUD_DISABLE_PWA_INSTALL_PROMPT__, true);

  const promptListener = listeners.find(({ type }) => type === "beforeinstallprompt");
  assert.ok(promptListener);
  assert.equal(promptListener.capture, true);

  let prevented = false;
  let propagationStopped = false;
  promptListener.listener({
    preventDefault() {
      prevented = true;
    },
    stopImmediatePropagation() {
      propagationStopped = true;
    },
  });
  assert.equal(prevented, true);
  assert.equal(propagationStopped, true);
});

test("the policy is injected before page scripts and does not disable service workers", () => {
  assert.match(viewerSource, /injectedJavaScriptBeforeContentLoaded=\{nativeAppPwaPolicy\}/);
  assert.match(viewerSource, /\$\{nativeAppPwaPolicy\}/);
  assert.doesNotMatch(policyScript, /serviceWorker|unregister/i);
  assert.doesNotMatch(policyScript, /querySelector|classList|style\.|\.hidden|removeChild/);
});
