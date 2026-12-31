// Creates schema/project.schema.json from the catalog.   npm run schema
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FORMAT, SHAPES, MATERIALS } from '../js/format.js';
import { WALL_ITEMS, FLOORINGS, EXTRAS, TILES, CATALOG, MEDIA } from '../js/catalog.js';
import { ROOT } from './shared.mjs';

export function schema() {
  const number = (description, minimum, maximum, defaults) => ({
      type: 'number',
      description,
      minimum,
      maximum,
      ...(defaults !== undefined ? { default: defaults } : {}),
    }),
    choice = (description, l, defaults) => ({
      enum: l,
      description,
      ...(defaults !== undefined ? { default: defaults } : {}),
    }),
    text = (description) => ({ type: 'string', description }),
    boolean = (description) => ({ type: 'boolean', description });
  const color = (description) => ({ type: 'string', pattern: '^#[0-9a-fA-F]{6}$', description }),
    id = { type: 'string', pattern: '^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$', description: 'Id, unique within its list' },
    obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false }),
    list = (items, description) => ({ type: 'array', items, description });
  const VALUE_TYPES = {
      number: { type: 'number' },
      text: { type: 'string' },
      boolean: { type: 'boolean' },
      list: { type: 'array' },
      object: { type: 'object' },
    },
    three = (description) => ({ type: 'array', items: { type: 'number' }, minItems: 3, maxItems: 3, description });
  const extras = Object.fromEntries(
    Object.entries(EXTRAS).map(([k, e]) => {
      const t = e.valueType.split(' or ').map((q) => VALUE_TYPES[q]);
      return [
        k,
        {
          ...(t.length > 1 ? { anyOf: t } : t[0]),
          description: e.text + (e.types.length ? ` (for ${e.types.join(', ')})` : ''),
        },
      ];
    }),
  );
  extras.parts.items = obj(
    {
      shape: choice('Basic solid', SHAPES, 'box'),
      at: three('Center of the underside, from the center of the furniture: [right, up, front] in cm'),
      size: three('[width, depth, height] in cm'),
      color: color('Color'),
      material: choice('Surface', MATERIALS, 'matte'),
      rotation: three('Rotation around x, y, z in degrees'),
      top: number('Cylinder only: diameter at the top', 0, 2000),
      rounding: number('soft_box only: edge radius', 0, 2000, 5),
    },
    ['location', 'size'],
  );
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'Hausplaner project',
    description:
      'A house or a room with furniture. Sizes in cm, plan from above: x to the right, z down. Details in AGENTS.md',
    ...obj(
      {
        $schema: { type: 'string' },
        format: { const: FORMAT },
        name: text('Project name'),
        note: text('Free text, for example sources and assumptions'),
        outer_wall: number('Outer wall thickness', 5, 80, 36),
        inner_wall: number('Usual thickness of inner walls: the gap that new rooms get between each other', 5, 60, 12),
        north: number('Compass direction of the top of the plan, 0 = north, 90 = east', 0, 360, 0),
        facade: color('Color of the outer walls'),
        location: {
          ...obj({ width: number('Latitude', -66, 66, 51), length: number('Longitude', -180, 180, 10) }),
          description: 'Location for the sun, a rough value is enough',
        },
        roof: obj({
          type: choice('Roof shape', ['flat', 'gable', 'shed', 'none'], 'flat'),
          ridge: choice('Direction of the ridge on the plan', ['x', 'z'], 'x'),
          pitch: number('Degrees', 1, 70, 35),
          overhang: number('Roof overhang', 0, 200, 40),
          habitable: { type: 'boolean', default: false, description: 'true: the top level sits under the slope' },
          knee_wall: number('Height of the wall under the slope, if habitable', 0, 400, 100),
          color: color('Color of the roof'),
          flip: boolean('Shed roof slopes the other way'),
        }),
        levels: {
          ...list(
            obj(
              {
                id,
                name: text('Name'),
                short: text('Short name for the button, up to 4 characters'),
                height: number('Clear ceiling height', 150, 700, 250),
                slab: number('Thickness of the slab above', 5, 100, 30),
              },
              ['id'],
            ),
            'From bottom to top',
          ),
          minItems: 1,
          maxItems: 8,
        },
        rooms: list(
          {
            ...obj(
              {
                id,
                level: text('id of the level'),
                name: text('Name'),
                x: number('Left inner edge in the house', -20000, 20000),
                z: number('Top inner edge in the house', -20000, 20000),
                width: number('Clear width along x', 30, 5000),
                length: number('Clear length along z', 30, 5000),
                corners: {
                  type: 'array',
                  minItems: 4,
                  maxItems: 40,
                  items: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 },
                  description:
                    'Instead of x, z, width, length: corners [x, z] clockwise from the top left, horizontal and vertical walls only',
                },
                flooring: choice('Flooring', Object.keys(FLOORINGS), 'open'),
                wall_color: color('Color of all walls'),
                walls: {
                  type: 'object',
                  patternProperties: { '^\\d{1,2}$': color('Color of this wall') },
                  additionalProperties: false,
                  description: 'Color of single walls by wall number',
                },
                tiles: obj(
                  {
                    type: choice('Wall tiles', Object.keys(TILES)),
                    height: number('Up to this height, leave out = full height', 5, 700),
                  },
                  ['type'],
                ),
                outdoor: boolean('Balcony or patio, without walls'),
              },
              ['id', 'level'],
            ),
            anyOf: [{ required: ['x', 'z', 'width', 'length'] }, { required: ['corners'] }],
          },
          'Rooms by their clear inner dimensions in house coordinates',
        ),
        wall_items: list(
          obj(
            {
              id,
              room: text('id of the room'),
              wall: {
                anyOf: [{ type: 'integer', minimum: 0, maximum: 39 }, { enum: ['top', 'right', 'bottom', 'left'] }],
                description: 'Wall number, for a rectangle 0 top, 1 right, 2 bottom, 3 left',
              },
              type: { oneOf: Object.entries(WALL_ITEMS).map(([k, b]) => ({ const: k, description: b.name })) },
              pos: number(
                'Distance from the left corner, seen from inside the room: to the left edge for openings, otherwise to the center',
                0,
                5000,
              ),
              width: number('Width of the opening', 20, 1500),
              height: number('Height of the opening', 10, 600),
              bottom: number('Bottom edge above the floor', 0, 600),
              panes: choice('Number of window panes', [1, 2]),
              hinge: choice('Side of the hinges, seen from the side it opens to', ['left', 'right']),
              opens: choice('Opens into this room or to the other side', ['inside', 'outside']),
              count: number('Sockets side by side', 1, 6),
              medium: choice('Pipes only', Object.keys(MEDIA)),
              top: number('Pipes only: top edge', 0, 600),
              name: text('Your own label'),
            },
            ['id', 'room', 'wall', 'type'],
          ),
          'Doors, windows, outlets, switches and pipes',
        ),
        stairs: list(
          obj(
            {
              id,
              level: text('Lower level, the stairs lead to the next one'),
              type: choice('straight or u = two flights with a landing', ['straight', 'u'], 'straight'),
              x: number('Left edge in the house', -20000, 20000),
              z: number('Top edge in the house', -20000, 20000),
              width: number('Extent along x', 50, 1000),
              length: number('Extent along z', 50, 1000),
              direction: choice(
                'Walking direction at the first step on the plan',
                ['top', 'right', 'bottom', 'left'],
                'top',
              ),
              turn: choice('u only: turning direction', ['left', 'right'], 'left'),
              steps: number('Number of risers, otherwise calculated from the height', 3, 40),
            },
            ['id', 'level', 'x', 'z', 'width', 'length'],
          ),
          'Stairs. The hole in the slab above is made automatically',
        ),
        neighbors: list(
          obj({
            x: number('Left edge', -20000, 20000),
            z: number('Top edge', -20000, 20000),
            width: number('Extent along x', 50, 10000),
            length: number('Extent along z', 50, 10000),
            eaves: number('Eaves height', 50, 10000),
            ridge_height: number('Ridge height', 50, 10000),
            ridge: choice('Direction of the ridge', ['x', 'z']),
          }),
          'Neighboring houses that cast shadows',
        ),
        furniture: list(
          obj(
            {
              id,
              room: text('id of the room'),
              type: {
                oneOf: Object.entries(CATALOG).map(([k, m]) => ({
                  const: k,
                  description: `${m.name}, usually ${m.w}×${m.d}×${m.h}`,
                })),
              },
              name: text('Your own name'),
              width: number('Before rotating, seen from the front', 1, 800),
              depth: number('Before rotating', 1, 800),
              height: number('Height', 0.5, 600),
              x: number('Center, from the top left corner of the room', -200, 6000),
              z: number('Center, from the top left corner of the room', -200, 6000),
              bottom: number('Bottom edge above the floor', 0, 600, 0),
              rotation: number('Degrees clockwise: 0 back at the top, 90 right, 180 bottom, 270 left', -720, 720, 0),
              color: color('Main color'),
              parked: boolean('Belongs to the room but is not placed in it'),
              ...extras,
            },
            ['id', 'room', 'type', 'x', 'z'],
          ),
          'Furniture, lamps, plants, kitchen and bathroom',
        ),
      },
      ['format', 'levels', 'rooms'],
    ),
  };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(join(ROOT, 'schema/project.schema.json'), `${JSON.stringify(schema(), null, 2)}\n`);
  console.log('schema/project.schema.json written');
}
