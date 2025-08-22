LM Studio × n8n チャットボット（概要）
=====================================

このリポジトリは、LM Studio のローカル LLM を n8n 経由で API（Webhook）として呼び出すワークフローと、ユニットテスト、Azure へのデプロイ用 CI/CD（GitHub Actions）を含みます。

含まれるもの
------------
- インポート用ワークフロー: `workflows/lmstudio-chatbot.json`
- n8n Webhook: `POST /webhook/lmstudio-chatbot`
- LM Studio (OpenAI 互換) API 連携: `http://localhost:1234/v1/chat/completions`

開発者向け（テスト）
--------------------
- ロジックモジュール: `src/lmstudio_chatbot.js`
- 簡易テストランナー: `tests/run_tests.js`（外部依存なし）

トラブルシュート
----------------
- 404/接続失敗: LM Studio のサーバーが `http://localhost:1234` で動作中か確認。
- 応答が長い/空: モデルが読み込み済みか、`max_tokens`/`temperature` を調整。
- n8n が返さない: ワークフローが有効化済みか、Webhooks の実 URL を確認。

ユニットテスト実行
------------------
前提: Node.js（外部パッケージ不要）

コマンド:
- `node tests/run_tests.js`

テスト内容:
- リクエスト組み立て（system/history/message, パラメータ）
- OpenAI 互換応答からの reply 抽出
- モック HTTP クライアントでのハンドラ動作

Azure + GitHub Actions（CI/CD）
-----------------------------
- プロビジョニング: `docs/azure-setup.md` を参照。`infra/appservice.bicep` をワークフローから適用。
- CI/CD: `.github/workflows/ci-cd.yaml` がテスト後、n8n REST API にワークフローを自動反映。
- 必要な Secrets: `N8N_BASE_URL`, `N8N_API_KEY`。任意で `ACTIVATE_ON_DEPLOY=true`。

実運用手順書（初心者向け）
--------------------------
- `docs/deploy-manual.md` を参照（印刷版 PDF は Actions で生成可能）。

ライセンス
----------
- 本プロジェクトは MIT License で提供します。詳細はリポジトリ直下の `LICENSE` を参照してください。
