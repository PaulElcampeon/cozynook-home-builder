#!/usr/bin/env bash
# CozyNook Reusable Deploy & Release Helper
#
# Usage:
#   npm run deploy                         # Build dist/ and deploy to Cloudflare with retry backoff
#   npm run release -- "Your commit msg"   # Build -> QA -> Git commit & push -> Cloudflare deploy
set -euo pipefail

MODE="deploy"
COMMIT_MSG=""

if [[ "${1:-}" == "--release" ]]; then
  MODE="release"
  COMMIT_MSG="${2:-Update CozyNook}"
fi

echo "🔨 Building CozyNook production bundle..."
npm run build

if [[ "$MODE" == "release" ]]; then
  echo "🧪 Running Metal WebGL QA suite..."
  npm run qa

  if [[ -n "$(git status --porcelain)" ]]; then
    echo "📦 Committing & pushing to origin/main..."
    git add -A
    git commit -m "$COMMIT_MSG"
  fi
  git push origin main
fi

echo "☁️  Deploying to Cloudflare Workers Static Assets (with transient retry)..."
MAX_ATTEMPTS=3
for attempt in $(seq 1 $MAX_ATTEMPTS); do
  if npx --yes wrangler deploy; then
    echo "✅ Deployed live to https://cozynook.paulthedev007.workers.dev"
    exit 0
  fi
  if [[ "$attempt" -lt "$MAX_ATTEMPTS" ]]; then
    WAIT=$((attempt * 5))
    echo "⚠️  Cloudflare deploy attempt $attempt failed (likely transient API 10013). Retrying in ${WAIT}s..."
    sleep "$WAIT"
  fi
done

echo "❌ Cloudflare deploy failed after $MAX_ATTEMPTS attempts. Your git repo and dist/ are ready — retry 'npm run deploy' shortly."
exit 1
