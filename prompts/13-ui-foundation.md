# UI foundation: tokens + shared feedback components

**Date:** 2026-11-28
**Branch:** `feature/ui-foundation` (off `main`; current branch is `fix/note-bubble-click-outside`)
**Status:** shipped (pending manual browser pass)

## Goal

The app feels flat and inconsistent: raw hex copied into ~19 files, 14 near-identical pixel font sizes, mixed radii, native `window.confirm` in ~10 places, and ~15 mutations that only `console.error`. Build the shared layer first so every later screen pass (canvas shell, notes, gallery, docs) restyles in one place and reports failures to the user.

Done = one token set that components read, four shared components, and the native confirms / silent failures in the gallery, docs and canvas-card flows replaced by them. **Visual values do not change in this prompt** (see Decisions): the look is retuned later, in one file, once the user's reference images arrive.

## What I read

- `AGENTS.md`, `CLAUDE.md`, `.claude/context/progress-tracker.md`
- `app/globals.css` — `:root` is stock shadcn grey and labelled "Light (unused, forced dark)"; `.dark` holds the real palette (`--widget-*`, `--surface*`, `--primary: #0a84ff`). So light mode is **not a product surface**; only dark must be right.
- `components/ui/toast.tsx` + `lib/toast.ts` + `app/providers.tsx:115` — a global `toastManager` and `<Toaster />` already exist and are mounted. Used only in settings and comments, not gallery/docs/canvas cards.
- `components/ui/dialog.tsx` — base-ui dialog wrapper already used by `move-duplicate-dialog.tsx`; no alert/confirm variant.
- `components/canvas/canvas-chrome.tsx`, `canvas-mode-toolbar.tsx`, `note-bubble-menu.tsx`, `note-card-chip.tsx`, `gallery-widget.tsx`, `project-spec-form.tsx`, `project-doc-card-body.tsx`, `gallery-view.tsx`, `gallery-grid.tsx`, `docs-project-view.tsx` — source of the hex, `window.confirm`, and `console.error` inventory below.

Inventory (from grep): `window.confirm` in `gallery-widget`, `project-doc-widget`, `gallery-view` (group delete), `gallery-grid` (tile delete), `bulk-action-bar`, `lightbox`, `entry-detail-dialog`, `comment-thread-panel` (3), `workspace-members-manager`; `window.prompt` in `copy-invite-link-button`. `console.error`-only `onError` in `gallery-widget`, `project-doc-widget`, `gallery-view` (rename, create/rename/delete group), `docs-project-view` (add/delete/save page, share), `entry-board`, `entry-detail-dialog`, `landmark-widget`.

## Decisions and assumptions

- **Decision: tokens first, values unchanged.** Add semantic tokens whose values equal what components hard-code today (`--surface-float: #131314`, `--text-primary: #e8eaed`, etc.). No pixel moves. When reference images arrive, retuning is a change to `globals.css` only. Alternative (pick a new look now) rejected: `AGENTS.md` says the user supplies the design.
- **Decision: dark only.** `:root` stays as is; new tokens are defined in `.dark` (and mirrored in `:root` with the same values so nothing resolves to empty). No light-mode work.
- **Decision: reuse the existing toast manager** (`toastManager.add({ type: "error", ... })`) behind a small `notifyError(err, fallback)` helper in `lib/toast.ts`; no second toast system.
- **Decision: one imperative confirm.** `useConfirm()` returns `confirm({title, description, confirmLabel, destructive}) => Promise<boolean>`, rendered by one `<ConfirmProvider>` in `providers.tsx`. It keeps call sites a one-line swap for `window.confirm`. Alternative (a `<ConfirmDialog open>` per call site) rejected: 10 call sites each owning open-state is the code we are removing.
- **Decision: scales, not new classes everywhere.** Define `--text-*` size steps, `--radius-*` aliases and `--elevation-*` shadows as Tailwind v4 `@theme` entries, and migrate only the files touched here. A repo-wide hex sweep is a separate follow-up (large diff, no behaviour).
- **Assumption:** restoring deleted data is not offered. "Undo" for deletes is out of scope (soft delete exists only for entries); confirm stays as the guard.
- **Rejected:** a second state library for dialogs; a Sonner/shadcn toast swap (base-ui toast is already wired); touching `widgets` data or any schema.

## Files I expect to touch

