#!/usr/bin/env node
// n8n へのワークフロー自動デプロイスクリプト
// - 環境変数: N8N_BASE_URL, N8N_API_KEY, WORKFLOW_FILE (省略時: workflows/lmstudio-chatbot.json)
// - 既存名があれば PATCH、なければ POST で作成

const fs = require('fs');
const path = require('path');

async function main() {
  const baseUrl = process.env.N8N_BASE_URL;
  const apiKey = process.env.N8N_API_KEY;
  const file = process.env.WORKFLOW_FILE || 'workflows/lmstudio-chatbot.json';

  if (!baseUrl || !apiKey) {
    throw new Error('N8N_BASE_URL と N8N_API_KEY を環境変数で指定してください');
  }
  const abs = path.resolve(file);
  if (!fs.existsSync(abs)) throw new Error(`Workflow ファイルが見つかりません: ${abs}`);

  const workflow = JSON.parse(fs.readFileSync(abs, 'utf8'));
  if (!workflow.name || !workflow.nodes || !workflow.connections) {
    throw new Error('Workflow JSON の形式が不正です（name/nodes/connections 必須）');
  }

  const headers = {
    'Content-Type': 'application/json',
    'X-N8N-API-KEY': apiKey,
  };

  // 既存 workflow を一覧取得し、同名があれば上書き
  const listRes = await fetch(`${baseUrl.replace(/\/$/, '')}/rest/workflows`, { headers });
  if (!listRes.ok) {
    const text = await listRes.text();
    throw new Error(`一覧取得に失敗: ${listRes.status} ${text}`);
  }
  const list = await listRes.json();
  const existing = Array.isArray(list) ? list.find(w => w.name === workflow.name) : undefined;

  const activate = String(process.env.ACTIVATE_ON_DEPLOY || '').toLowerCase() === 'true';

  if (existing) {
    // 更新
    const patchBody = {
      name: workflow.name,
      nodes: workflow.nodes,
      connections: workflow.connections,
      settings: workflow.settings || {},
      staticData: workflow.staticData || {},
      tags: workflow.tags || [],
      active: activate ? true : (workflow.active || false),
    };
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/rest/workflows/${existing.id}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify(patchBody),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`更新に失敗: ${res.status} ${text}`);
    }
    const out = await res.json();
    console.log(`Updated workflow: id=${out.id} name="${out.name}"`);
  } else {
    // 新規作成
    const postBody = {
      name: workflow.name,
      nodes: workflow.nodes,
      connections: workflow.connections,
      settings: workflow.settings || {},
      staticData: workflow.staticData || {},
      tags: workflow.tags || [],
      active: activate ? true : (workflow.active || false),
    };
    const res = await fetch(`${baseUrl.replace(/\/$/, '')}/rest/workflows`, {
      method: 'POST',
      headers,
      body: JSON.stringify(postBody),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`作成に失敗: ${res.status} ${text}`);
    }
    const out = await res.json();
    console.log(`Created workflow: id=${out.id} name="${out.name}"`);
  }
}

// Node 18+ で fetch が存在する前提
if (typeof fetch !== 'function') {
  console.error('このスクリプトは Node 18+ の fetch API を想定しています。');
  process.exit(2);
}

main().catch((e) => {
  console.error(e && e.stack || e);
  process.exit(1);
});
