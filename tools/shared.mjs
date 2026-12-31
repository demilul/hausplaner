// Find and read project files. Given as a path or just a name: "my-house" means projects/my-house.json, "demo-house" otherwise demo/house.json
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readProject } from '../js/format.js';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'),
  PROJECTS = resolve(process.env.PROJECTS || join(ROOT, 'projects'));
export const short = (p) => {
  const r = relative(process.cwd(), p);
  return r && !r.startsWith('..') ? r : p;
};
export function findFile(name) {
  const l = [
      resolve(name),
      join(PROJECTS, `${name}.json`),
      join(PROJECTS, name),
      join(ROOT, 'demo', `${name.replace(/^demo-/, '')}.json`),
    ],
    p = l.find((q) => q.endsWith('.json') && existsSync(q));
  if (p) return p;
  console.error(`The file “${name}” does not exist. Available: ${all().map(short).join(', ')}`);
  process.exit(2);
}
export const ownFiles = () =>
  existsSync(PROJECTS)
    ? readdirSync(PROJECTS)
        .filter((n) => n.endsWith('.json') && !n.startsWith('.'))
        .sort()
        .map((n) => join(PROJECTS, n))
    : [];
export const all = () => [...ownFiles(), join(ROOT, 'demo/house.json'), join(ROOT, 'demo/room.json')];
// Reads and checks a file: { plan, errors }, plan = null for broken JSON
export function load(path) {
  const t = readFileSync(path, 'utf8');
  let j;
  try {
    j = JSON.parse(t);
  } catch (e) {
    const n = Number(/position (\d+)/.exec(e.message)?.[1]),
      z = Number.isFinite(n) ? `, line ${t.slice(0, n).split('\n').length}` : '';
    return { plan: null, errors: [{ where: 'File', text: `is not valid JSON${z}: ${e.message}` }] };
  }
  return readProject(j);
}
export function planOrExit(name) {
  if (!name) {
    console.error(`Please name a project file, for example ${short(all()[0])}`);
    process.exit(2);
  }
  const p = findFile(name),
    { plan, errors } = load(p);
  for (const f of errors) console.error(`Error in ${short(p)}: ${f.where}: ${f.text}`);
  if (!plan) process.exit(1);
  return { plan, path: p };
}
