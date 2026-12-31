// Describes a project in words: rooms, walls with doors and windows, space taken by furniture, hints.   npm run report -- file [room]
import { report } from '../js/report.js';
import { planOrExit } from './shared.mjs';

const [name, room] = process.argv.slice(2),
  { plan } = planOrExit(name);
if (room && !plan.rooms.some((r) => r.id === room)) {
  console.error(`The room “${room}” does not exist. Available: ${plan.rooms.map((r) => r.id).join(', ')}`);
  process.exit(2);
}
console.log(report(plan, room || null));
