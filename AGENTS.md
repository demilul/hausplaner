# Hausplaner: guide for AI assistants

Hausplaner is a 3D house and room planner that runs in the browser without a build step. You are helping a person with their house or room. Almost every request ("put the sofa by the window", "draw my floor plan", "does a 2 m wardrobe fit?") is solved by **editing one JSON file in `projects/`**. You do not need to touch the program in `js/` for that.

Answer in the language the person writes in. The interface, the field names and the commands are English.

## How to work

1. **Find the project.** `ls projects/`. The folder is in `.gitignore`, so some tools hide it from search; open it directly. If there is none yet: `npm run new -- "My house" house` (templates: `house`, `room`, `demo-house`, `demo-room`).
2. **Understand it.** `npm run report -- my-house` describes everything in words: rooms, walls with their number, compass direction, doors and windows, and the area each piece of furniture takes up. Add a room id for a single room: `npm run report -- my-house living`.
3. **Change it.** Edit the file, one entry per line. Touch only what was asked for. Keep existing `id`s.
4. **Check it.** `npm run check -- my-house`. Always fix errors (wrong format). Fix hints ("overlaps with", "blocks the door", "sticks into the wall") or mention them if the person wants it that way.
5. **Look at it.** `npm start`, then `http://localhost:4173/#my-house/living`. If the server is already running, your change shows up in the browser by itself, and the person can take it back there with "Undo". No browser? `npm run floorplan -- my-house` draws every level as SVG into `output/`.
6. **Say what you did**, with sizes, and which sizes you only assumed.

The person may be moving furniture in the browser at the same time, so read the file again right before every change. Older versions are in `projects/.backups/`.

There is nothing to install: only Node 20 or newer, no packages, no build. It also works without file access: under "Plan with AI" in the browser, the person copies a text with all the rules and their project into the chat and pastes your answer (the **whole** JSON file in one code block) back in.

## Coordinates, the most important part

- All sizes in **cm**. Convert feet and inches (1 in = 2.54 cm). Plan from above: **x to the right, z down**. Colors as `"#rrggbb"`.
- **Rooms** are placed in house coordinates and have **clear inner dimensions**. You do not draw walls: `outer_wall` wraps around the rooms, and the gap between two rooms is the inner wall. If a room starts at x 40 and is 400 wide, the next one starts at 40 + 400 + 12 = 452 (with a 12 cm inner wall).
- **Wall numbers** for a rectangle: **0 top, 1 right, 2 bottom, 3 left**. With `corners`, every wall counts, clockwise from the top left corner.
- **`pos`** on a wall counts from the **left** corner as seen when you stand in the room facing the wall. On the plan, `pos` therefore runs to the right on wall 0, down on wall 1, to the **left** on wall 2 and **up** on wall 3. To convert: wall 2 → `pos = room width − x of the right edge`, wall 3 → `pos = room length − z of the bottom edge`.
- **Furniture** is placed in room coordinates: `x`, `z` = **center of the piece**, measured from the top left corner of the room. `width` and `depth` apply before rotating.
- **`rotation`** is clockwise and says where the **back** points: 0 up, 90 right, 180 down, 270 left.

| Against which wall | rotation | flush | takes up along the wall |
|---|---|---|---|
| 0 top | 0 | `z = depth/2` | x ± width/2 |
| 1 right | 90 | `x = room width − depth/2` | z ± width/2 |
| 2 bottom | 180 | `z = room length − depth/2` | x ± width/2 |
| 3 left | 270 | `x = depth/2` | z ± width/2 |

## The file

The smallest useful example, a room with a window, a door and a bed:

