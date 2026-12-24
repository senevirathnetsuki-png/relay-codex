import { Codex } from '@openai/codex-sdk';
import { roles } from './queue.mjs';

export function codexRunner(directory, client = new Codex()) {
  return async (task, signal) => {
    const thread = client.startThread({
      workingDirectory: directory,
      sandboxMode: task.role === 'forge' ? 'workspace-write' : 'read-only',
      approvalPolicy: 'never',
      networkAccessEnabled: false,
      webSearchMode: 'disabled',
    });
    const prompt = [
      roles[task.role],
      'Answer in the language of the task.',
      task.title,
      task.prompt,
    ].join('\n\n');
    const { events } = await thread.runStreamed(prompt, { signal });
    let complete = false;
    for await (const event of events) {
      if (event.type === 'turn.failed') throw new Error(event.error.message);
      if (event.type === 'turn.completed') {
        task.tokens = event.usage.input_tokens + event.usage.output_tokens;
        complete = true;
      }
      if (event.type !== 'item.completed') continue;
      const item = event.item;
      if (item.type === 'agent_message') task.output += (task.output ? '\n\n' : '') + item.text;
      if (item.type === 'command_execution') task.log.push(item.command.slice(0, 500));
      if (item.type === 'file_change') task.log.push(...item.changes.map((c) => c.kind + ' ' + c.path));
      if (item.type === 'mcp_tool_call') task.log.push(item.server + '/' + item.tool);
      task.log = task.log.slice(-80);
    }
    if (!complete) throw new Error('Codex stream ended before completion');
  };
}
