// Local server without dependencies: serves the page and stores projects as files in projects/. Start: npm start (change the port: PORT=8080 npm start)
import { createServer } from 'node:http';
import { watch } from 'node:fs';
import { access, copyFile, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  PROJECTS = resolve(process.env.PROJECTS || join(ROOT, 'projects')),
  BACKUPS = join(PROJECTS, '.backups');
const PORT = Number(process.env.PORT ?? 4173),
  ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.md': 'text/markdown; charset=utf-8',
};
const OPEN_TYPES = /^(index\.html|style\.css|(js|vendor|demo|images|schema)\/.+)$/; // only what the page needs
await mkdir(PROJECTS, { recursive: true });

const HEADERS = {
  'x-hausplaner': '1',
  'x-content-type-options': 'nosniff',
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
};
const reply = (res, code, text = '', type = 'text/plain; charset=utf-8') => {
  res.writeHead(code, { ...HEADERS, 'content-type': type });
  res.end(text);
};
const file = (id) => join(PROJECTS, `${id}.json`),
  exists = (p) =>
    access(p).then(
      () => true,
      () => false,
    );
const readProject = (req) =>
  new Promise((yes, no) => {
    const l = [];
    let n = 0;
    req.on('data', (d) => {
      n += d.length;
      if (n > 5e6) {
        no(new Error('too large'));
        req.destroy();
      } else l.push(d);
    });
    req.on('end', () => yes(Buffer.concat(l).toString('utf8')));
    req.on('error', no);
  });

// Before overwriting, at most one copy every ten minutes; the last 20 per project are kept
const backedUp = new Map();
async function backup(id) {
  if (Date.now() - (backedUp.get(id) || 0) < 6e5 || !(await exists(file(id)))) return;
  backedUp.set(id, Date.now());
  await mkdir(BACKUPS, { recursive: true });
  await copyFile(file(id), join(BACKUPS, `${id}--${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
  const older = (await readdir(BACKUPS)).filter((n) => n.startsWith(`${id}--`)).sort();
  for (const n of older.slice(0, -20)) await unlink(join(BACKUPS, n));
}

const listeners = new Set(),
  pending = new Map();
watch(PROJECTS, (_, name) => {
  const id = String(name || '').replace(/\.json$/, '');
  if (!String(name).endsWith('.json') || !ID.test(id)) return;
  clearTimeout(pending.get(id));
  pending.set(
    id,
    setTimeout(() => {
      for (const h of listeners) h.write(`event: file\ndata: ${JSON.stringify(id)}\n\n`);
    }, 120),
  );
});
setInterval(() => {
  for (const h of listeners) h.write(': hello\n\n');
}, 25000).unref();

async function api(req, res, path) {
  if (path === 'live') {
    res.writeHead(200, { ...HEADERS, 'content-type': 'text/event-stream' });
    res.write(': hello\n\n');
    listeners.add(res);
    req.on('close', () => listeners.delete(res));
    return;
  }
  if (path === 'projects' && req.method === 'GET') {
    const l = [];
    for (const n of await readdir(PROJECTS)) {
      const id = n.replace(/\.json$/, '');
      if (!n.endsWith('.json') || !ID.test(id)) continue;
      let name = id;
      try {
        name = String(JSON.parse(await readFile(file(id), 'utf8')).name || id).slice(0, 80);
      } catch {
        /* unreadable, show it anyway */
      }
      l.push({ id, name });
    }
    reply(res, 200, JSON.stringify({ projects: l.sort((a, b) => a.name.localeCompare(b.name, 'en')) }), TYPES['.json']);
    return;
  }
  const id = /^projects\/(.+)$/.exec(path)?.[1];
  if (!id || !ID.test(id)) {
    reply(res, 404, 'Not found');
    return;
  }
  if (req.method === 'GET') {
    if (!(await exists(file(id)))) reply(res, 404, 'Not found');
    else reply(res, 200, await readFile(file(id), 'utf8'), TYPES['.json']);
    return;
  }
  // Writing only from our own page: foreign websites cannot send this content type without permission
  if (!/^application\/json/.test(req.headers['content-type'] || '')) {
    reply(res, 415, 'application/json only');
    return;
  }
  if (req.method === 'PUT') {
    const t = await readProject(req);
    try {
      JSON.parse(t);
    } catch {
      reply(res, 400, 'Not valid JSON');
      return;
    }
    await backup(id);
    const next = join(PROJECTS, `.${id}.${process.pid}.new`);
    await writeFile(next, t);
    await rename(next, file(id));
    reply(res, 200, 'ok');
    return;
  }
  if (req.method === 'DELETE') {
    backedUp.delete(id);
    await backup(id);
    if (await exists(file(id))) await unlink(file(id));
    reply(res, 200, 'ok');
    return;
  }
  reply(res, 405, 'Not supported');
}

const server = createServer(async (req, res) => {
  try {
    // Only answer under our own name, so that no foreign site can read along through a redirected name
    const host = (req.headers.host || '').replace(/:\d+$/, '');
    if (!['localhost', '127.0.0.1', '[::1]'].includes(host)) {
      reply(res, 403, 'localhost only');
      return;
    }
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname).slice(1) || 'index.html';
    if (path.startsWith('api/')) {
      await api(req, res, path.slice(4));
      return;
    }
    const p = normalize(join(ROOT, path)),
      inside = p.startsWith(ROOT + sep)
        ? p
            .slice(ROOT.length + 1)
            .split(sep)
            .join('/')
        : '';
    if (
      req.method !== 'GET' ||
      !OPEN_TYPES.test(inside) ||
      !(await stat(p).then(
        (s) => s.isFile(),
        () => false,
      ))
    ) {
      reply(res, 404, 'Not found');
      return;
    }
    reply(res, 200, await readFile(p), TYPES[extname(p)] || 'application/octet-stream');
  } catch (e) {
    if (!res.headersSent) reply(res, 500, 'Error');
    console.error(e.message);
  }
});
server.on('error', (e) => {
  console.error(
    e.code === 'EADDRINUSE'
      ? `Port ${PORT} is in use. Is Hausplaner already running? Otherwise: PORT=4174 npm start`
      : e.message,
  );
  process.exit(1);
});
server.listen(PORT, '127.0.0.1', () =>
  console.log(
    `Hausplaner is running at http://localhost:${server.address().port}\nProjects are stored in ${PROJECTS}\nStop with Ctrl+C`,
  ),
);
