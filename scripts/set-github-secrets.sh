#!/usr/bin/env bash
set -euo pipefail

# gh CLI を使用してリポジトリ Secrets を一括登録します。
# 事前に `gh auth login` で PAT もしくはブラウザログインを完了しておいてください。
# 使い方例:
#   ./scripts/set-github-secrets.sh owner/repo \
#     N8N_BASE_URL=https://n8n-yourname.azurewebsites.net \
#     N8N_API_KEY=xxxx \
#     AZURE_CLIENT_ID=xxxx AZURE_TENANT_ID=xxxx AZURE_SUBSCRIPTION_ID=xxxx \
#     N8N_ENCRYPTION_KEY='your-long-random-key' \
#     ACTIVATE_ON_DEPLOY=true \
#     CUSTOM_DOMAIN_PFX_BASE64=$(base64 -w0 cert.pfx) \
#     CUSTOM_DOMAIN_PFX_PASSWORD='pfx-password'

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <owner/repo> KEY=VALUE [KEY=VALUE ...]"
  exit 1
fi

REPO="$1"; shift

for kv in "$@"; do
  KEY="${kv%%=*}"
  VAL="${kv#*=}"
  echo "Setting secret: $KEY"
  printf "%s" "$VAL" | gh secret set "$KEY" --repo "$REPO" --body - >/dev/null
done

echo "All secrets set for $REPO"

