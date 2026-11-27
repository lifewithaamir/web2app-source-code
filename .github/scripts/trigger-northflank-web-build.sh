#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${NORTHFLANK_API_TOKEN:-}" ]]; then
  echo "::error::Add NORTHFLANK_API_TOKEN as a GitHub Actions repository secret first."
  exit 1
fi

if [[ -z "${NORTHFLANK_PROJECT_ID:-}" || -z "${NORTHFLANK_SERVICE_ID:-}" ]]; then
  echo "::error::Northflank project ID and website service ID are required."
  exit 1
fi

if [[ "${GITHUB_REF:-}" != "refs/heads/main" ]]; then
  echo "::error::Run this workflow from the main branch only."
  exit 1
fi

if [[ ! "${GITHUB_SHA:-}" =~ ^[0-9a-fA-F]{40}$ ]]; then
  echo "::error::GitHub did not provide a valid commit SHA."
  exit 1
fi

encode_path_segment() {
  jq -rn --arg value "$1" '$value | @uri'
}

project_id="$(encode_path_segment "$NORTHFLANK_PROJECT_ID")"
service_id="$(encode_path_segment "$NORTHFLANK_SERVICE_ID")"

if [[ -n "${NORTHFLANK_TEAM_ID:-}" ]]; then
  team_id="$(encode_path_segment "$NORTHFLANK_TEAM_ID")"
  endpoint="/v1/teams/${team_id}/projects/${project_id}/services/${service_id}/build"
else
  endpoint="/v1/projects/${project_id}/services/${service_id}/build"
fi

request_body="$(jq -cn --arg branch "main" --arg sha "$GITHUB_SHA" \
  '{branch: $branch, sha: $sha}')"
response_file="$(mktemp)"
trap 'rm -f "$response_file"' EXIT

if ! http_status="$(
  curl --silent --show-error \
    --output "$response_file" \
    --write-out '%{http_code}' \
    --request POST \
    --header "Authorization: Bearer ${NORTHFLANK_API_TOKEN}" \
    --header "Content-Type: application/json" \
    --data "$request_body" \
    "https://api.northflank.com${endpoint}"
)"; then
  echo "::error::Could not reach the Northflank API."
  exit 1
fi

if [[ ! "$http_status" =~ ^2[0-9]{2}$ ]]; then
  echo "::error::Northflank rejected the website build request (HTTP ${http_status}). Check the IDs, token scope, and permissions."
  exit 1
fi

if ! build_id="$(jq -er '.data.id | select(type == "string" and length > 0)' "$response_file")"; then
  echo "::error::Northflank returned success without a build ID."
  exit 1
fi

build_status="$(jq -r '.data.status // "accepted"' "$response_file")"
short_sha="${GITHUB_SHA:0:12}"
echo "::notice::Northflank accepted website build ${build_id} (status: ${build_status}) for main commit ${short_sha}."
