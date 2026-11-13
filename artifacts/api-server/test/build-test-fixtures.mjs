import path from "node:path";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const sourceDirectory = path.resolve(testDirectory, "../src/lib");
const outputDirectory = path.resolve(testDirectory, "../dist");

await build({
  entryPoints: [
    path.join(sourceDirectory, "github-artifacts.ts"),
    path.join(sourceDirectory, "storage.ts"),
    path.join(sourceDirectory, "admin-totp.ts"),
    path.join(sourceDirectory, "admin-session-expiry.ts"),
    path.join(sourceDirectory, "play-store-signing-vault.ts"),
    path.join(sourceDirectory, "request-id-format.ts"),
    path.join(sourceDirectory, "request-log-policy.ts"),
    path.join(sourceDirectory, "request-pin-generation.ts"),
    path.join(sourceDirectory, "builds.ts"),
    path.join(sourceDirectory, "build-estimate.ts"),
    path.join(sourceDirectory, "northflank-log-sink.ts"),
  ],
  outdir: outputDirectory,
  entryNames: "[name]",
  outExtension: { ".js": ".mjs" },
  bundle: true,
  format: "esm",
  platform: "node",
  packages: "external",
  logLevel: "silent",
});

await build({
  entryPoints: [path.join(sourceDirectory, "request-id.ts")],
  outfile: path.join(outputDirectory, "request-id.mjs"),
  bundle: true,
  format: "esm",
  platform: "node",
  external: ["*.node", "pg-native"],
  banner: {
    js: `import { createRequire as __bannerCreateRequire } from "node:module";
import __bannerPath from "node:path";
import __bannerUrl from "node:url";
globalThis.require = __bannerCreateRequire(import.meta.url);
globalThis.__filename = __bannerUrl.fileURLToPath(import.meta.url);
globalThis.__dirname = __bannerPath.dirname(globalThis.__filename);`,
  },
  logLevel: "silent",
});
