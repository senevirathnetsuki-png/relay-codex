import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

const types = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.svg': 'image/svg+xml',
};

export function serve(queue, info, root) {
  return createServer(async (req, res) => {
    const host = '127.0.0.1:' + req.socket.localPort;
    const reply = (status, body) =>
      res
        .writeHead(status, {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
        })
        .end(JSON.stringify(body));
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host))
      return reply(403, 'Local origin required');

    const { pathname, searchParams } = new URL(req.url, 'http://' + host);
    if (pathname === '/api' && req.method === 'POST') {
      if (req.headers.origin !== 'http://' + host || req.headers['content-type'] !== 'application/json')
        return reply(403, 'Local JSON request required');
      let body = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 80000) return reply(413, 'Payload too large');
      }
      try {
        queue.action(JSON.parse(body));
      } catch (error) {
        return reply(400, error.message);
      }
      return reply(200, true);
    }
    if (req.method !== 'GET') return reply(405, 'Method not allowed');
    if (pathname === '/api') {
      const selected = Number(searchParams.get('id'));
      const tasks = queue.tasks.map(({ log, output, prompt, ...task }) => ({
        ...task,
        prompt: prompt.slice(0, 180),
        last: log.at(-1),
        ...(selected === task.id && { log, output, prompt }),
      }));
      return reply(200, {
        ...info,
        tasks,
        paused: queue.paused,
        writable: queue.writable,
        limit: queue.limit,
      });
    }
    const file = pathname === '/' ? 'index.html' : pathname.slice(1);
    const mime = types[extname(file)];
    if (!mime || !/^[\w.-]+$/.test(file)) return reply(404, 'Not found');
    let content;
    try {
      content = readFileSync(join(root, file));
    } catch {
      return reply(404, 'Not found');
    }
    res
      .writeHead(200, {
        'Content-Type': mime + '; charset=utf-8',
        'X-Frame-Options': 'DENY',
        'Content-Security-Policy':
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
      })
      .end(content);
  });
}
