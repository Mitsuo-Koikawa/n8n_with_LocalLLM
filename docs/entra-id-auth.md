App Service の Microsoft Entra ID 認証と MFA
===========================================

概要
----
Azure App Service の「アプリの認証 (authSettingsV2)」で Microsoft Entra ID (旧 Azure AD) を有効化し、
未認証ユーザーはログインページへリダイレクト、ログイン後はトークンをアプリ (Easy Auth) で保管します。
MFA は Entra ID の条件付きアクセスで強制します。

前提
----
- `infra/appservice.bicep` にて authSettingsV2 を有効化するパラメータを受け付けます:
  - `tenantId`, `aadClientId`, `aadClientSecret`
- Web App は `https://<appName>.azurewebsites.net` で稼働

1. アプリ登録（Entra ID）
-------------------------
1) Azure Portal → Microsoft Entra ID → アプリの登録 → 新規登録
   - 名前: `n8n-app`
   - 対象アカウント: 組織のディレクトリ (マルチテナント可/単一テナントは運用方針に合わせて)
2) 「認証」→ リダイレクト URI を追加:
   - `https://<appName>.azurewebsites.net/.auth/login/aad/callback`
   - カスタムドメイン利用時: `https://n8n.example.com/.auth/login/aad/callback` も追加
3) 「証明書とシークレット」→ クライアント シークレットを作成し、値を控える
4) 「概要」→ アプリケーション (クライアント) ID、ディレクトリ (テナント) ID を控える

2. Bicep への値反映とデプロイ
------------------------------
- `infra-provision` ワークフロー実行時に以下をパラメータで渡します:
  - `tenantId`, `aadClientId` を入力、`aadClientSecret` は GitHub Secret `N8N_AAD_CLIENT_SECRET` などに保存し、
    Actions 側で `-p aadClientSecret='${{ secrets.N8N_AAD_CLIENT_SECRET }}'` として供給する運用にしてください。

3. MFA (多要素認証) の実装
---------------------------
App Service 側では MFA を直接制御しません。Microsoft Entra ID の条件付きアクセス ポリシーで強制します。

手順（概要）:
1) Entra ID → 「セキュリティ」→ 「条件付きアクセス」→ ポリシーの新規作成
2) ユーザー/グループ: 対象ユーザーを選択
3) クラウド アプリ: 先ほどのアプリ登録 (n8n-app) を選択
4) アクセス制御 → 「アクセスの付与」→ 「多要素認証を要求」
5) ポリシーを有効化

注意事項
--------
- リダイレクト URI は正確である必要があります。ドメイン変更時は追加登録してください。
- 自動化の都合上、クライアント シークレットは GitHub Secrets として管理し、Bicep に `param aadClientSecret` で渡します。
- App Service の Easy Auth はアプリ（n8n）前段でリバースプロキシ的に動作します。API 呼び出しも認証が要求されます。

