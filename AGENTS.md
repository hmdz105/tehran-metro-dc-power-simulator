# Agent Guidelines — Tehran Metro AC Train DC Power Supply Simulator

## Minimal & Surgical Editing Strategy
- Read only the specific files and line ranges needed for the task; avoid scanning unrelated files.
- Make the smallest, most targeted diff possible—do not refactor, reformat, or touch unrelated code.
- Keep modular files under `src/` and `styles/` small and focused so edits stay localized.
- After editing, run `npm run check` (`npm test` + `npm run build:offline`) to verify solver behavior and regenerate the standalone offline bundle.
- Keep responses concise.
