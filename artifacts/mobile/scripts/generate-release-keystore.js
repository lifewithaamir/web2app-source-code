const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const projectRoot = path.resolve(__dirname, '..');
const keystorePath = path.join(
  projectRoot,
  'android',
  'app',
  'release.keystore',
);
const alias = 'web2app-release';
const password = 'web2app-release-keystore';

function fail(message) {
  console.error(`[generate-release-keystore] ${message}`);
  process.exit(1);
}

if (!fs.existsSync(path.dirname(keystorePath))) {
  fail(`Generated Android app directory was not found: ${path.dirname(keystorePath)}`);
}

if (fs.existsSync(keystorePath)) {
  const result = spawnSync(
    'keytool',
    [
      '-list',
      '-keystore',
      keystorePath,
      '-storetype',
      'PKCS12',
      '-storepass',
      password,
      '-alias',
      alias,
    ],
    { stdio: 'inherit' },
  );

  if (result.status !== 0) {
    fail('An existing release.keystore could not be opened with the fallback signing configuration');
  }

  console.log('[generate-release-keystore] Reusing existing fallback release keystore.');
  process.exit(0);
}

const result = spawnSync(
  'keytool',
  [
    '-genkeypair',
    '-v',
    '-keystore',
    keystorePath,
    '-storetype',
    'PKCS12',
    '-storepass',
    password,
    '-keypass',
    password,
    '-alias',
    alias,
    '-keyalg',
    'RSA',
    '-keysize',
    '2048',
    '-validity',
    '10000',
    '-dname',
    'CN=Web2App Manager, OU=Mobile, O=CH Aamir Habib, L=Unknown, ST=Unknown, C=US',
    '-noprompt',
  ],
  { stdio: 'inherit' },
);

if (result.error) {
  fail(`Could not run keytool: ${result.error.message}`);
}
if (result.status !== 0) {
  fail(`keytool failed with exit code ${result.status}`);
}
if (!fs.existsSync(keystorePath) || fs.statSync(keystorePath).size === 0) {
  fail('keytool did not create a non-empty release keystore');
}

fs.chmodSync(keystorePath, 0o600);
console.log(`[generate-release-keystore] Created fallback release keystore at ${keystorePath}.`);