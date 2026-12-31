// Builds the text that lets any chat AI understand the project and return a changed project file. No outside connection: the text is only copied
import { WALL_ITEMS, FLOORINGS, TILES, CATALOG } from './catalog.js';
import { writeProject } from './format.js';
import { report } from './report.js';

export const catalogText = () => {
  const groups = {};
  for (const [type, k] of Object.entries(CATALOG))
    (groups[k.g] ||= []).push(`${type} (${k.name}, ${k.w}×${k.d}×${k.h}${k.y ? `, bottom edge ${k.y}` : ''})`);
  return [
    ...Object.entries(groups).map(([g, l]) => `${g}: ${l.join('; ')}`),
    `Types for wall_items: ${Object.entries(WALL_ITEMS)
      .map(([a, b]) => `${a} (${b.name})`)
      .join('; ')}`,
    `Flooring: ${Object.keys(FLOORINGS).join(', ')}. Wall tiles: ${Object.keys(TILES).join(', ')}`,
  ].join('\n');
};
export const RULES = `Rules for the file format "hausplaner/1":
- All sizes in cm, colors as "#rrggbb". Plan from above: x to the right, z down.
- Rooms are placed in house coordinates with x, z, width, length (clear inner dimensions) or with "corners" clockwise from the top left corner. Walls are made automatically: "outer_wall" cm around the rooms, and the gap between two rooms becomes the inner wall (usually "inner_wall" cm).
- Wall numbers for a rectangle: 0 top, 1 right, 2 bottom, 3 left. "pos" counts from the left corner as seen when you stand in the room facing the wall: to the left edge for doors and windows, to the center for outlets and switches. So pos runs to the right on wall 0, down on wall 1, to the left on wall 2 and up on wall 3.
- A door between two rooms is listed in only one of them, the other room gets it automatically.
- Furniture: x and z are the center of the piece, measured from the top left corner of the room. width and depth apply before rotating. rotation 0 = back against wall 0 (top), 90 = against wall 1 (right), 180 = against wall 2 (bottom), 270 = against wall 3 (left). "bottom" = height of the bottom edge above the floor.
- Flush with the wall means: rotation 0 → z = depth/2; rotation 90 → x = room width − depth/2; rotation 180 → z = room length − depth/2; rotation 270 → x = depth/2.
- Every id is unique within its list (letters a-z, digits, hyphen). Do not change existing ids.
- Doors need room to open, keep about 60 cm clear in front of cabinets and beds, and about 80 cm for walkways.`;

export const aiText = (
  p,
) => `You are helping me plan my home in “Hausplaner”. The project is a JSON file. Below you find the rules, the catalog, a description in words and the file itself. Answer in the language I write in.

When I ask for a change, reply with the complete changed JSON file in a single code block, with nothing left out, and say in two or three sentences before it what you changed. Check first that nothing overlaps and no door is blocked. I will then paste the file into Hausplaner, which checks it and reports errors.

${RULES}

Catalog of furniture types (width×depth×height in cm):
${catalogText()}

Description:
${report(p)}
Project file:
\`\`\`json
${writeProject(p)}\`\`\`

My request: `;

// Finds the JSON in a reply: in the code block or from the first to the last curly brace
export function fromReply(text) {
  const chunks = [...text.matchAll(/```(?:json)?\s*\n([\s\S]*?)```/gi)].map((m) => m[1]),
    a = text.indexOf('{'),
    b = text.lastIndexOf('}');
  if (a >= 0 && b > a) chunks.push(text.slice(a, b + 1));
  for (const t of chunks.sort((x, y) => y.length - x.length))
    try {
      const j = JSON.parse(t);
      if (j && typeof j === 'object' && !Array.isArray(j)) return j;
    } catch {
      /* next attempt */
    }
  return null;
}