```json
{
  "format": "hausplaner/1",
  "name": "My room",
  "roof": { "type": "none" },
  "levels": [
    { "id": "ground", "name": "Apartment", "short": "Ap", "height": 250 }
  ],
  "rooms": [
    { "id": "bedroom", "level": "ground", "name": "Bedroom", "x": 0, "z": 0, "width": 400, "length": 350, "flooring": "oak" }
  ],
  "wall_items": [
    { "id": "window-1", "room": "bedroom", "wall": 0, "type": "window", "pos": 130, "width": 140, "height": 120, "bottom": 90, "panes": 2 },
    { "id": "door-1", "room": "bedroom", "wall": 2, "type": "door", "pos": 20, "width": 88 }
  ],
  "furniture": [
    { "id": "bed-1", "room": "bedroom", "type": "bed", "x": 103, "z": 175, "rotation": 270 }
  ]
}
```

A complete house with two levels is in `demo/house.json`, a single room in `demo/room.json`. All fields with limits and defaults: `schema/project.schema.json` (JSON Schema). Whatever is missing gets its default. The check reports unknown fields.

**Project:** `format`, `name`, `note` (free text, good for assumptions), `outer_wall` (36), `inner_wall` (12), `north` (compass direction of the top of the plan: 0 north, 90 east, 180 south, 270 west), `facade`, `location` {`lat`, `lon`} for the position of the sun.

**`levels`** from bottom to top: `id`, `name`, `short`, `height` (clear ceiling height), `slab` (thickness of the slab above).

**`rooms`**: `id`, `level`, `name`, either `x`, `z`, `width`, `length` or, for L-shapes, `corners` [[x, z], …] clockwise from the top left corner, horizontal and vertical walls only. Also `flooring`, `wall_color`, `walls` {"0": "#…"} for single walls, `tiles` {`type`, `height`}, `outdoor: true` for balconies and patios. Two rooms that touch without a gap are openly connected.

**`wall_items`**: `id`, `room`, `wall`, `type`, `pos`, `bottom`.
- Openings (`door`, `front_door`, `passage`, `window`, `tilt_window`, `fixed_window`, `patio_door`, `sliding_door`): `pos` = **left edge**, plus `width`, `height`. `hinge` = side of the hinges (`left` or `right`), `opens` = `inside` (into this room) or `outside`, `panes` 1 or 2.
- A door between two rooms belongs to **only one** of them. The other one gets it automatically.
- `outlet`, `network`, `light_switch`: `pos` = **center**, `count`. `pipe`: `medium` (power, network, water, heating, drain), vertical from `bottom` to `top`.

**`stairs`** in house coordinates: `level` = lower level, `x`, `z`, `width`, `length` = footprint, `type` `straight` or `u` (two flights with a landing), `direction` = walking direction at the first step (`top`, `right`, `bottom`, `left`), `turn` (`left`, `right`). The hole in the slab is made automatically. Above and below, the footprint must lie completely inside one room. Usual sizes: straight 100 × 380, u 200 × 250. With `u`, the exit at the top is on the same side as the first step at the bottom.

**`roof`**: `type` `flat`, `gable`, `shed`, `none`; `ridge` `x` (across the plan) or `z`; `pitch`; `overhang`; `habitable: true` if the top level sits under the slope, then `knee_wall` = wall height at the eaves. There are no roof windows or dormers.

**`neighbors`**: houses that cast shadows, with `x`, `z`, `width`, `length`, `eaves`, `ridge_height`, `ridge`.

**`furniture`**: `id`, `room`, `type`, `x`, `z`, `rotation`, `width`, `depth`, `height`, `bottom` (bottom edge above the floor), `color`, `name`, `parked: true` (belongs to the room but is not placed in it). `npm run catalog` shows all types with their usual sizes and the extra fields such as `open`, `front`, `sink`, `on`.

- Something **on top of** furniture: `bottom` = `bottom` + `height` of the piece below, with x and z inside its area.
- **Wall-mounted furniture** (picture, wall cabinet, wall shelf, mirror): flush as in the table, plus `bottom`.
- **Ceiling lamps**: `bottom` = ceiling height − `height` of the lamp.
- Allowed to overlap on purpose, without a hint: rugs, chairs at a table, curtains in front of windows.

### Custom furniture from parts

