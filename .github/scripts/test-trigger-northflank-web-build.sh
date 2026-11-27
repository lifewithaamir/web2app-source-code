#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
trigger_script="${script_dir}/trigger-northflank-web-build.sh"
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT

cat > "${tmp_dir}/curl" <<'MOCK_CURL'
#!/usr/bin/env bash
set -euo pipefail

output_file=""
method=""
data=""
url=""
while (($#)); do
  case "$1" in
    --output) output_file="$2"; shift 2 ;;
    --request) method="$2"; shift 2 ;;
    --data) data="$2"; shift 2 ;;
    --write-out) shift 2 ;;
    --header) shift 2 ;;
    --silent|--show-error) shift ;;
    https://*) url="$1"; shift ;;
    *) shift ;;
  esac
done

printf '%s\n%s\n%s\n' "$method" "$url" "$data" > "$NORTHFLANK_TEST_CAPTURE"
printf '%s' "${NORTHFLANK_TEST_RESPONSE:-{\"data\":{\"id\":\"mock-build-123\",\"status\":\"queued\"}}}" > "$output_file"
printf '%s' "${NORTHFLANK_TEST_STATUS:-202}"
MOCK_CURL
chmod +x "${tmp_dir}/curl"

export PATH="${tmp_dir}:${PATH}"
export NORTHFLANK_API_TOKEN="mock-token-never-print"
export NORTHFLANK_PROJECT_ID="project-id"
export NORTHFLANK_SERVICE_ID="website-service"
export GITHUB_REF="refs/heads/main"
export GITHUB_SHA="0123456789abcdef0123456789abcdef01234567"
export NORTHFLANK_TEST_CAPTURE="${tmp_dir}/request.txt"

if env -u NORTHFLANK_API_TOKEN bash "$trigger_script" >/dev/null 2>&1; then
  echo "Expected a missing API token to fail." >&2
  exit 1
fi

output="$(bash "$trigger_script")"
grep -q 'mock-build-123' <<<"$output"
! grep -q 'mock-token-never-print' <<<"$output"
mapfile -t captured < "$NORTHFLANK_TEST_CAPTURE"
[[ "${captured[0]}" == "POST" ]]
[[ "${captured[1]}" == "https://api.northflank.com/v1/projects/project-id/services/website-service/build" ]]
jq -e --arg sha "$GITHUB_SHA" '.branch == "main" and .sha == $sha' <<<"${captured[2]}" >/dev/null

export NORTHFLANK_TEAM_ID="team-id"
output="$(bash "$trigger_script")"
grep -q 'mock-build-123' <<<"$output"
mapfile -t captured < "$NORTHFLANK_TEST_CAPTURE"
[[ "${captured[1]}" == "https://api.northflank.com/v1/teams/team-id/projects/project-id/services/website-service/build" ]]

before_wrong_branch="$(cat "$NORTHFLANK_TEST_CAPTURE")"
export GITHUB_REF="refs/heads/feature"
if bash "$trigger_script" >"${tmp_dir}/branch-error.txt" 2>&1; then
  echo "Expected a non-main branch to be rejected." >&2
  exit 1
fi
grep -q 'main branch only' "${tmp_dir}/branch-error.txt"
[[ "$(cat "$NORTHFLANK_TEST_CAPTURE")" == "$before_wrong_branch" ]]

export GITHUB_REF="refs/heads/main"
export NORTHFLANK_TEST_STATUS="403"
if bash "$trigger_script" >"${tmp_dir}/error.txt" 2>&1; then
  echo "Expected a rejected Northflank request to fail." >&2
  exit 1
fi
grep -q 'HTTP 403' "${tmp_dir}/error.txt"
! grep -q 'mock-token-never-print' "${tmp_dir}/error.txt"

echo "Northflank website-trigger checks passed."