| File | Change |
| ---- | ------ |
| `app/globals.css` | edit — add semantic surface/text/elevation/radius/type tokens (values = current hardcoded ones) |
| `components/ui/confirm-dialog.tsx` | new — `ConfirmProvider`, `useConfirm()`; built on `ui/dialog.tsx`; destructive styling; Enter confirms, Esc cancels; focus returns to trigger |
| `components/ui/empty-state.tsx` | new — icon, title, one-line hint, optional action |
| `components/ui/icon-button.tsx` | new — `Button` icon wrapper that requires a `label` (sets `aria-label` + visible tooltip) and optional `shortcut` hint; replaces bare `title=` icon buttons over time |
| `lib/toast.ts` | edit — add `notifyError`, `notifySuccess` helpers over the existing manager |
| `app/providers.tsx` | edit — mount `<ConfirmProvider>` inside the single QueryClient tree |
| `components/canvas/gallery-widget.tsx`, `project-doc-widget.tsx` | edit — `useConfirm`, `notifyError` on delete; Cancel always visible for drafts |
| `components/gallery/gallery-view.tsx`, `gallery-grid.tsx`, `bulk-action-bar.tsx`, `lightbox.tsx` | edit — `useConfirm`, `notifyError`; fix Escape-saves-rename (`gallery-grid.tsx`) |
| `components/docs/docs-project-view.tsx` | edit — `notifyError` on add/delete/save/share; confirm before deleting a page; `catch` on clipboard copy |
| `components/board/entry-detail-dialog.tsx`, `entry-board.tsx` | edit — `useConfirm`, `notifyError` |
| `components/canvas/comments/comment-thread-panel.tsx`, `settings/workspace-members-manager.tsx`, `invitations/copy-invite-link-button.tsx` | edit — `useConfirm`; copy-link fallback shows a toast/inline field instead of `window.prompt` |
| `tests/confirm-dialog.test.tsx` | new (jsdom) — resolves true on confirm, false on cancel/Esc; destructive variant |

No migration, no `.env.example` key, no new query keys.

## Requirements

1. `globals.css` exposes semantic tokens for float surface, text primary/secondary/muted, danger, and elevation. Files whose UI was restyled here (`gallery-widget`, `gallery-grid`, `gallery-view`) read them. Files touched only for confirm/toast wiring (`landmark-widget`, `entry-board`, `providers`) keep their hex for the later sweep. The gallery stack icon illustration keeps its hex on purpose (art, not chrome).
2. `--text-micro/2xs/ui` and `--shadow-float` exist in `@theme`; restyled files use them only where the step matches exactly (11px, 13px), so nothing shifts.
3. `useConfirm()` replaces every `window.confirm` listed in the inventory; none remain in `components/`.
4. `window.prompt` in `copy-invite-link-button.tsx` is gone.
5. Every `onError` listed in the inventory shows an error toast with the server's message (via `notifyError`) and keeps `console.error`.
6. Deleting a doc page asks for confirmation (it had none).
7. Pressing Escape while renaming a gallery tile cancels without saving.
8. A failed clipboard write in the docs share button shows an error toast instead of silently never showing "Copied".
9. A draft gallery or project-doc card always has a Cancel button, including for view-only members, who see it disabled with no destructive effect (or it is hidden together with the form being unreachable to them).
10. Visual output of every touched screen is indistinguishable from before except for the dialog and toasts (one float background moved from `#121316` to `#131314`).

## Data and schema

None.

## Security

- No new entry point. Every server action keeps its own `requireViewerContext()`; this change only wraps client call sites.
- `notifyError` shows `err.message` from `unwrapAction`; it must not print stack traces or raw server details. Messages already come from action `{ error }` strings.
- No secrets involved; no rate-limiter changes.

## Client data flow

- No query-key changes. Mutations keep their current `invalidateQueries`.
- `ConfirmProvider` is UI state only; nothing persisted.

## Acceptance criteria

- [ ] `rg "window\.(confirm|prompt)" components` returns nothing.
- [ ] `rg "#[0-9a-fA-F]{6}"` returns nothing in `gallery-grid.tsx` and `gallery-view.tsx`, and only the icon illustration in `gallery-widget.tsx`.
- [ ] Each requirement 5-9 is observable in the manual steps below.
- [ ] Dialog is keyboard operable and focus returns to the control that opened it.

## Checks

- [ ] `rm -rf .next && npx tsc --noEmit`
- [ ] `npx eslint app components lib tests`
- [ ] `npx vitest run`
- [ ] `timeout 150 npx next build`

## Manual test steps

1. `npm run dev` (port 3001), open a workspace as owner.
2. Add a Gallery widget, create it, right-click, Delete gallery: a styled dialog appears (not the browser's); Esc cancels; Enter confirms.
3. In DevTools set Network to Offline, delete a doc project: an error toast appears.
4. Open a gallery, hover a tile, menu, Rename, type, press Esc: name is unchanged.
5. Open a docs project with 2+ pages, delete one: confirm dialog appears; cancel keeps it.
6. In the docs share button, deny clipboard permission: error toast.
7. Sign in as the view-only member: confirm no destructive control does anything, drafts can't create.

## Findings while building

- Earlier audit corrections: tile/bulk mutations already toasted; the gallery widget subtitle "Photos, PDFs and Word files" is accurate (gallery holds documents); Escape-saves-rename existed in gallery tile **and** lightbox (both fixed, and a name that is empty or unchanged no longer saves).
- `Button` default padding is asymmetric (`pl-4 pr-1.5`, made for `badgeIcon`), so every text-only button is lopsided. The confirm dialog overrides it with `px-3`; fixing `button.tsx` shifts every screen and needs the reference images first.

## Follow-ups

- **Needs the user:** reference images; then a second prompt retunes token values and the type/radius/elevation scales.
- Repo-wide hex sweep (106 occurrences, 19 files), canvas shell consolidation + command palette, markdown note bug/UX pass (flush-on-exit save, single bgColor source, pendingMarkdown race, empty-state placeholder, delete confirm), gallery/docs page rework (one page at a time, reorder, touch-usable controls, save status), first-run/MCP connect guide.