If no type fits, build the piece from basic solids. `at` = center of the underside, measured from the center of the piece [right, up, front], `size` = [width, depth, height], `shape` `box`, `cylinder` or `soft_box`, `material` `matte`, `wood`, `metal`, `fabric`, `glass`, plus `color`, `rotation` [x, y, z] in degrees, `rounding` (soft_box), `top` (cylinder: diameter at the top). The front is the side opposite the back.

```json
{ "id": "stool-1", "room": "bedroom", "type": "box", "name": "Stool", "width": 40, "depth": 40, "height": 46, "x": 300, "z": 100, "rotation": 0, "color": "#c9a176",
  "parts": [{ "shape": "cylinder", "at": [0, 0, 0], "size": [30, 30, 40], "material": "wood" }, { "shape": "soft_box", "at": [0, 40, 0], "size": [40, 40, 6], "rounding": 3, "material": "fabric", "color": "#5b7066" }] }
```

## Typical tasks

**Take over a floor plan from an image or PDF.** Use the dimensions written on it, do not measure in the image. Create the rooms level by level, starting at the top left, and add up x and z as you go: previous room + wall thickness. Check that the sums match the outer dimensions. Plans often show dimensions before plastering; ask if it matters. Then add doors and windows, then stairs. Draw it with `npm run floorplan` and compare it with the original. Write your assumptions into `note`.

**Furnish a room.** Start with what is fixed (doors with their swing area, windows, radiators, outlets), then large furniture against the walls, then small pieces. Rules of thumb: walkways 80 cm, 60 cm in front of cabinets and beside the bed, 75 cm behind dining chairs, 40 cm from sofa to coffee table, desk sideways to the window if possible.

**Does it fit?** Add the piece, run the check, and name the free distances from the report. If the person only wanted to know, take it out again.

**Variants.** Copy the file (`projects/my-house-variant-b.json`) and change `name`. Both show up in the project list.

**Light.** Set `north` and `location`. In the browser, "Sun" shows when direct sun reaches a room.

## Working on the program itself

Only if the person wants a new feature. Pure ES modules, no build, no dependencies except the bundled three.js in `vendor/`.

| File | Purpose |
|---|---|
| `js/format.js` | Read, check and write the file. Short names in the program: w, d, h, y, r, c |
| `js/catalog.js` | Furniture types, extra fields, wall items, floorings, colors. Pure data |
| `js/plan.js` | Geometry: rooms, walls, openings, roof, `geo(room)` in meters |
| `js/checks.js`, `js/review.js` | Hints for furniture and for the whole project |
| `js/place.js` | What something stands on or hangs from, snapping |
| `js/remodel.js` | Changes to the plan: moving walls, rooms, levels, templates |
| `js/report.js`, `js/drawing.js`, `js/ai.js` | Text, SVG, text for AI chats |
| `js/sun.js` | Position of the sun and sun times |
| `js/room.js`, `js/house3d.js`, `js/stage.js` | 3D: room, house, camera and light |
| `js/furniture.js`, `js/classics.js`, `js/extras.js`, `js/fixtures.js`, `js/plants.js` | 3D models of the furniture |
| `js/app.js`, `js/editor.js`, `js/store.js` | Controls, floor plan editor, saving |
| `tools/` | Server and commands for Node |

Everything up to and including `sun.js` in this list runs without a browser and is tested in `test/`.

- **New furniture type:** an entry in `CATALOG` and a function of the same name in `js/classics.js`: `name(g, w, d, h, c, it)` adds shapes in meters to the group `g`, floor at y 0, center at x 0 and z 0, back at −z. Add new extra fields to `EXTRAS`.
- Then run `npm run schema` and `npm test`. Format code with `npx prettier@3 --write .`.
- Limit every value from a project file in `js/format.js`, it may come from a stranger. Output foreign text only with `textContent` or through `esc()` in `js/drawing.js`.
- No requests to the internet, no files from other servers: Hausplaner works offline.

## Privacy

A floor plan says a lot about a home. `projects/` and `output/` are in `.gitignore`. Never add them to a commit, never upload them anywhere, and do not put real dimensions, names or addresses into examples, tests or texts of this project.
