const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const androidRoot = path.join(projectRoot, 'android');
const gradlePropertiesPath = path.join(androidRoot, 'gradle.properties');
const appGradlePath = path.join(androidRoot, 'app', 'build.gradle');
const proguardPath = path.join(androidRoot, 'app', 'proguard-rules.pro');

function fail(message) {
  console.error(`[configure-android-ci] ${message}`);
  process.exit(1);
}

function requireFile(filePath) {
  if (!fs.existsSync(filePath)) {
    fail(`Expected generated Android file was not found: ${filePath}`);
  }
}

function setGradleProperties(properties) {
  const existing = fs.readFileSync(gradlePropertiesPath, 'utf8')
    .split(/\r?\n/)
    .filter((line) => {
      const trimmed = line.trim();
      return !Object.prototype.hasOwnProperty.call(properties, trimmed.split('=')[0]);
    });

  const managedProperties = Object.entries(properties)
    .map(([key, value]) => `${key}=${value}`);

  const content = [...existing.filter(Boolean), ...managedProperties].join('\n') + '\n';
  fs.writeFileSync(gradlePropertiesPath, content);
}

requireFile(gradlePropertiesPath);
requireFile(appGradlePath);
requireFile(proguardPath);

setGradleProperties({
  'org.gradle.jvmargs': '-Xmx2048m -XX:MaxMetaspaceSize=512m',
  'org.gradle.daemon': 'false',
  'org.gradle.parallel': 'false',
  'org.gradle.workers.max': '2',
  'android.enableR8.fullMode': 'false',
});

const appGradle = fs.readFileSync(appGradlePath, 'utf8');
const requiredAppGradlePatterns = [
  ['React Native Gradle plugin', 'apply plugin: "com.facebook.react"'],
  ['Expo autolinking', 'autolinkLibrariesWithApp()'],
  ['shared NDK version', 'ndkVersion rootProject.ext.ndkVersion'],
  ['shared compile SDK', 'compileSdk rootProject.ext.compileSdkVersion'],
  ['Hermes dependency', 'implementation("com.facebook.react:hermes-android")'],
];

for (const [description, pattern] of requiredAppGradlePatterns) {
  if (!appGradle.includes(pattern)) {
    fail(`Generated app/build.gradle is missing ${description}: ${pattern}`);
  }
}

const signingConfigsMatch = appGradle.match(
  /    signingConfigs \{\n        debug \{\n[\s\S]*?\n        \}\n    \}/,
);
if (!signingConfigsMatch) {
  fail('Generated app/build.gradle signingConfigs block could not be located');
}

const signingConfigs = `    signingConfigs {
        debug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
        release {
            def keystoreFile = System.getenv('ANDROID_KEYSTORE_FILE') ?: 'release.keystore'
            def keystorePassword = System.getenv('ANDROID_KEYSTORE_PASSWORD') ?: 'web2app-release-keystore'
            def keystoreAlias = System.getenv('ANDROID_KEY_ALIAS') ?: 'web2app-release'
            def keystoreKeyPassword = System.getenv('ANDROID_KEY_PASSWORD') ?: 'web2app-release-keystore'
            def releaseKeystore = file(keystoreFile)

            if (!releaseKeystore.exists()) {
                throw new GradleException("Android release keystore was not found at \${releaseKeystore}. Run scripts/generate-release-keystore.js before building.")
            }

            storeFile releaseKeystore
            storeType 'PKCS12'
            storePassword keystorePassword
            keyAlias keystoreAlias
            keyPassword keystoreKeyPassword
        }
    }`;

const configuredAppGradle = appGradle
  .replace(signingConfigsMatch[0], signingConfigs);

const buildTypesIndex = configuredAppGradle.indexOf('    buildTypes {');
const releaseBuildTypeIndex = configuredAppGradle.indexOf(
  '        release {',
  buildTypesIndex,
);
if (buildTypesIndex === -1 || releaseBuildTypeIndex === -1) {
  fail('Generated release build type could not be located');
}

const beforeReleaseBuildType = configuredAppGradle.slice(
  0,
  releaseBuildTypeIndex,
);
const releaseBuildType = configuredAppGradle.slice(releaseBuildTypeIndex);
const configuredReleaseBuildType = releaseBuildType.replace(
  'signingConfig signingConfigs.debug',
  'signingConfig signingConfigs.release',
);
const configuredReleaseAppGradle =
  beforeReleaseBuildType + configuredReleaseBuildType;

if (
  !configuredReleaseAppGradle.includes(
    '        release {\n            // Caution in production',
  ) &&
  !configuredReleaseAppGradle.includes('signingConfig signingConfigs.release')
) {
  fail('Generated release build type could not be configured for signing');
}

const buildTypesSection = configuredReleaseAppGradle.slice(buildTypesIndex);
const debugBuildType = buildTypesSection.slice(
  0,
  buildTypesSection.indexOf('        release {'),
);
if (!debugBuildType.includes('signingConfig signingConfigs.debug')) {
  fail('Generated debug build type must keep the debug signing key');
}
if (!buildTypesSection.includes('signingConfig signingConfigs.release')) {
  fail('Generated release build type must use the release signing key');
}

fs.writeFileSync(appGradlePath, configuredReleaseAppGradle);

const proguard = fs.readFileSync(proguardPath, 'utf8');
if (!proguard.includes('-keep class com.swmansion.reanimated.**')) {
  fail('Generated Reanimated ProGuard rule is missing');
}

const mobilePackage = JSON.parse(
  fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'),
);
const requiredPackages = [
  'react-native',
  'react-native-reanimated',
  'react-native-worklets',
  'react-native-webview',
];

for (const packageName of requiredPackages) {
  if (
    !mobilePackage.dependencies?.[packageName] &&
    !mobilePackage.devDependencies?.[packageName]
  ) {
    fail(`Required native package is missing from package.json: ${packageName}`);
  }
}

console.log(
  '[configure-android-ci] Applied low-memory CI settings and verified native autolinking, release signing, NDK, Hermes, WebView, and Reanimated configuration.',
);