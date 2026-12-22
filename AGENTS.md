# Agent Guidelines — Tehran Metro AC Train DC Power Supply Simulator

## Minimal & Surgical Editing Strategy
- Read only the specific files and line ranges needed for the task; avoid scanning unrelated files.
- Make the smallest, most targeted diff possible—do not refactor, reformat, or touch unrelated code.
- Keep modular files under `src/` and `styles/` small and focused so edits stay localized.
- After editing, run `npm run check` (`npm test` + `npm run build:offline`) to verify solver behavior and regenerate the standalone offline bundle.
- On every commit, bump the app version in `package.json` and `index.html` (header credit and SVG title block).
- After every push to GitHub, include the live GitHub Pages URL (`https://hmdz105.github.io/tehran-metro-dc-power-simulator/`).
- Keep responses concise.
