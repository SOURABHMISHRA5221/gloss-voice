#!/usr/bin/env bash
# Put the search keys for "What's next" into Gloss Voice's Secret Manager (gloss-voice-wispr-2611):
#  - youtube-api-key: copied from the original Gloss project (readlayer-sourabh-26), never displayed
#  - tavily-api-key: pasted at a hidden prompt, never echoed or written to a file
# Then grants the Cloud Run service account read access to both. Run it yourself: bash tools/set-search-keys.sh
set -euo pipefail
GV="gloss-voice-wispr-2611"; RL="readlayer-sourabh-26"
GV_CFG="$HOME/.config/gcloud-glossvoice"; RL_CFG="$HOME/.config/gcloud-readlayer"
SA="$(CLOUDSDK_CONFIG=$GV_CFG gcloud projects describe $GV --format='value(projectNumber)')-compute@developer.gserviceaccount.com"

put() {  # put <secret-name>  (reads the value from stdin)
  if CLOUDSDK_CONFIG=$GV_CFG gcloud secrets describe "$1" --project $GV >/dev/null 2>&1; then
    CLOUDSDK_CONFIG=$GV_CFG gcloud secrets versions add "$1" --project $GV --data-file=- >/dev/null
  else
    CLOUDSDK_CONFIG=$GV_CFG gcloud secrets create "$1" --project $GV --replication-policy=automatic --data-file=- >/dev/null
  fi
  CLOUDSDK_CONFIG=$GV_CFG gcloud secrets add-iam-policy-binding "$1" --project $GV \
    --member="serviceAccount:$SA" --role=roles/secretmanager.secretAccessor >/dev/null
  echo "ok: $1 stored in $GV, readable by $SA"
}

echo "1/2 YouTube: copying youtube-api-key from $RL (not shown)..."
CLOUDSDK_CONFIG=$RL_CFG gcloud secrets versions access latest --secret=youtube-api-key --project $RL \
  | tr -d '\n' | put youtube-api-key

read -r -s -p "2/2 Paste the Tavily API key (hidden), then Enter: " KEY; echo
KEY="$(printf '%s' "$KEY" | tr -d '[:space:]')"
[[ "$KEY" =~ ^tvly-[A-Za-z0-9_-]{10,}$ ]] || { echo "That doesn't look like a Tavily key (tvly-...). Nothing changed for Tavily." >&2; exit 1; }
printf '%s' "$KEY" | put tavily-api-key
unset KEY
echo "Done. The next tools/deploy.sh mounts them as TAVILY_API_KEY and YOUTUBE_API_KEY."
