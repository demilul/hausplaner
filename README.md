# Hausplaner

Plan your house or a single room in 3D, in the browser, with real measurements. On your own or together with any AI you like.

**[Try it in your browser](https://demilul.github.io/hausplaner/)** · [Get started](#get-started) · [Plan with an AI](#plan-with-an-ai) · [Contribute](CONTRIBUTING.md)

[![Tests](https://github.com/demilul/hausplaner/actions/workflows/test.yml/badge.svg)](https://github.com/demilul/hausplaner/actions/workflows/test.yml) [![MIT license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

![A tour of the demo house: from outside, the ground floor and the living room](images/tour.gif)

## What it does

*Hausplaner is German for "house planner".* It needs no account and works offline.

- **Rooms, doors, windows, stairs, roof:** draw a floor plan and drag the walls, with several levels and L-shaped rooms
- **Furnish:** more than 80 kinds of furniture, from sofas to washing machines, each in your sizes and colors. Hausplaner tells you when something blocks a door or does not fit
- **Look around:** from outside, level by level, from above or standing in the room, by day and in the evening light
- **Sun:** see when it shines into which room, at any time of the year
- **Plan with AI:** any AI that can read and write text can plan with you

A demo house and a demo room are included. Both are invented.

| | |
|---|---|
| ![Room in 3D](images/room.jpg) | ![Editing the floor plan](images/floorplan.jpg) |
| ![Demo room in the evening light](images/evening.jpg) | ![The "Plan with AI" window](images/ai.jpg) |

## Get started

### Just try it

Open the [live demo](https://demilul.github.io/hausplaner/). What you plan there is stored only in your browser.

### On your own computer

All you need is [Node.js](https://nodejs.org) 20 or newer. There is nothing else to install.

1. Get the project: press **Code** at the top, then **Download ZIP**, and unpack it. Or use `git clone`.
2. Open a terminal in the folder and type `npm start`.
3. Open <http://localhost:4173> in your browser.

Your projects are stored as files in the `projects/` folder.

### As your own website, without installing anything

Hausplaner is just a set of static files. Fork it, choose the `main` branch as the source under **Settings → Pages** of your fork, and after a few minutes it runs at your own address, on your phone too. Projects then stay in the browser of each device. Use **Project → Save as a file** to back them up or move them to another device.

## Plan with an AI

**Your AI works with files** (for example Claude Code, Codex, Cursor, GitHub Copilot or Gemini CLI): open it in this folder and say what you want. Its instructions are in [AGENTS.md](AGENTS.md). If `npm start` is running at the same time, you see every change in the browser right away and can undo it there.

**Your AI is a chat in the browser or on your phone:** press **Plan with AI** in Hausplaner and copy the text into the chat. It explains everything the AI needs to know, including your project. Then paste the reply back in. Hausplaner checks it before it applies anything.

For example:

> Read AGENTS.md. Attached is the floor plan of my apartment. Create it as a new project and tell me which measurements you had to guess.

> My room is 4.20 × 3.60 m, the door is at the bottom left, the window opposite. I need a bed, a desk and lots of storage. Make me two variants.

> Does a 2.50 m wide wardrobe fit into the bedroom without the door hitting it?

You can write to the AI in your own language. AI answers can be wrong, so measure before you buy or drill.

## Your data

Hausplaner sends nothing to the internet and loads nothing from other servers. Your floor plan stays on your device until you share it yourself. If you use an AI, it gets to read your project. The `projects/` folder is ignored by Git, so that you do not publish it by accident.

## For the curious

A project is a single, readable JSON file with all sizes in centimeters. [AGENTS.md](AGENTS.md) explains the structure and the coordinates, and the schema is in [schema/project.schema.json](schema/project.schema.json).

| Command | Purpose |
|---|---|
| `npm start` | Start Hausplaner |
| `npm run new -- "My house" house` | Create a project (`house`, `room`, `demo-house`, `demo-room`) |
| `npm run check -- my-house` | Check the format and show hints |
| `npm run report -- my-house` | Describe the house in words |
| `npm run floorplan -- my-house` | Draw the floor plan as SVG |
| `npm run catalog` | List all furniture types with sizes |
| `npm test` | Test the program |

There are no roof windows, dormers, or slanted or curved walls, and sizes are metric only. Hausplaner does not replace an architect or a structural engineer.

## Contributing

Bug reports, ideas and new furniture are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how.

## License

[MIT](LICENSE): you may use, change and share Hausplaner freely. The 3D library [three.js](https://threejs.org) is included in `vendor/` and is also under the [MIT license](vendor/three/LICENSE).
