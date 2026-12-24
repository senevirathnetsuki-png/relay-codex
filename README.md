# <img src="public/relay.svg" width="32" alt=""> Relay

[中文说明](README.zh-CN.md) · [MIT](LICENSE) · [Codex SDK](https://developers.openai.com/codex/sdk/)

Run several Codex tasks against one Git checkout and watch them on a local board. Pick one or more agents for each prompt. Readers can work in parallel. The implementation agent waits for the checkout to itself.

Relay is an independent community project. It uses the official Codex SDK and your own Codex access.

## Try it locally

Use Git and Node.js 24 LTS (24.15 or later recommended). In the project directory, run

```sh
npm ci
npm run build
npm start
```

Open [127.0.0.1:4317](http://127.0.0.1:4317). Without a repository, Relay runs a simulated queue in memory. No account, model requests or workspace edits are involved. Try pausing the queue, assigning a task to two agents and cancelling one run. Stop the server with Ctrl+C.

## Connect a trusted repository

Sign in once with the bundled CLI if needed. Supply the checkout path on the command line. Relative paths resolve from the Relay directory.

```sh
npx codex login
npm start -- --repo "/path/to/project" --jobs 2
```

Choose **New task**, give it a title and instructions, then select one or more roles. For example, ask Scout and Lens to trace a setting from the preferences screen to disk and identify where an interrupted save could lose data. Each role gets its own thread with the **same instructions**. A later run does not inherit another agent's output. Open a card to read activity, results, errors and token counts.

| Agent | Focus | Requested sandbox |
| --- | --- | --- |
| Scout | Map dependencies and code paths | Read-only |
| Lens | Check behavior and regressions | Read-only |
| Probe | Examine tests and propose checks | Read-only |
| Forge | Implement and verify changes | Workspace write, opt-in |

To enable Forge, start from a clean working tree and add `--allow-writes`. Check the diff after each run. The board does not commit, merge or roll back changes for you. Cancelling stops the run and leaves existing edits in place.

```sh
npm start -- --repo "/path/to/project" --allow-writes --jobs 3 --port 4318
```

- `--jobs` accepts 1–8 concurrent runs, default 2. Jobs start in arrival order. A pending writer blocks later readers. One Relay instance manages one checkout. Avoid other writers and multiple instances for that checkout.
- **Pause queue** stops dispatch, leaving current runs active. **Run again** creates a new thread and can consume more quota. Archiving hides completed, cancelled or failed runs from the board. You can restore them from **Archive**.
- Restarting marks incomplete running tasks as failed and leaves queued work paused until you resume. Restart the demo to reset its sample data.

## Data and trust

The HTTP server listens on IPv4 loopback only. Use the exact local address printed in the terminal. It has no multi-user authentication. Do not expose it through a tunnel or proxy. Run it on a trusted machine only.

Live tasks send prompts and relevant context through Codex and consume your account's quota. Relay asks Codex to disable shell network access and web search, and never prompts for approval. Review the Codex configuration, tools, MCP servers and hooks you enable. Sandboxing shell commands does not isolate external integrations. Only use repositories you trust.

Relay saves prompts, status, final output and up to 80 recent activity entries per run in plain text in `relay-tasks.json` under `git rev-parse --absolute-git-dir`. Commands and errors may contain sensitive values. Avoid secrets. Archiving keeps these records. To clear Relay's history, stop the server and remove only that file. Codex maintains its own local history separately.

## Development

The Angular and NG-ZORRO UI lives in `src/`. The Node server, scheduler and SDK adapter live in `server/`. Run `npm test` for the queue, local HTTP policy and an offline SDK integration test using a local mock response. Rebuild after UI changes. The app works in English and simplified Chinese.

Contributions are welcome. Please provide a minimal reproduction and expected behavior for bugs. For scheduler changes, include tests for the state transitions. Remove private paths, prompts and credentials from reports.
