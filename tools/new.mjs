// Creates a project in projects/.   npm run new -- "My house" [house|room|demo-house|demo-room]
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { writeProject } from '../js/format.js';
import { emptyRoom, emptyHouse, newId } from '../js/remodel.js';
import { ROOT, PROJECTS, ownFiles, short, load } from './shared.mjs';

const [name = 'My house', type = 'house'] = process.argv.slice(2),
  choice = {
    house: () => emptyHouse(name),
    room: () => emptyRoom(name),
    'demo-house': () => load(join(ROOT, 'demo/house.json')).plan,
    'demo-room': () => load(join(ROOT, 'demo/room.json')).plan,
  }[type];
if (!choice) {
  console.error('Templates are house, room, demo-house and demo-room');
  process.exit(2);
}
const plan = choice();
plan.name = name;
mkdirSync(PROJECTS, { recursive: true });
const id = newId(
    ownFiles().map((p) => ({ id: basename(p, '.json') })),
    name,
  ),
  target = join(PROJECTS, `${id}.json`);
writeFileSync(target, writeProject(plan), { flag: 'wx' });
console.log(`${short(target)}\nView: npm start, then http://localhost:4173/#${id}/house`);
