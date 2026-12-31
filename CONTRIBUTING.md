# Contributing

Thank you for helping! Bug reports, ideas, new furniture and better wording are all welcome.

## Reporting a bug or an idea

Open an [issue](https://github.com/demilul/hausplaner/issues/new/choose). Issues are public, so please do not attach your real floor plan. The demo house or a small made-up room is enough.

## Changing the code

You need [Node.js](https://nodejs.org) 20 or newer. There are no packages to install and there is no build step.

```sh
git clone https://github.com/demilul/hausplaner.git
cd hausplaner
npm start     # http://localhost:4173, reload the page after a change in js/
npm test
```

[AGENTS.md](AGENTS.md) explains the file format, the coordinates and which file in `js/` does what. It is written for AI assistants and works just as well for people. Changes made with an AI are welcome if you have read and tried them yourself.

**A new piece of furniture** is a good first contribution: one entry in `js/catalog.js` and one function in `js/classics.js`. Then run `npm run schema` and `npm test`.

A few things keep the project simple:

- No dependencies, no build step, no requests to other servers.
- Values from a project file may come from a stranger. Limit them in `js/format.js`, and output text only with `textContent` or `esc()`.
- Code is formatted with [Prettier](https://prettier.io): `npx prettier@3 --write .`
- For larger changes, please open an issue first, so that nobody works for nothing.

By contributing, you agree that your work is published under the [MIT license](LICENSE).
