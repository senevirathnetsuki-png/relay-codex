import test from 'node:test';
import assert from 'node:assert/strict';
import { Queue } from '../server/queue.mjs';
import { serve } from '../server/http.mjs';

test('loopback API rejects foreign writes and serves only the selected run detail', async (t) => {
  const queue = new Queue({
    run: async (task) => {
      task.output = 'result';
    },
  });
  const server = serve(queue, { demo: true }, 'public');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  const post = (site, body) =>
    fetch(origin + '/api', {
      method: 'POST',
      headers: { origin: site, 'content-type': 'application/json' },
      body,
    });
  const create = JSON.stringify({ action: 'create', title: 'Hello', prompt: 'Check', roles: ['probe'] });
  assert.equal((await post('https://example.org', create)).status, 403);
  assert.equal((await post(origin, 'bad json')).status, 400);
  assert.equal((await post(origin, create)).status, 200);
  assert.equal(queue.tasks.length, 1);
  const list = await (await fetch(origin + '/api')).json();
  assert.equal(list.tasks[0].output, undefined);
  const detail = await (await fetch(origin + '/api?id=1')).json();
  assert.equal(detail.tasks[0].output, 'result');
  assert.equal((await fetch(origin + '/relay.svg')).status, 200);
  assert.equal((await fetch(origin + '/server/index.mjs')).status, 404);
});
