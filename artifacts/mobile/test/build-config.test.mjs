import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import sharp from "sharp";
import contract from "../constants/app-build-contract.json" with { type: "json" };
import { applyCloudBuildConfig } from "../scripts/apply-cloud-build-config.mjs";

async function makeProject() {
  const projectRoot = await fs.mkdtemp(path.join(os.tmpdir(), "web2app-build-config-"));
  await fs.mkdir(path.join(projectRoot, "assets/images"), { recursive: true });
  await fs.writeFile(
    path.join(projectRoot, "config.js"),
    "export default { themeSettings: { defaultTheme: 'dark-luxury', splashTagline: 'Keep this tagline' } };",
  );
  await fs.writeFile(
    path.join(projectRoot, "app.json"),
    JSON.stringify({
      expo: {
        icon: "./assets/images/icon.png",
        splash: { image: "./assets/images/old.png", resizeMode: "cover" },
      },
    }),
  );
  return projectRoot;
}

const basePayload = {
  appName: "Test Bakery",
  websiteUrl: "https://bakery.example",
  selectedLanguages: [contract.defaultLanguage],
  defaultLanguage: contract.defaultLanguage,
};

for (const theme of contract.themes) {
  test(`build config maps ${theme.name} to its selected theme and accent`, async (t) => {
    const projectRoot = await makeProject();
    t.after(() => fs.rm(projectRoot, { recursive: true, force: true }));

    const { mobileConfig } = await applyCloudBuildConfig({
      projectRoot,
      payload: {
        ...basePayload,
        themeColor: theme.buildColor,
        applicationId: "com.webtoappcloud.apps.app123456",
        logoRatio: "4:3",
      },
    });

    assert.equal(mobileConfig.themeSettings.defaultTheme, theme.id);
    assert.equal(mobileConfig.primaryColor, theme.colors.accent);
    assert.equal(mobileConfig.language, contract.defaultLanguage);
    assert.equal(mobileConfig.languageDirection, "ltr");
    assert.deepEqual(mobileConfig.selectedLanguages, [contract.defaultLanguage]);
    assert.equal(mobileConfig.logoRatio, "4:3");

    const appJson = JSON.parse(await fs.readFile(path.join(projectRoot, "app.json"), "utf8"));
    assert.equal(appJson.expo.icon, "./assets/images/icon.png");
    assert.equal(appJson.expo.splash.image, "./assets/images/icon.png");
    assert.equal(appJson.expo.splash.resizeMode, "contain");
    assert.equal(appJson.expo.splash.backgroundColor, theme.colors.bg);
    assert.equal(appJson.expo.android.supportsRTL, true);
    assert.equal(appJson.expo.android.package, "com.webtoappcloud.apps.app123456");
  });
}

test("Play Store builds apply their package version and monotonic version code", async (t) => {
  const projectRoot = await makeProject();
  t.after(() => fs.rm(projectRoot, { recursive: true, force: true }));

  await applyCloudBuildConfig({
    projectRoot,
    payload: {
      ...basePayload,
      themeColor: contract.themes[0].buildColor,
      applicationId: "com.webtoappcloud.apps.testbakery",
      versionName: "2.4.1",
      versionCode: 17,
    },
  });

  const appJson = JSON.parse(await fs.readFile(path.join(projectRoot, "app.json"), "utf8"));
  assert.equal(appJson.expo.version, "2.4.1");
  assert.equal(appJson.expo.android.package, "com.webtoappcloud.apps.testbakery");
  assert.equal(appJson.expo.android.versionCode, 17);
});

test("Play Store builds reject incomplete or unsafe version values", async (t) => {
  const projectRoot = await makeProject();
  t.after(() => fs.rm(projectRoot, { recursive: true, force: true }));

  await assert.rejects(
    applyCloudBuildConfig({
      projectRoot,
      payload: {
        ...basePayload,
        themeColor: contract.themes[0].buildColor,
        versionName: "2.4",
        versionCode: 17,
      },
    }),
    /version name or version code is invalid/,
  );
  await assert.rejects(
    applyCloudBuildConfig({
      projectRoot,
      payload: {
        ...basePayload,
        themeColor: contract.themes[0].buildColor,
        versionName: "2.4.1",
        versionCode: 0,
      },
    }),
    /version name or version code is invalid/,
  );
});

for (const language of contract.languages) {
  test(`build config applies ${language.dir} direction for ${language.code}`, async (t) => {
    const projectRoot = await makeProject();
    t.after(() => fs.rm(projectRoot, { recursive: true, force: true }));
    const { mobileConfig } = await applyCloudBuildConfig({
      projectRoot,
      payload: {
        ...basePayload,
        themeColor: contract.themes[0].buildColor,
        defaultLanguage: language.code,
        selectedLanguages: [language.code],
      },
    });
    assert.equal(mobileConfig.language, language.code);
    assert.equal(mobileConfig.languageDirection, language.dir);
    assert.deepEqual(mobileConfig.selectedLanguages, [language.code]);
  });
}

test("build config rejects unsupported or incomplete language selections", async (t) => {
  const projectRoot = await makeProject();
  t.after(() => fs.rm(projectRoot, { recursive: true, force: true }));
  await assert.rejects(
    applyCloudBuildConfig({
      projectRoot,
      payload: {
        ...basePayload,
        themeColor: contract.themes[0].buildColor,
        selectedLanguages: ["en", "xx"],
      },
    }),
    /supported languages/,
  );
  await assert.rejects(
    applyCloudBuildConfig({
      projectRoot,
      payload: {
        ...basePayload,
        themeColor: contract.themes[0].buildColor,
        defaultLanguage: "ar",
        selectedLanguages: ["en"],
      },
    }),
    /include the default language/,
  );
});

test("wide logos are contained in the icon and the splash uses contain", async (t) => {
  const projectRoot = await makeProject();
  t.after(() => fs.rm(projectRoot, { recursive: true, force: true }));
  const wideLogo = await sharp({
    create: {
      width: 240,
      height: 120,
      channels: 4,
      background: { r: 255, g: 0, b: 0, alpha: 1 },
    },
  })
    .png()
    .toBuffer();

  await applyCloudBuildConfig({
    projectRoot,
    payload: {
      ...basePayload,
      themeColor: contract.themes[0].buildColor,
      logoUrl: "https://assets.example/logo.png",
    },
    fetchImpl: async () => new Response(wideLogo),
  });

  const configText = await fs.readFile(path.join(projectRoot, "config.js"), "utf8");
  assert.match(configText, /"logo": null/);
  const iconPath = path.join(projectRoot, "assets/images/icon.png");
  const { data, info } = await sharp(iconPath)
    .raw()
    .toBuffer({ resolveWithObject: true });
  assert.equal(info.width, 512);
  assert.equal(info.height, 512);
  const pixel = (x, y) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
  assert.deepEqual(pixel(256, 256), [255, 0, 0]);
  const expectedSplashColor = contract.themes[0].colors.bg
    .slice(1)
    .match(/.{2}/g)
    .map((channel) => Number.parseInt(channel, 16));
  assert.deepEqual(pixel(256, 10), expectedSplashColor);

  const appJson = JSON.parse(await fs.readFile(path.join(projectRoot, "app.json"), "utf8"));
  assert.equal(appJson.expo.icon, "./assets/images/icon.png");
  assert.equal(appJson.expo.splash.image, "./assets/images/icon.png");
  assert.equal(appJson.expo.splash.resizeMode, "contain");
  assert.equal(appJson.expo.splash.backgroundColor, contract.themes[0].colors.bg);
});
