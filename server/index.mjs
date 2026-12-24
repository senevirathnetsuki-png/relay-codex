import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync, renameSync, existsSync, realpathSync } from 'node:fs';
import { join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Queue } from './queue.mjs';
import { codexRunner } from './agent.mjs';
import { examples, simulate } from './demo.mjs';
import { serve } from './http.mjs';

const { values } = parseArgs({
  options: {
    repo: { type: 'string' },
    'allow-writes': { type: 'boolean' },
    port: { type: 'string', default: '4317' },
    jobs: { type: 'string', default: '2' },
  },
});
const port = Number(values.port);
const limit = Number(values.jobs);
if (!Number.isInteger(limit) || limit < 1 || limit > 8) throw new Error('Use --jobs 1 to 8');
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port');
const root = fileURLToPath(new URL('../dist/relay/browser/', import.meta.url));
if (!existsSync(join(root, 'index.html'))) throw new Error('Run npm run build first');

const demo = values.repo === undefined;
let repo = 'atlas-web';
let options;
if (demo) {
  options = { tasks: examples(), run: simulate, writable: true };
} else {
  const git = (flag) =>
    execFileSync('git', ['-C', values.repo, 'rev-parse', flag], { encoding: 'utf8' }).trim();
  const dir = realpathSync(git('--show-toplevel'));
  repo = basename(dir);
  const file = join(git('--absolute-git-dir'), 'relay-tasks.json');
  options = {
    run: codexRunner(dir),
    writable: !!values['allow-writes'],
    tasks: existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : [],
    save(tasks) {
      writeFileSync(file + '.tmp', JSON.stringify(tasks), { mode: 0o600 });
      renameSync(file + '.tmp', file);
    },
  };
}
const queue = new Queue({ ...options, limit });
if (demo) queue.action({ action: 'resume' });
const server = serve(queue, { repo, demo }, root);
server.listen(port, '127.0.0.1', () => {
  console.log('Relay · ' + (demo ? 'demo' : repo) + ' · http://127.0.0.1:' + port);
});
function stop() {
  queue.paused = true;
  server.close();
  for (const controller of queue.running.values()) controller.abort();
}
process.once('SIGINT', stop);
process.once('SIGTERM', stop);
