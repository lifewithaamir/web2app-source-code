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
    path.join(sourceDirectory, "play-store-signing-vault.ts"),
    path.join(sourceDirectory, "request-id-format.ts"),
    path.join(sourceDirectory, "request-pin-generation.ts"),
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
