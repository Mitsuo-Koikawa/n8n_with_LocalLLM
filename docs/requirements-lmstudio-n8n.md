LM Studio × n8n チャットボット 要件定義書
=====================================

目的
----
- LM Studio で稼働中のローカル LLM を、n8n 経由の Webhook API からチャット形式で呼び出せるようにする。
- 最小構成での動作（単発プロンプト／シンプル履歴）と、基本的なパラメータ制御（温度、最大トークン等）を提供する。

スコープ
--------
- n8n ワークフロー（Webhook → Function → Respond）
- エンドポイント: `POST /webhook/lmstudio-chatbot`
- バックエンド: LM Studio の OpenAI 互換 API `http://localhost:1234/v1/chat/completions`
- 本要件に関する補助的な Node.js モジュールとユニットテスト（n8n 外でのロジック検証用）

機能要件（Functional Requirements）
---------------------------------
1. Webhook 受信
   - HTTP メソッド: POST
   - Content-Type: application/json
   - リクエストボディ必須項目: `message`（string）
   - オプション項目:
     - `system`（string）: システムプロンプト
     - `history`（array of { role: 'system'|'user'|'assistant', content: string }）: 直近の会話履歴
     - `model`（string, 既定: `local-model`）
     - `temperature`（number, 既定: 0.7）
     - `max_tokens`（number, 既定: 512）
     - `top_p`（number）, `presence_penalty`（number）, `frequency_penalty`（number）
     - `stop`（string|string[]）

2. LM Studio 呼び出し
   - エンドポイント: `POST /v1/chat/completions`
   - ボディは OpenAI Chat Completions 互換の形式で送信（`model`, `messages`, `temperature`, `max_tokens`, `stream=false` 等）
   - `history` と `system` を `messages` に正しく変換・結合し、末尾に `user` メッセージを追加する。

3. レスポンス
   - 200 OK で JSON を返却。
   - 返却形式: `{ reply: string, raw: object }`
     - `reply`: `choices[0].message.content` を抽出した文字列（なければ空文字）
     - `raw`: LM Studio からの生レスポンス
   - CORS: `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Headers: *`

4. エラーハンドリング
   - `message` 未指定時: 400 系として `{ error: 'Missing "message" in request body.' }` を返す（n8n 実装では Function ノードがエラー JSON を返却）。
   - LM Studio からの失敗時: エラー情報を `raw` に含めつつ、n8n 実装では 200 を維持（最低限の可観測性）。

非機能要件（Non-Functional Requirements）
--------------------------------------
1. セキュリティ
   - 既定では API キー不要（LM Studio 既定）。必要に応じてヘッダー追加・n8n 資格情報利用で拡張可能。
   - 公開運用時は n8n 側で基本認証やリバースプロキシ等により保護。

2. 可用性・保守性
   - LM Studio 未起動時の失敗を明示。
   - 依存を最小化（n8n 標準ノード＋短い Function コード）。

3. 性能
   - ストリーミングは対象外（`stream: false`）。
   - 単発リクエスト応答を想定。

受け入れ基準（Acceptance Criteria）
--------------------------------
1. `POST /webhook/lmstudio-chatbot` に `{"message":"Hello"}` を送信すると、`reply` を含む JSON が返る。
2. `system` と `history` を与えた場合、`messages` 組み立てが仕様通りに行われ、応答が返る。
3. `message` が欠落している場合、エラー JSON（`error` キー）を返す。
4. `temperature`, `max_tokens`, `stop`, `top_p`, `presence_penalty`, `frequency_penalty` が指定時にリクエストへ反映される。
5. CORS ヘッダー（Origin/Headers のワイルドカード）がレスポンスに付与される。

テスト方針
----------
- n8n 実行環境に依存しないロジックを Node.js モジュール化してユニットテストを実行。
- LM Studio との通信はモック（httpClient を DI）で代替。
- 上記受け入れ基準に対応するユニットテストケースを準備。

