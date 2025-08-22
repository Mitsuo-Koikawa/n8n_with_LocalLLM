// LM Studio × n8n チャットボット用のテスト可能なロジック
// n8n の Function ノード相当の処理を関数化し、ユニットテストで検証できるようにする。

function buildMessages({ system, history, message }) {
  const messages = [];
  if (system) messages.push({ role: 'system', content: String(system) });
  if (Array.isArray(history)) {
    for (const m of history) {
      if (
        m &&
        ['system', 'user', 'assistant'].includes(m.role) &&
        typeof m.content === 'string'
      ) {
        messages.push({ role: m.role, content: m.content });
      }
    }
  }
  messages.push({ role: 'user', content: String(message) });
  return messages;
}

function buildRequestBody(input) {
  const {
    message,
    system,
    history,
    temperature = 0.7,
    max_tokens = 512,
    model = 'local-model',
    stop,
    top_p,
    presence_penalty,
    frequency_penalty,
  } = input || {};

  if (!message) {
    return { error: 'Missing "message" in request body.' };
  }

  const body = {
    model,
    messages: buildMessages({ system, history, message }),
    temperature,
    max_tokens,
    stream: false,
  };

  if (stop !== undefined) body.stop = stop;
  if (typeof top_p === 'number') body.top_p = top_p;
  if (typeof presence_penalty === 'number') body.presence_penalty = presence_penalty;
  if (typeof frequency_penalty === 'number') body.frequency_penalty = frequency_penalty;

  return { body };
}

function extractReply(res) {
  return (
    (res &&
      res.choices &&
      res.choices[0] &&
      res.choices[0].message &&
      res.choices[0].message.content) || ''
  );
}

// httpClient は (options) => Promise<response> を想定
async function run(input, httpClient) {
  const built = buildRequestBody(input);
  if (built.error) return { error: built.error };

  const req = {
    method: 'POST',
    url: 'http://localhost:1234/v1/chat/completions',
    json: true,
    body: built.body,
    headers: {},
  };

  const res = await httpClient(req);
  const reply = extractReply(res);
  return { reply, raw: res };
}

module.exports = {
  buildMessages,
  buildRequestBody,
  extractReply,
  run,
};

