export const roles = {
  scout: 'Map the relevant code and dependencies. Report concrete findings with file paths.',
  lens: 'Review the code for correctness and regressions. Rank actionable findings and cite files.',
  probe:
    'Examine the tests, identify gaps and propose reproducible checks. Run safe checks when possible.',
  forge: 'Implement the requested change with a small patch. Verify it and summarize changed files.',
};

export function validate(input, writable) {
  if (
    typeof input?.title !== 'string' ||
    !input.title.trim() ||
    input.title.length > 96 ||
    typeof input.prompt !== 'string' ||
    !input.prompt.trim() ||
    input.prompt.length > 12000 ||
    !Array.isArray(input.roles) ||
    !input.roles.length ||
    input.roles.length > 4 ||
    new Set(input.roles).size !== input.roles.length ||
    !input.roles.every((r) => typeof r === 'string' && Object.hasOwn(roles, r))
  ) {
    throw new Error('Invalid title, prompt or role selection');
  }
  if (!writable && input.roles.includes('forge')) throw new Error('Write access disabled');
  return { title: input.title.trim(), prompt: input.prompt.trim(), roles: input.roles };
}

export class Queue {
  running = new Map();
  constructor({ run, limit = 2, tasks = [], writable = false, save = () => {} }) {
    Object.assign(this, { run, limit, tasks, writable, save });
    this.paused = tasks.some((t) => t.status === 'queued');
    for (const task of tasks.filter((t) => t.status === 'running')) {
      Object.assign(task, { status: 'failed', error: 'Server interrupted', ended: Date.now() });
    }
    this.save(tasks);
  }

  action({ action, id, ...input }) {
    const task = this.tasks.find((t) => t.id === id);
    switch (action) {
      case 'create':
      case 'retry': {
        if (action === 'retry') {
          if (!task?.ended) throw new Error('Run has not ended');
          input = { ...task, roles: [task.role] };
        }
        const { roles, title, prompt } = validate(input, this.writable);
        for (const role of roles) {
          this.tasks.push({
            id: (this.tasks.at(-1)?.id ?? 0) + 1,
            role,
            title,
            prompt,
            created: Date.now(),
            status: 'queued',
            log: [],
            output: '',
            tokens: 0,
          });
        }
        break;
      }
      case 'pause':
        this.paused = true;
        break;
      case 'resume':
        this.paused = false;
        break;
      case 'cancel':
        if (task?.status === 'queued') Object.assign(task, { status: 'cancelled', ended: Date.now() });
        else if (this.running.has(id)) this.running.get(id).abort();
        else throw new Error('Run is not active');
        break;
      case 'archive':
        if (!task?.ended) throw new Error('Run has not ended');
        task.archived = !task.archived;
        break;
      default:
        throw new Error('Unknown action');
    }
    this.pump();
  }

  pump() {
    // FIFO. A writer is a barrier, including while it waits for earlier readers.
    while (!this.paused && this.running.size < this.limit) {
      const task = this.tasks.find((t) => t.status === 'queued');
      if (
        !task ||
        (task.role === 'forge' && this.running.size) ||
        this.tasks.some((t) => t.status === 'running' && t.role === 'forge')
      )
        break;
      if (task.role === 'forge' && !this.writable) {
        Object.assign(task, { status: 'failed', error: 'Write access disabled', ended: Date.now() });
        continue;
      }
      const controller = new AbortController();
      this.running.set(task.id, controller);
      Object.assign(task, { status: 'running', started: Date.now() });
      this.execute(task, controller.signal);
    }
    this.save(this.tasks);
  }

  async execute(task, signal) {
    try {
      await this.run(task, signal);
      task.status = 'done';
    } catch (error) {
      task.status = 'failed';
      if (!signal.aborted) task.error = error.message;
    } finally {
      if (signal.aborted) task.status = 'cancelled';
      task.ended = Date.now();
      this.running.delete(task.id);
      this.pump();
    }
  }
}
