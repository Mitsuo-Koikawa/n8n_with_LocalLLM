LM Studio × n8n チャットボット デプロイ手順書（初心者向け）
====================================================

目的
----
Azure App Service 上で n8n を稼働させ、LM Studio のローカル LLM を呼び出すワークフローを GitHub Actions による CI/CD で自動反映します。本書は Azure/GitHub 初心者の新卒エンジニアが手順通りに作業できるようにまとめています。

全体像（構成）
--------------
- GitHub（プライベートリポジトリ）
  - `workflows/lmstudio-chatbot.json` を管理
  - push → CI がユニットテストを実行 → 成功なら n8n へデプロイ
- Azure App Service (Linux, コンテナ)
  - コンテナ `n8nio/n8n:latest` を起動
  - n8n のユーザデータは `/home/node/.n8n`（App Service の永続領域）
  - 認証は Microsoft Entra ID（任意、段階導入）
- Microsoft Entra ID（旧 Azure AD）
  - アプリ登録（クライアント ID/シークレット）
  - 条件付きアクセスで MFA 強制（任意）
- カスタムドメイン（任意）
  - DNS 設定 → PFX 証明書で TLS バインド

前提条件（準備）
----------------
- Azure サブスクリプションと管理者アカウント
- GitHub アカウント（gh CLI は任意）
- LM Studio はローカル開発用（本番サーバーでは実行しません）
- 本リポジトリを GitHub のプライベートに登録済み

作業一覧（誰が・どこで・何を）
------------------------------
1) GitHub（リポジトリ）
- Secrets 登録（一覧は下記）
- CI/CD とインフラ用の GitHub Actions を実行
- ワークフロー更新を `main` に push

2) Azure（App Service）
- リソースグループ作成（Actions が自動作成でも可）
- App Service Plan / Web App を Bicep で作成（Actions が実行）
- 初回アクセスで n8n オーナー作成・APIキー発行

3) Microsoft Entra ID（任意・段階導入）
- アプリ登録（リダイレクト URI 登録）
- クライアントシークレット発行
- 条件付きアクセスで MFA 強制（任意）

4) カスタムドメイン（任意）
- DNS を App Service に向ける（A or CNAME）
- PFX 証明書の用意（Base64 とパスワード）
- Actions でバインド

GitHub で実施する作業
----------------------
1. リポジトリに Secrets を登録
- Azure OIDC: `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID`
- n8n 本体: `N8N_ENCRYPTION_KEY`（32 文字以上推奨）
- n8n デプロイ: `N8N_BASE_URL`（例: `https://<app>.azurewebsites.net`）, `N8N_API_KEY`（後で取得）
- Entra ID: `N8N_AAD_CLIENT_SECRET`（任意: 認証を使う場合）
- カスタムドメイン（任意）: `CUSTOM_DOMAIN_PFX_BASE64`, `CUSTOM_DOMAIN_PFX_PASSWORD`
（補助）`scripts/set-github-secrets.sh` で一括登録可能（gh CLI 必要）

2. インフラ構築（手動トリガー）
- Actions → `Provision Azure App Service (n8n)` を開き、Run workflow
  - `resourceGroup`: 例 `rg-n8n`
  - `location`: 例 `japaneast`
  - `appServicePlan`: 例 `asp-n8n`
  - `appName`: 例 `n8n-yourname`
  - `n8nHost`: 例 `n8n-yourname.azurewebsites.net`
  - `tenantId`: Entra ID テナント ID（未使用でも可）
  - `aadClientId`: アプリ登録の Client ID（未使用でも可）
  - `requireAuth`: 初期は `false` を推奨（後から強化）

3. n8n 初期セットアップ
- `https://<appName>.azurewebsites.net` にアクセス
- 初期ユーザー（オーナー）作成
- ユーザメニュー → API キー発行 → 値を `N8N_API_KEY` Secret に登録

4. CI/CD の確認
- `workflows/lmstudio-chatbot.json` を更新 → `main` に push
- Actions の `CI-CD (n8n workflow)` がユニットテストを実行
- 成功後、自動で n8n にワークフローが upsert（同名は更新）
- `ACTIVATE_ON_DEPLOY=true` を Secret に追加すると自動有効化

Azure / Entra ID で実施する作業
------------------------------
1. Entra ID アプリ登録（任意）
- Portal → Microsoft Entra ID → アプリの登録 → 新規登録
- リダイレクト URI:
  - `https://<appName>.azurewebsites.net/.auth/login/aad/callback`
  - カスタムドメイン使用時は `https://n8n.example.com/.auth/login/aad/callback` も
- 「証明書とシークレット」→ クライアントシークレットを作成し、Secret へ保存（`N8N_AAD_CLIENT_SECRET`）
- Client ID / Tenant ID を note（インフラ構築ワークフロー入力）

2. MFA（任意）
- Entra ID → セキュリティ → 条件付きアクセス → 新規ポリシー
- 対象ユーザー/グループを選択
- クラウドアプリに上記アプリ登録を選択
- アクセス制御で「多要素認証を要求」→ 有効化

3. カスタムドメイン（任意）
- DNS で `n8n.example.com` を App Service に向ける（A or CNAME）
- PFX 証明書（Base64・パスワード）を用意
- Actions → `Bind Custom Domain + TLS (n8n)` を実行
  - 入力: RG, location, App Service Plan 名, appName, hostname
  - Secrets: `CUSTOM_DOMAIN_PFX_BASE64`, `CUSTOM_DOMAIN_PFX_PASSWORD`

運用（日常の作業）
-----------------
- ワークフロー更新 → `main` へ push
- CI のテスト結果を確認（失敗時は修正して再 push）
- n8n で Webhook エンドポイントの疎通確認

トラブルシュート（よくある質問）
-----------------------------
- CI が n8n へ反映しない: `N8N_BASE_URL`/`N8N_API_KEY` の Secret を確認。n8n 側で API キーが有効か確認。
- 404/接続失敗: App Service が起動中か、アプリ名・ホスト名に間違いがないか確認。
- 認証必須化後に CI が失敗: `requireAuth=true` の場合、n8n API キーだけではアクセスできません。AAD トークン取得→呼び出し対応が別途必要です（段階導入推奨）。
- カスタムドメインが反映しない: DNS 伝播を待機、証明書のパスワード/形式を再確認。

参考（本リポジトリの関連ドキュメント）
--------------------------------------
- `docs/requirements-lmstudio-n8n.md`（要件定義）
- `docs/azure-setup.md`（Azure 構築と CI/CD 詳細）
- `docs/entra-id-auth.md`（Entra ID 認証と MFA）

