# 15 — Codebase cleanup brief (hand this to a future agent)

Status: **not started.** This is a hand-off brief, not an approved implementation prompt. The agent that picks it up must still follow `AGENTS.md`: read the tracker, write a scoped prompt per step, get approval, run all four checks.

Everything below was observed while removing MCP, the board and the mail widget. Nothing here was changed. Verify each item before acting; line numbers drift.

## Ground rules for the cleanup

- Behaviour-preserving only. No feature changes, no schema changes, no visual changes.
- One theme per PR. Do not mix themes.
- Run the four checks from `E:\` with an **uppercase drive letter** (see "Environment trap").
- Do not touch `components/auth/*` or `app/sign-in` as part of any "OAuth" sweep: that is social login, not the removed MCP provider.

## 1. Known lint debt (the baseline of 6 problems)

These exist on `main` and are the only lint output today. Fixing them makes "new warnings are yours" enforceable at zero.

- `components/canvas/canvas-actions-context.tsx:16` — `any`.
- `components/canvas/draw-canvas-overlay.tsx:23, 44` — `any`; `:366` reads `isPanningRef.current` during render (`react-hooks/refs`). Needs state, not a ref, for the cursor class.
- `components/canvas/canvas-chrome.tsx:51` — `<img>` warning.
- `components/canvas/draw-widget.tsx:9` — unused `_props`.

## 2. Hard-coded colour everywhere

`AGENTS.md` says colours come from theme variables, never raw hex. Reality: about 100 raw hex literals across 17 files in `components/`. Heaviest: `gallery-widget.tsx` (17), `canvas-mode-toolbar.tsx` (14), `landmark-widget.tsx` (13), `canvas-chrome.tsx` (13), `note-bubble-menu.tsx` (8), `note-card-chip.tsx` (7), `legal-layout.tsx` (7). `workspace-dashboard.tsx` hard-codes `bg-[#1e1f20]` / `text-[#e8eaed]` and so does its loading fallback.

Plan: map each hex to an existing token in `app/globals.css` (tokens `--float`, `--ink*`, `--danger-soft` were added in the UI foundation); add a token only where none fits. The app is forced dark and `:root` holds unused stock shadcn values, so decide whether to delete those or make them real. Do it file by file.

## 3. Large files that do several jobs

Split by responsibility, not by line count:

- `components/gallery/gallery-view.tsx` (~625 lines) — page, selection state, bulk actions, upload, lightbox wiring in one component.
- `components/canvas/comments/comment-thread-panel.tsx` (~544).
- `lib/actions/galleries.ts` (~517) and `lib/actions/comments.ts` (~492) — queries, validation, permission checks and cleanup jobs mixed; extract shared validators/loaders.
- `lib/db.ts` (~456) — all tables in one file, plus comments that describe history rather than the schema.
- `components/canvas/draw-canvas-overlay.tsx`, `canvas-mode-toolbar.tsx`, `canvas-shell.tsx`, `landmark-widget.tsx` — each 380–450 lines.

## 4. Inconsistent conventions to unify

- `components/canvas/landmark-widget.tsx` and the others import with mixed styles (`import { Landmark } from ...` as a value import for a type in `workspace-dashboard.tsx` and `canvas-shell.tsx`; `./landmark-widget` relative import in `widget-node.tsx` while every sibling uses `@/components/canvas/...`). Pick `import type` and `@/` aliases everywhere.
- `widget-node.tsx` `renderWidgetBody` is a switch that duplicates what `widget-registry.ts` already owns. `AGENTS.md` says the registry is the source of truth; consider putting the body component in the registry entry so adding a widget touches one file.
- `landmark` is a real widget type but `AGENTS.md` previously did not list it; keep docs in sync with `KNOWN_WIDGET_TYPES` (a test that asserts they match would stop the drift).
- Comments throughout narrate history ("used to", "now that") instead of describing current behaviour. Trim them; history belongs in git and the tracker.
- Mixed line endings: git warns "LF will be replaced by CRLF" on many files. Add a `.gitattributes` and normalise once, in its own commit.

## 5. Dead or legacy code left on purpose after the removals

Decide each explicitly with the user before deleting:

- `entries` table, `entries` relations, `WORK_TYPES` / status enums in `lib/constants.ts`, `isFillerSummary`, `canWriteEntries` in `lib/permissions.ts`, `tests/constants.test.ts` pieces for them. No UI or route reads them since the board was removed. The rows are users' work logs, so dropping needs a real migration and a snapshot.
- `widgets` rows of type `board` and `mail-summary` still in the database. Harmless (`mergeWithDefaults` filters them) but orphaned; a one-off cleanup migration is possible.
- `widgetLayouts` table — already documented as unused rollback source.
- `lib/better-auth.ts` Google `accessType: "offline"` and `prompt: "select_account consent"` existed only so Gmail could get a refresh token. With Gmail gone they force a consent screen on every Google sign-in. Probably should be removed; confirm with the user.
- `account` rows with stored Gmail scope/tokens.
- Env keys in `.env.example` that nothing reads any more.
- Migration `0022_tidy_la_nuit.sql` (drops 3 OAuth/MCP tables) is committed but **never applied**; applying is irreversible — confirm the target DB and take a Neon snapshot first.

## 6. Repo hygiene

- `scratch_clean_db.ts` is tracked at the repo root. Read it, then delete or move to `scripts/` with a header explaining what it does and that it is destructive.
- `skills-lock.json`, `tsconfig.tsbuildinfo` at the root: confirm they should be tracked / ignored.
- `prompts/` has numbered prompts of mixed status; add a status line to each and index them in `prompts/README.md`.
- The tracker (`.claude/context/progress-tracker.md`) "Completed" section has very long single-line entries; restructure so a new session can scan it.

## 7. Tests

- Tests cover pure logic only (by design). Gaps worth closing cheaply: a test that `KNOWN_WIDGET_TYPES` equals the keys of `WIDGET_SIZES` plus `draw` (partly exists), and that every type in the registry has a `widgetTitle`.
- No test guards permission predicates against being inlined in actions; a grep-style lint rule for `role ===` outside `lib/permissions.ts` would.

## Environment trap (read before running checks)

If the shell's working directory is lowercase `e:\...`, `npx vitest run` fails every file with `TypeError: Cannot read properties of undefined (reading 'config')` (two vitest copies resolve because of drive-letter case). Run from PowerShell after `Set-Location 'E:\TechVault\helmworkspace'`.

## Suggested order

1. Lint debt (section 1) — smallest, unlocks a zero-warning rule.
2. `.gitattributes` + line endings (section 4), alone.
3. Repo hygiene (section 6).
4. Registry owns widget bodies (section 4).
5. Colour tokens, file by file (section 2).
6. Large-file splits (section 3), one file per PR.
7. Legacy data decisions (section 5), only with explicit user approval.
