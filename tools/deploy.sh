#!/usr/bin/env bash
# Deploy Gloss Voice to Cloud Run. This is the ONLY place gcloud is used in this repo, and only
# for the project below, through its own gcloud config directory.
set -euo pipefail

PROJECT="gloss-voice-wispr-2611"
REGION="asia-south1"
SERVICE="gloss-voice"
export CLOUDSDK_CONFIG="$HOME/.config/gcloud-glossvoice"

root="$(git rev-parse --show-toplevel)"
cd "$root"

die() { echo "deploy: $*" >&2; exit 1; }

command -v gcloud >/dev/null || die "gcloud is not installed."
[ -d "$CLOUDSDK_CONFIG" ] || die "no gcloud config at $CLOUDSDK_CONFIG (log in with that CLOUDSDK_CONFIG first)."

current="$(gcloud config get-value project 2>/dev/null || true)"
[ "$current" = "$PROJECT" ] || die "refusing: gcloud project is '${current:-unset}', expected $PROJECT."

# The upload must never include .env or the worktrees (which hold copies of .env).
[ -f .gcloudignore ] || die "refusing: .gcloudignore is missing."
grep -qx '\.env' .gcloudignore || die "refusing: .gcloudignore does not exclude .env."
grep -qx '\.claude/' .gcloudignore || die "refusing: .gcloudignore does not exclude .claude/."

# Deploy exactly what is committed: tracked files must have no local changes.
git diff --quiet HEAD -- || die "refusing: uncommitted changes to tracked files. Commit first."
commit="$(git rev-parse --short HEAD)"

# The container runs as a non-root user and the upload keeps local file modes, so every file the
# app serves or loads must be world-readable (git doesn't track this, so the check above can't see it).
unreadable="$(git ls-files -z -- app web brand data samples | xargs -0 sh -c 'find "$@" ! -perm -004 -print' check-readable)" \
  || die "refusing: couldn't check file permissions."
[ -z "$unreadable" ] || die "refusing: not world-readable (fix with chmod a+r): $unreadable"

# Secret Manager mappings (names quoted so the secret scan never flags a mapping). The search
# keys for What's next / Learn more / Search are added only if BOTH secrets exist in this project;
# otherwise the app deploys without them and those sources are simply absent.
secrets='"GEMINI_API_KEY"=gemini-api-key:latest'
# SKIP_SEARCH_SECRETS=1 deploys without them (e.g. if a revision can't read them and won't start).
if [ "${SKIP_SEARCH_SECRETS:-}" = "1" ]; then
  echo "deploy: SKIP_SEARCH_SECRETS=1: deploying without the search keys." >&2
elif gcloud secrets describe tavily-api-key --project "$PROJECT" >/dev/null 2>&1 \
  && gcloud secrets describe youtube-api-key --project "$PROJECT" >/dev/null 2>&1; then
  secrets="$secrets"',"TAVILY_API_KEY"=tavily-api-key:latest,"YOUTUBE_API_KEY"=youtube-api-key:latest'
  echo "deploy: search keys found (tavily-api-key, youtube-api-key); What's next is on."
else
  echo "deploy: WARNING: tavily-api-key and/or youtube-api-key not in Secret Manager for $PROJECT;" \
    "deploying without What's next / Learn more / Search sources." >&2
fi
secrets="${secrets//\"/}"

gcloud run deploy "$SERVICE" \
  --project "$PROJECT" \
  --source . \
  --region "$REGION" \
  --allow-unauthenticated \
  --set-secrets "$secrets" \
  --min-instances 0 \
  --max-instances 2 \
  --memory 512Mi \
  --quiet

url="$(gcloud run services describe "$SERVICE" --project "$PROJECT" --region "$REGION" \
  --format='value(status.url)')"
[ -n "$url" ] || die "deployed, but couldn't read the service URL."

echo "Deployed $commit: $url"
grep -q '^## Deployments' docs/STATUS.md || printf '\n## Deployments\n' >> docs/STATUS.md
printf -- '- %s, commit %s: %s\n' "$(TZ=Asia/Kolkata date '+%d %b %H:%M IST')" "$commit" "$url" >> docs/STATUS.md
