import { setTimeout as delay } from 'node:timers/promises';

export function examples() {
  return [
    [
      'scout',
      'Map the routing layer',
      'Trace lazy routes and identify shared entry points.',
      'Mapped 12 routes. Settings and reports use lazy imports.',
    ],
    [
      'probe',
      'Check keyboard navigation',
      'Review focus order and Escape handling in the command palette.',
      'Focus returns to the trigger. Add a regression check for nested dialogs.',
    ],
    [
      'lens',
      'Review session renewal',
      'Look for overlapping token refreshes when several requests expire together.',
    ],
    ['scout', 'Trace the event pipeline', 'Follow a task from the queue to its first streamed update.'],
    [
      'probe',
      'Test offline recovery',
      'Cover the disconnect and reconnect paths with deterministic fixtures.',
    ],
    ['forge', 'Simplify task filters', 'Keep selected filters in the URL and remove duplicate state.'],
  ].map(([role, title, prompt, output], i) => {
    const created = Date.now() - (6 - i) * 60000;
    return {
      id: i + 1,
      title,
      prompt,
      role,
      created,
      tokens: 0,
      log: [],
      output: output || '',
      ...(output
        ? { status: 'done', started: created, ended: created + 25000 + i * 6000 }
        : { status: 'queued' }),
    };
  });
}

export async function simulate(task, signal) {
  task.log.push('demo / reading task');
  await delay(task.id <= 4 ? 45000 : 2000, null, { signal });
  task.log.push('demo / simulating ' + task.role);
  await delay(task.id <= 4 ? 40000 : 2500, null, { signal });
  task.output = 'Demo complete. No model was called and no files were changed.';
}
