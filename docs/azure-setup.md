Azure App Service での n8n 構築と CI/CD 構成手順
===============================================

概要
----
このドキュメントは、Azure App Service (Linux, コンテナ) 上に n8n をデプロイし、本リポジトリの `workflows/*.json` 更新を契機にユニットテストを実行し、成功時に n8n REST API 経由でワークフローを自動反映する GitHub Actions を構成する手順です。

前提
----
- Azure サブスクリプション
- GitHub リポジトリ（プライベート推奨）
- OIDC で Azure へログインするための Azure AD アプリ登録（または `AZURE_CREDENTIALS` による SP ログインでも可）。
- n8n の ENCRYPTION_KEY（機密情報）
 - カスタムドメイン用 PFX 証明書（任意、KeyVault 管理でも可）

1. GitHub Secrets の設定
------------------------
以下のシークレットを GitHub リポジトリに登録します。

- `AZURE_CLIENT_ID`: OIDC 用のアプリ登録 Client ID
- `AZURE_TENANT_ID`: テナント ID
- `AZURE_SUBSCRIPTION_ID`: サブスクリプション ID
- `N8N_ENCRYPTION_KEY`: n8n の暗号化キー（32 文字以上推奨）

Entra ID 認証用:
- `N8N_AAD_CLIENT_SECRET`: アプリ登録のクライアントシークレット

カスタムドメイン/TLS（任意）:
- `CUSTOM_DOMAIN_PFX_BASE64`: PFX 証明書の Base64 文字列
- `CUSTOM_DOMAIN_PFX_PASSWORD`: PFX パスワード

CI/CD（ワークフローデプロイ）用:
- `N8N_BASE_URL`: Azure 上の n8n ベース URL（例: `https://<appName>.azurewebsites.net`）
- `N8N_API_KEY`: n8n の API キー（オーナーで UI から発行）

補助スクリプト（任意）:
- `scripts/set-github-secrets.sh` を使うと gh CLI で一括登録できます。
  - 例:
    - `./scripts/set-github-secrets.sh <owner/repo> N8N_BASE_URL=https://... N8N_API_KEY=... AZURE_CLIENT_ID=... AZURE_TENANT_ID=... AZURE_SUBSCRIPTION_ID=... N8N_ENCRYPTION_KEY=...`

2. インフラのプロビジョニング
------------------------------
手動トリガーで GitHub Actions を実行し、App Service を作成します。

1) GitHub → Actions → `Provision Azure App Service (n8n)` を選択、`Run workflow`。
   - `resourceGroup`: 例 `rg-n8n`
   - `location`: 例 `japaneast`
   - `appServicePlan`: 例 `asp-n8n`
   - `appName`: 例 `n8n-yourname`
   - `n8nHost`: 例 `n8n-yourname.azurewebsites.net`
   - `tenantId`: Entra ID Tenant ID
   - `aadClientId`: アプリ登録の Client ID
   - `requireAuth`: `true` にすると App Service の認証を必須化（既定は `false`。必須化時はCIからのAPI呼び出しにAadトークン対応が必要）

2) 実行後、出力された URL にアクセスして n8n が起動していることを確認します。

補足:
- Bicep (`infra/appservice.bicep`) は Linux コンテナで `n8nio/n8n:latest` を実行します。
- 永続領域は App Service の `/home` を利用し、`N8N_USER_FOLDER=/home/node/.n8n` を設定。

3. 初期セットアップと API キー取得
-------------------------------
1) n8n に初回アクセスし、オーナーユーザーを作成。
2) ユーザメニュー → API キー発行 → コピーして GitHub Secret `N8N_API_KEY` に保存。

4. CI/CD（ワークフローの自動反映）
-------------------------------
構成済みワークフロー: `.github/workflows/ci-cd.yaml`

挙動:
- `workflows/**` や `src/**` などが `main` に push されるとトリガー。
- Node 20 で `node tests/run_tests.js` を実行（ユニットテスト）。
- 成功時のみ `scripts/deploy-workflow.js` が n8n REST API を呼び、
  - 同名のワークフローがあれば `PATCH /rest/workflows/{id}`
  - なければ `POST /rest/workflows`
  で反映します。

必要なシークレット:
- `N8N_BASE_URL`、`N8N_API_KEY`（前述）。

5. トラブルシュート
------------------
- n8n が 502/503: 起動直後やモデル量が多い場合は待機。App Service のログ (`Container logs`) を確認。
- API キー無効: n8n 側で再発行し Secrets を更新。
- Webhook が 404: ワークフローが未アクティブの可能性。n8n UI で対象ワークフローを有効化。

6. カスタムドメイン + TLS（任意）
-----------------------------
1) 先に DNS で `n8n.example.com` を App Service へ向ける (A or CNAME)。
2) Actions → `Bind Custom Domain + TLS (n8n)` を実行。
   - 入力: `resourceGroup`, `location`, `appServicePlan`, `appName`, `hostname`
   - Secrets: `CUSTOM_DOMAIN_PFX_BASE64`, `CUSTOM_DOMAIN_PFX_PASSWORD` が必要。
3) 成功後、`https://n8n.example.com` でアクセス可能。

7. Microsoft Entra ID 認証と MFA
------------------------------
- 手順詳細は `docs/entra-id-auth.md` を参照。
- 概要:
  - Entra ID でアプリ登録 → リダイレクト URI に `/.auth/login/aad/callback` を追加
  - クライアントシークレットを発行して Secrets に保存 (`N8N_AAD_CLIENT_SECRET`)
  - `infra-provision` ワークフロー入力に `tenantId` と `aadClientId` を指定
  - MFA は Entra ID の条件付きアクセスで強制
