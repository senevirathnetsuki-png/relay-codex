import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { Codex } from '@openai/codex-sdk';
import { codexRunner } from '../server/agent.mjs';

// Exercise the actual CLI and SDK parser against a local Responses fixture.
test('offline SDK round trip', { timeout: 30000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'relay-fixture-'));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 3 }));
  const repo = join(dir, 'repo');
  const home = join(dir, 'codex');
  mkdirSync(home);
  execFileSync('git', ['init', '-q', repo]);
  let prompt;
  const server = createServer(async (req, res) => {
    if (!req.url.endsWith('/responses')) return res.writeHead(404).end();
    let body = '';
    for await (const chunk of req) body += chunk;
    prompt = body;
    const item = {
      type: 'message',
      role: 'assistant',
      id: 'msg_1',
      status: 'completed',
      content: [{ type: 'output_text', text: 'Relay fixture OK', annotations: [] }],
    };
    const response = {
      id: 'resp_1',
      object: 'response',
      status: 'completed',
      output: [item],
      usage: { input_tokens: 20, output_tokens: 5, total_tokens: 25 },
    };
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    for (const event of [
      { type: 'response.created', response: { ...response, status: 'in_progress', output: [] } },
      {
        type: 'response.output_item.added',
        output_index: 0,
        item: { ...item, status: 'in_progress', content: [] },
      },
      { type: 'response.output_item.done', output_index: 0, item },
      { type: 'response.completed', response },
    ])
      res.write('data: ' + JSON.stringify(event) + '\n\n');
    res.end();
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const env = { CODEX_HOME: home };
  for (const k of [
    'PATH',
    'SystemRoot',
    'TEMP',
    'TMP',
    'HOME',
    'USERPROFILE',
    'LOCALAPPDATA',
    'APPDATA',
  ]) {
    if (process.env[k]) env[k] = process.env[k];
  }
  const client = new Codex({
    env,
    config: {
      model: 'gpt-5',
      model_provider: 'fixture',
      model_providers: {
        fixture: {
          name: 'Fixture',
          wire_api: 'responses',
          base_url: 'http://127.0.0.1:' + server.address().port + '/v1',
          request_max_retries: 0,
          stream_max_retries: 0,
        },
      },
    },
  });
  const task = {
    title: 'Sample task',
    prompt: 'Inspect the directory',
    role: 'scout',
    log: [],
    output: '',
  };
  await codexRunner(repo, client)(task, AbortSignal.timeout(20000));
  assert.match(prompt, /Sample task/);
  assert.equal(task.output, 'Relay fixture OK');
  assert.equal(task.tokens, 25);
});
