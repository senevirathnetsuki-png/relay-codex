import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { Queue, validate } from '../server/queue.mjs';
import { codexRunner } from '../server/agent.mjs';

const request = (...roles) => ({ action: 'create', title: 'Inspect API', prompt: 'Trace it', roles });

test('validate roles at the HTTP boundary, including retries without write access', () => {
  for (const roles of [[], ['toString'], ['forge'], ['lens', 'lens'], ['bad']]) {
    assert.throws(() => validate(request(...roles), false));
  }
  assert.throws(() => validate({ ...request('scout'), prompt: '   ' }, false));
  const queue = new Queue({
    tasks: [{ id: 4, role: 'forge', status: 'done', ended: 10, title: 'T', prompt: 'P' }],
  });
  assert.throws(() => queue.action({ action: 'retry', id: 4 }), /disabled/);
});

test('parallel readers respect the limit and writers run exclusively in FIFO order', async () => {
  const finish = {};
  const queue = new Queue({
    writable: true,
    run: (t) =>
      new Promise((resolve) => {
        finish[t.id] = resolve;
      }),
  });
  const ids = () => [...queue.running.keys()];
  queue.action(request('scout', 'lens', 'probe', 'forge'));
  queue.action(request('lens'));
  assert.deepEqual(ids(), [1, 2]);
  finish[2]();
  await tick();
  assert.deepEqual(ids(), [1, 3]);
  finish[3]();
  await tick();
  assert.deepEqual(ids(), [1]);
  finish[1]();
  await tick();
  assert.deepEqual(ids(), [4]);
  finish[4]();
  await tick();
  assert.deepEqual(ids(), [5]);
  finish[5]();
  await tick();
  assert.ok(queue.tasks.every((t) => t.status === 'done'));
});

test('pause, cancel before dispatch, cancel during execution, retry and archive', async () => {
  const queue = new Queue({
    run: (_, signal) => new Promise((resolve) => signal.addEventListener('abort', resolve)),
  });
  queue.action({ action: 'pause' });
  queue.action(request('lens', 'probe'));
  assert.equal(queue.running.size, 0);
  queue.action({ action: 'cancel', id: 1 });
  queue.action({ action: 'resume' });
  assert.deepEqual([...queue.running.keys()], [2]);
  queue.action({ action: 'cancel', id: 2 });
  await tick();
  assert.ok(queue.tasks.every((t) => t.status === 'cancelled'));
  queue.action({ action: 'archive', id: 1 });
  assert.equal(queue.tasks[0].archived, true);
  queue.action({ action: 'retry', id: 1 });
  assert.equal(queue.tasks[2].role, 'lens');
  assert.equal(queue.tasks[2].status, 'running');
  queue.action({ action: 'cancel', id: 3 });
  await tick();
});

test('restart never spends quota or silently re-enables writes', async () => {
  const queue = new Queue({
    tasks: [
      { id: 1, status: 'running', role: 'probe' },
      { id: 2, status: 'queued', role: 'forge' },
      { id: 3, status: 'queued', role: 'lens' },
    ],
    run: async () => {},
  });
  assert.equal(queue.paused, true);
  assert.equal(queue.tasks[0].status, 'failed');
  assert.equal(queue.running.size, 0);
  queue.action({ action: 'resume' });
  await tick();
  assert.equal(queue.tasks[1].status, 'failed');
  assert.equal(queue.tasks[2].status, 'done');
});

test('stream adapter consumes public events and omits reasoning and raw command output', async () => {
  const calls = [];
  const client = {
    startThread(opts) {
      calls.push(opts);
      return {
        runStreamed: async (prompt, { signal }) => {
          assert.match(prompt, /Trace it/);
          assert.ok(signal instanceof AbortSignal);
          return {
            events: [
              { type: 'item.completed', item: { type: 'reasoning', text: 'private' } },
              {
                type: 'item.completed',
                item: { type: 'command_execution', command: 'git status', aggregated_output: 'private' },
              },
              { type: 'item.completed', item: { type: 'agent_message', text: 'Clean' } },
              { type: 'turn.completed', usage: { input_tokens: 7, output_tokens: 4 } },
            ],
          };
        },
      };
    },
  };
  const queue = new Queue({ run: codexRunner('/repo', client), writable: true });
  queue.action(request('scout', 'forge'));
  await tick();
  assert.deepEqual(
    calls.map((c) => c.sandboxMode),
    ['read-only', 'workspace-write'],
  );
  for (const task of queue.tasks) {
    assert.equal(task.output, 'Clean');
    assert.deepEqual(task.log, ['git status']);
    assert.equal(task.tokens, 11);
  }
});

test('an interrupted or failed stream frees the slot and records a useful error', async () => {
  const events = [[{ type: 'turn.failed', error: { message: 'Not signed in' } }], []];
  const client = { startThread: () => ({ runStreamed: async () => ({ events: events.shift() }) }) };
  const queue = new Queue({ limit: 1, run: codexRunner('/repo', client) });
  queue.action(request('scout', 'probe'));
  await tick();
  assert.equal(queue.tasks[0].error, 'Not signed in');
  assert.match(queue.tasks[1].error, /before completion/);
  assert.equal(queue.running.size, 0);
});
