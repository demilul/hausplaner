// Lists all furniture types, wall items, floorings and extra fields.   npm run catalog
import { EXTRAS } from '../js/catalog.js';
import { catalogText } from '../js/ai.js';

console.log(`Sizes: width×depth×height in cm\n\n${catalogText()}\n\nExtra fields for furniture:`);
for (const [k, e] of Object.entries(EXTRAS))
  console.log(`- ${k} (${e.valueType}${e.types.length ? `, for ${e.types.join(', ')}` : ', for all'}): ${e.text}`);
