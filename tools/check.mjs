// Checks project files. Error = the format is wrong (exit code 1). Hint = the plan is readable, but something blocks, overlaps or is missing
// npm run check [-- file …] [--json] [--write]   without a file: everything in projects/ and the demos. --write puts the file into standard form
import { writeFileSync } from 'node:fs';
import { writeProject } from '../js/format.js';
import { checkProject } from '../js/review.js';
import { all, findFile, short, load } from './shared.mjs';

const arg = process.argv.slice(2),
  json = arg.includes('--json'),
  files = arg.filter((a) => !a.startsWith('--')),
  out = [];
let failed = false;
for (const p of files.length ? files.map(findFile) : all()) {
  const { plan, errors } = load(p),
    hints = plan ? checkProject(plan) : [];
  failed ||= errors.length > 0;
  out.push({ file: short(p), errors, hints });
  if (!json) {
    console.log(`${short(p)}: ${errors.length ? `${errors.length} errors` : 'Format OK'}, ${hints.length} hints`);
    for (const f of errors) console.log(`  Error  ${f.where}: ${f.text}`);
    for (const h of hints)
      console.log(`  Hint   ${h.room ? `[${h.room}] ` : ''}${h.text}${h.furniture ? ` (${h.furniture})` : ''}`);
  }
  if (arg.includes('--write')) {
    if (errors.length) console.log('  not rewritten, fix the errors first');
    else writeFileSync(p, writeProject(plan));
  }
}
if (json) console.log(JSON.stringify(out, null, 2));
process.exitCode = failed ? 1 : 0;
