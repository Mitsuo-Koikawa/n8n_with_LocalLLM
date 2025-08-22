// 簡易テストランナー（外部依存なし）
const assert = require('assert');
const mod = require('../src/lmstudio_chatbot');

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// モック HTTP クライアント
function mockHttpClient(response, shouldReject = false) {
  return async (_req) => {
    if (shouldReject) throw response;
    return response;
  };
}

// テストケース
test('message 未指定ならエラーを返す', () => {
  const built = mod.buildRequestBody({});
  assert.equal(built.error, 'Missing "message" in request body.');
});

test('messages の構築: system + history + user', () => {
  const messages = mod.buildMessages({
    system: 'You are helpful',
    history: [
      { role: 'user', content: 'Hi' },
      { role: 'assistant', content: 'Hello' },
      { role: 'unknown', content: 'skip' }, // 無効
    ],
    message: 'How are you?',
  });
  assert.deepEqual(messages, [
    { role: 'system', content: 'You are helpful' },
    { role: 'user', content: 'Hi' },
    { role: 'assistant', content: 'Hello' },
    { role: 'user', content: 'How are you?' },
  ]);
});

test('追加パラメータ（top_p, penalties, stop）が反映される', () => {
  const { body } = mod.buildRequestBody({
    message: 'Hello',
    top_p: 0.9,
    presence_penalty: 0.1,
    frequency_penalty: 0.2,
    stop: ['\n\n'],
  });
  assert.equal(body.top_p, 0.9);
  assert.equal(body.presence_penalty, 0.1);
  assert.equal(body.frequency_penalty, 0.2);
  assert.deepEqual(body.stop, ['\n\n']);
});

test('extractReply が choices[0].message.content を取り出す', () => {
  const res = {
    id: 'abc',
    choices: [ { index: 0, message: { role: 'assistant', content: 'Hi there' } } ],
  };
  const reply = mod.extractReply(res);
  assert.equal(reply, 'Hi there');
});

test('run: 正常系で reply と raw を返す', async () => {
  const response = {
    choices: [ { message: { role: 'assistant', content: 'OK' } } ],
  };
  const http = mockHttpClient(response);
  const out = await mod.run({ message: 'Ping' }, http);
  assert.equal(out.reply, 'OK');
  assert.equal(out.raw, response);
});

test('run: エラー（LM Studio 側失敗）時も例外ではなく error を返す設計は Function 側の責務', async () => {
  // 本モジュールは例外を投げる httpClient をそのまま伝播する設計。
  // n8n 側で try/catch する前提。ここでは例外が投げられることを確認。
  const http = mockHttpClient(new Error('connection refused'), true);
  let thrown = false;
  try {
    await mod.run({ message: 'Ping' }, http);
  } catch (e) {
    thrown = true;
  }
  assert.equal(thrown, true);
});

// 実行
(async () => {
  let pass = 0;
  for (const t of tests) {
    try {
      const r = t.fn();
      if (r && typeof r.then === 'function') await r; // async 対応
      console.log(`✅ ${t.name}`);
      pass++;
    } catch (e) {
      console.error(`❌ ${t.name}`);
      console.error(e && e.stack || e);
    }
  }
  const total = tests.length;
  console.log(`\n${pass}/${total} tests passed`);
  if (pass !== total) process.exit(1);
})();

