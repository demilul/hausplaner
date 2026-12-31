// Where projects are stored. If tools/server.mjs is running, as files in projects/ (and changes to the files arrive right away), otherwise in the storage of this browser
import { readProject, writeProject } from './format.js';

const KEY = 'hausplaner:',
  ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const DEMOS = { 'demo-house': 'demo/house.json', 'demo-room': 'demo/room.json' };

export function createStore({ onStatus, onFile }) {
  let server = false,
    ls = null,
    fallback = new Map(),
    waiting = null,
    timer = 0,
    running = Promise.resolve(),
    last = new Map(),
    noStorage = false,
    origin2 = null;
  try {
    localStorage.setItem(`${KEY}test`, '1');
    localStorage.removeItem(`${KEY}test`);
    ls = localStorage;
  } catch {
    noStorage = true;
  }
  const isLocal = {
    get: (k) => (ls ? ls.getItem(KEY + k) : (fallback.get(k) ?? null)),
    set: (k, v) => {
      if (ls) ls.setItem(KEY + k, v);
      else fallback.set(k, v);
    },
    del: (k) => {
      if (ls) ls.removeItem(KEY + k);
      else fallback.delete(k);
    },
    keys: () =>
      ls
        ? Object.keys(ls)
            .filter((k) => k.startsWith(KEY))
            .map((k) => k.slice(KEY.length))
        : [...fallback.keys()],
  };
  const api = async (away, opt) => {
    const r = await fetch(`api/${away}`, { cache: 'no-store', ...opt });
    if (!r.ok) throw new Error(`Server ${r.status}`);
    return r;
  };
  const quiet = () =>
    onStatus(server ? 'Saved as a file' : noStorage ? 'Not saved: please save as a file' : 'Saved in this browser');

  async function start() {
    // The small server only runs on your own computer; on a website there is no need to ask for it
    if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname))
      try {
        const r = await fetch('api/projects', { cache: 'no-store' });
        server = r.ok && r.headers.get('x-hausplaner') === '1';
      } catch {
        server = false;
      }
    if (server) {
      origin2 = new EventSource('api/live');
      // A file has changed, for example by an AI. Our own saving also arrives here and is skipped
      origin2.addEventListener('file', async (e) => {
        const id = JSON.parse(e.data);
        if (!ID.test(id) || (waiting && waiting.id === id)) return;
        try {
          const t = await (await api(`projects/${id}`)).text();
          if (t !== last.get(id)) {
            last.set(id, t);
            onFile(id, t);
          }
        } catch {
          onFile(id, null);
        }
      });
      origin2.onerror = () => onStatus('Lost connection to the server');
      origin2.onopen = quiet;
    }
    quiet();
    return server;
  }
  async function list() {
    if (server) return (await (await api('projects')).json()).projects;
    return isLocal
      .keys()
      .filter((k) => k.startsWith('p/'))
      .map((k) => {
        let name = k.slice(2);
        try {
          name = JSON.parse(isLocal.get(k)).name || name;
        } catch {
          /* unreadable */
        }
        return { id: k.slice(2), name };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'en'));
  }
  async function load(id) {
    if (!ID.test(id)) return null;
    if (server) {
      if (!(await list()).some((p) => p.id === id)) return null;
      try {
        const t = await (await api(`projects/${id}`)).text();
        last.set(id, t);
        return t;
      } catch {
        return null;
      }
    }
    return isLocal.get(`p/${id}`);
  }
  async function demo(id) {
    const r = await fetch(DEMOS[id]);
    if (!r.ok) throw new Error('Demo is missing');
    return r.text();
  }
  function writeNow() {
    clearTimeout(timer);
    if (!waiting) return running;
    const { id, text } = waiting;
    waiting = null;
    last.set(id, text);
    if (!server) {
      try {
        isLocal.set(`p/${id}`, text);
        quiet();
      } catch {
        onStatus('Storage is full: please save as a file');
      }
      return running;
    }
    onStatus('Saving …');
    running = running
      .then(() => api(`projects/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: text }))
      .then(quiet, () => onStatus('Saving failed, is the server still running?'));
    return running;
  }
  addEventListener('pagehide', writeNow);
  return {
    start,
    list,
    load,
    demo,
    isDemo: (id) => !!DEMOS[id],
    get server() {
      return server;
    },
    now: writeNow,
    backup(id, plan, immediately) {
      const text = writeProject(plan);
      if (waiting && waiting.id !== id) writeNow();
      waiting = { id, text };
      clearTimeout(timer);
      if (immediately || !server) return writeNow();
      timer = setTimeout(writeNow, 350);
      return running;
    },
    async remove(id) {
      if (waiting?.id === id) {
        waiting = null;
        clearTimeout(timer);
      }
      if (server) await api(`projects/${id}`, { method: 'DELETE', headers: { 'content-type': 'application/json' } });
      else isLocal.del(`p/${id}`);
    },
    // Settings of this device, for example the last opened project
    remember(k, v) {
      try {
        isLocal.set(`x/${k}`, v);
      } catch {
        /* full */
      }
    },
    remembered: (k) => isLocal.get(`x/${k}`),
    freeId(name, da) {
      const k =
        name
          .toLowerCase()
          .replace(/ä/g, 'ae')
          .replace(/ö/g, 'oe')
          .replace(/ü/g, 'ue')
          .replace(/ß/g, 'ss')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 40) || 'project';
      let id = k,
        n = 2;
      while (da.some((p) => p.id === id)) id = `${k}-${n++}`;
      return id;
    },
    // Turns text from a file, the clipboard or storage into a checked plan
    checkText(text) {
      let j;
      try {
        j = JSON.parse(text);
      } catch (e) {
        return { plan: null, errors: [{ where: 'File', text: `is not valid JSON (${e.message})` }] };
      }
      return readProject(j);
    },
  };
}
