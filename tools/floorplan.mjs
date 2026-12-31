// Draws every level as SVG into output/.   npm run floorplan -- file [level]
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { setPlan } from '../js/plan.js';
import { svgFile } from '../js/drawing.js';
import { ROOT, short, planOrExit } from './shared.mjs';

const [name, level] = process.argv.slice(2),
  { plan, path } = planOrExit(name);
setPlan(plan);
mkdirSync(join(ROOT, 'output'), { recursive: true });
const da = plan.levels.filter((g) => !level || g.id === level);
if (!da.length) {
  console.error(`The level “${level}” does not exist. Available: ${plan.levels.map((g) => g.id).join(', ')}`);
  process.exit(2);
}
for (const g of da) {
  const z = join(ROOT, 'output', `${basename(path, '.json')}-${g.id}.svg`);
  writeFileSync(z, svgFile(plan, g.id));
  console.log(short(z));
}
