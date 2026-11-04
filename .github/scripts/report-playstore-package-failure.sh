#!/usr/bin/env bash
set -euo pipefail

FAILED_STEP="an unknown workflow step"
while IFS='|' read -r step_variable step_label; do
  if [[ "${!step_variable:-}" == "failure" ]]; then
    FAILED_STEP="$step_label"
    break
  fi
done <<'STEPS'
RESULT_MASK_URLS|callback URL setup
RESULT_CHECKOUT|app source checkout
RESULT_REGISTER_RUN|run registration
RESULT_PNPM_SETUP|pnpm setup
RESULT_NODE_SETUP|Node setup
RESULT_DEPENDENCIES|dependency installation
RESULT_VALIDATE_CONFIG|Play Store package configuration
RESULT_APPLY_PROFILE|saved app profile
RESULT_FEATURE_GRAPHIC|feature graphic generation
RESULT_PREBUILD|Android project generation
RESULT_JAVA_SETUP|Java setup
RESULT_SIGNING|signing key preparation
RESULT_CONFIGURE_SIGNING|release signing configuration
RESULT_UPLOAD_VAULT|signing key vault upload
RESULT_BUILD_BUNDLE|Android App Bundle build
RESULT_PACKAGE|package assembly
RESULT_UPLOAD_PACKAGE|Play Store ZIP upload
RESULT_COMPLETE|completion callback
STEPS

if [[ "${RESULT_VALIDATE_CONFIG:-}" == "failure" && -n "${VALIDATION_REASON:-}" ]]; then
  ERROR_MESSAGE="$VALIDATION_REASON"
elif [[ "${RESULT_UPLOAD_VAULT:-}" == "failure" ]] &&
  [[ "${UPLOAD_VAULT_FAILURE_REASON:-}" =~ ^Signing-key\ recovery\ ZIP\ \([0-9]{1,12}\ bytes\)\ (exceeded\ the\ 12\ MiB\ upload\ limit\ \(HTTP\ 413\)|was\ rejected\ with\ HTTP\ 413:\ Upload\ size\ [0-9]{1,12}\ bytes\ exceeds\ the\ [0-9]{1,12}-byte\ limit\.|was\ rejected\ with\ HTTP\ 413\ despite\ being\ under\ the\ 12\ MiB\ configured\ limit\;\ check\ upload\ ticket/proxy\ settings|upload\ failed\ with\ HTTP\ [1-5][0-9]{2}|upload\ did\ not\ receive\ an\ HTTP\ response\ \(curl\ exit\ [0-9]+\))\.$ ]]; then
  ERROR_MESSAGE="$UPLOAD_VAULT_FAILURE_REASON"
else
  ERROR_MESSAGE="Play Store package preparation failed during ${FAILED_STEP}. Check the private Actions run."
fi

CALLBACK_BODY="$(
  ERROR_MESSAGE="$ERROR_MESSAGE" node -e \
    'process.stdout.write(JSON.stringify({ errorMessage: process.env.ERROR_MESSAGE }))'
)"
CALLBACK_URL="${BUILD_FAILED_URL:?BUILD_FAILED_URL is required}" \
CALLBACK_BODY="$CALLBACK_BODY" \
  bash .github/scripts/retry-api-callback.sh
