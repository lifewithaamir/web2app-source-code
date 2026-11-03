#!/usr/bin/env bash
set -uo pipefail

: "${CALLBACK_URL:?CALLBACK_URL is required}"
: "${CALLBACK_BODY:?CALLBACK_BODY is required}"

response_file="$(mktemp)"
trap 'rm -f "$response_file"' EXIT

request_callback() {
  local retry_count="$1"
  local http_code=""
  local curl_exit=0

  http_code="$(
    curl --silent --show-error --fail-with-body \
      --connect-timeout 10 \
      --max-time 60 \
      --retry "$retry_count" \
      --retry-connrefused \
      --retry-delay 2 \
      --output "$response_file" \
      --write-out "%{http_code}" \
      --request POST \
      --header "Content-Type: application/json" \
      --data "$CALLBACK_BODY" \
      "$CALLBACK_URL"
  )" || curl_exit="$?"

  if [[ "$curl_exit" -eq 0 && "$http_code" =~ ^2[0-9][0-9]$ ]]; then
    return 0
  fi

  # Invalid/expired callback credentials and other client errors won't improve
  # by waiting for an API restart. Keep 429 eligible for the delayed retry.
  if [[ "$http_code" =~ ^4[0-9][0-9]$ && "$http_code" != "429" ]]; then
    [[ ! -s "$response_file" ]] || cat "$response_file" >&2
    return 22
  fi

  return 1
}

if request_callback 2; then
  exit 0
else
  first_exit="$?"
fi

if [[ "$first_exit" -eq 22 ]]; then
  exit "$first_exit"
fi

recovery_delay="${API_CALLBACK_RECOVERY_DELAY_SECONDS:-480}"
if [[ ! "$recovery_delay" =~ ^[0-9]+$ ]]; then
  echo "API_CALLBACK_RECOVERY_DELAY_SECONDS must be a non-negative integer." >&2
  exit 2
fi

echo "API callback is temporarily unavailable; retrying once after ${recovery_delay} seconds."
sleep "$recovery_delay"

if request_callback 0; then
  exit 0
else
  final_exit="$?"
fi

[[ ! -s "$response_file" ]] || cat "$response_file" >&2
exit "$final_exit"
