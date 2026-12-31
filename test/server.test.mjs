import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

let folder, server, url;
before(async () => {
  folder = await mkdtemp(join(tmpdir(), 'hausplaner-'));
  server = spawn(process.execPath, [new URL('../tools/server.mjs', import.meta.url).pathname], {
    env: { ...process.env, PORT: '0', PROJECTS: folder },
  });
  url = await new Promise((done) =>
    server.stdout.on('data', (d) => {
      const m = /http:\/\/localhost:\d+/.exec(d);
      if (m) done(m[0]);
    }),
  );
});
after(async () => {
  server.kill();
  await rm(folder, { recursive: true, force: true });
});
const JSON_HEAD = { 'content-type': 'application/json' };

test('saves, lists, backs up and deletes projects', async () => {
  const text = '{"name":"Sample"}';
  assert.equal(
    (await fetch(`${url}/api/projects/sample`, { method: 'PUT', headers: JSON_HEAD, body: text })).status,
    200,
  );
  assert.equal(await readFile(join(folder, 'sample.json'), 'utf8'), text);
  assert.deepEqual((await (await fetch(`${url}/api/projects`)).json()).projects, [{ id: 'sample', name: 'Sample' }]);
  assert.equal(
    (await fetch(`${url}/api/projects/sample`, { method: 'PUT', headers: JSON_HEAD, body: '{broken' })).status,
    400,
  );
  assert.equal((await fetch(`${url}/api/projects/sample`, { method: 'DELETE', headers: JSON_HEAD })).status, 200);
  assert.equal((await fetch(`${url}/api/projects/sample`)).status, 404);
  assert.equal((await readdir(join(folder, '.backups'))).length, 1);
});
test('serves only what the page needs and refuses writes from foreign pages', async () => {
  for (const w of ['package.json', 'projects/x.json', '..%2f..%2fetc/passwd', 'js/..%2fpackage.json', '.git/config'])
    assert.equal((await fetch(`${url}/${w}`)).status, 404, w);
  assert.equal((await fetch(url)).status, 200);
  assert.equal((await fetch(`${url}/api/projects/a`, { method: 'PUT', body: '{}' })).status, 415);
  for (const id of ['..%2fx', 'a.b', 'A']) assert.equal((await fetch(`${url}/api/projects/${id}`)).status, 404, id);
  const code = await new Promise((done) =>
    request(url, { headers: { host: 'evil.example' } }, (r) => {
      r.resume();
      done(r.statusCode);
    }).end(),
  );
  assert.equal(code, 403);
});
test('reports changed files', async () => {
  const c = new AbortController(),
    r = await fetch(`${url}/api/live`, { signal: c.signal }),
    l = r.body.getReader(),
    D = new TextDecoder();
  await l.read();
  await writeFile(join(folder, 'new.json'), '{}');
  let t = '';
  while (!t.includes('"new"')) t += D.decode((await l.read()).value);
  assert.match(t, /event: file\ndata: "new"/);
  c.abort();
});
