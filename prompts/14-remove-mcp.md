# Remove the MCP server and everything that exists only for it

**Date:** 2026-12-22
**Branch:** `chore/remove-mcp` (off `origin/main`; see Decisions for what must happen to `feature/ui-foundation` first)
**Status:** implemented, migration generated but not applied

## Goal

The user decided Helm is a workspace product only: canvas, board, docs, galleries, files, mail, comments. The AI-over-MCP surface is deleted. Done = no MCP route, no OAuth-authorization-server routes, no "Connections" UI, no OAuth token/consent tables, no MCP dependencies, no MCP wording in product copy or project instructions, and every workspace feature (including Google/GitHub **sign-in**, invitations, and the board) unchanged.

## What I read

- `AGENTS.md`, `CLAUDE.md`, `.claude/context/progress-tracker.md`
- `lib/better-auth.ts` — registers `mcp({ loginPage: "/sign-in" })` after `organization()`; nothing else in the file depends on it.
- `lib/mcp-auth.ts` — `resolveOAuthIdentity` + `verifyOAuthBearer`; the only callers are `app/api/mcp/route.ts` and `app/api/entries/route.ts`. Only user of `getMcpSession` and of `@modelcontextprotocol/sdk`.
- `app/api/mcp/route.ts` — six tools over `lib/worklog.ts`; the only user of `mcp-handler`.
- `app/.well-known/oauth-authorization-server/route.ts`, `.../oauth-protected-resource/route.ts` — MCP discovery documents.
- `app/api/entries/route.ts` — **bearer-only** GET/PATCH/DELETE for external clients. Nothing in `app/`, `components/` or `lib/` calls it (browser board code calls `/api/entries/create`, `/move`, `/toggle`, `/[id]`, which use `getRequestIdentity` / session auth). Its own sibling comment calls it "the API-key-gated route meant for external/MCP clients".
- `lib/actions/connections.ts`, `app/settings/connections/page.tsx`, `components/settings/connections-manager.tsx`, `components/canvas/canvas-chrome.tsx` (user-menu "Connections" item + `Plug` icon).
- `lib/auth-schema.ts` — `oauthApplication`, `oauthAccessToken`, `oauthConsent` plus their three relation blocks. Created by migration `0008_curved_ulik.sql`. No other file references these tables (grep).
- `lib/worklog.ts` + `tests/worklog.test.ts` — which exports have a caller left once MCP and `/api/entries/route.ts` are gone (see Decisions).
- `app/layout.tsx` (metadata + OpenGraph + keyword "MCP"), `README.md`, `app/policies/page.tsx` (section "MCP & AI Privacy Commitments"), `app/terms/page.tsx` (service description, "MCP endpoints" clause), `package.json`.
- Checked and **not** affected: `.env.example` (no MCP keys), `next.config.*`, `vercel.json`, `drizzle.config.ts`, `app/sign-in/page.tsx`, `components/auth/oauth-buttons.tsx` (social login), avatar-related "OAuth avatar" comments.

## Decisions and assumptions

- **Decision: delete, don't disable.** A flag or a dead route is code the next session has to understand. Git history keeps it.
- **Decision: drop the three OAuth tables via a generated migration.** Leaving them would be schema nobody reads and `drizzle-kit generate` would keep proposing nothing, but dead tables rot. Rows lost are only connected-client records and consents; no work data (entries, widgets, docs) is touched.
- **Decision: delete `app/api/entries/route.ts`.** Zero callers, and its only auth path is the MCP bearer. Keep `create`, `move`, `toggle`, `[id]`.
- **Decision: dead `lib/worklog.ts` exports go too.** After removal `getTodayEntries`, `searchEntries`, `updateEntry` and `previewSummary` have no caller (`previewSummary` is only exercised by its own test). Remove them and the `previewSummary` test cases. `createOrAppendEntry`, `softDeleteEntry`, `updateEntryStatus`, `getEntryById`, `EntryError` stay (board routes use them). Re-grep at implementation time; keep anything that turns out to have a caller.
- **Decision: `getMemberRole` in `lib/workspace.ts`** has its only caller in `mcp-auth.ts`. Delete it if the re-grep shows no caller; otherwise fix its comment (it names "MCP/API-key auth").
- **Decision: edit `AGENTS.md`.** Sections 1, 6, 10 and the "MCP server" half of the product description describe a feature that no longer exists; leaving them would make every future session rebuild it. This is the one place an instruction file changes. Section 10 is deleted and later sections keep their numbers' content (renumber 11-14 to 10-13).
- **Decision: legal copy.** Policies/terms: remove only the MCP-specific sections and phrases. No new legal text is written. The user should read the result; I am not a source of legal wording.
- **Decision: history stays.** Old tracker entries and `prompts/03`, `04`, `13` that mention MCP are not rewritten; the tracker gets a new dated entry saying MCP was removed and why.
- **Assumption:** nobody is connected to the production MCP endpoint who matters. Any existing client will start getting 404/401, with no migration path.
- **Assumption:** the product direction is the user's call; the user said "we will delete the entire MCP concept" and also that they stopped using the app. This change is worth doing regardless, but it is not a commitment to further work.
- **Branching:** `feature/ui-foundation` has 23 uncommitted files. They must be committed (or stashed) on that branch first, otherwise they travel into this branch's diff. This needs the user's explicit OK to commit.
- **Rejected:** keeping `/api/entries` as a documented REST API (no consumer, would need its own auth story); keeping better-auth's OAuth provider for "future integrations" (speculative; re-adding is one plugin line plus a migration); hand-editing migration `0008` (forbidden).

## Files I expect to touch

| File | Change |
| ---- | ------ |
| `app/api/mcp/route.ts` | delete |
| `app/.well-known/oauth-authorization-server/route.ts`, `app/.well-known/oauth-protected-resource/route.ts` | delete (directory goes with them) |
| `app/api/entries/route.ts` | delete |
| `lib/mcp-auth.ts` | delete |
| `lib/actions/connections.ts` | delete |
| `app/settings/connections/page.tsx` | delete (`app/settings/` keeps `notifications` redirect) |
| `components/settings/connections-manager.tsx` | delete |
| `components/canvas/canvas-chrome.tsx` | edit — remove "Connections" menu item and `Plug` import |
| `lib/better-auth.ts` | edit — remove `mcp` import and plugin call; update the plugin-order comment |
| `lib/auth-schema.ts` | edit — remove 3 oauth tables, their 3 relation blocks, and the "Added for the `mcp` plugin" comment |
| `drizzle/migrations/0022_*.sql` + `meta/` | new, generated by `npx drizzle-kit generate` (drops the 3 tables) |
| `lib/worklog.ts`, `tests/worklog.test.ts` | edit — remove dead exports and their test |
| `lib/workspace.ts` | edit — remove or re-comment `getMemberRole` |
| `package.json`, `package-lock.json` | `npm uninstall mcp-handler @modelcontextprotocol/sdk` |
| `app/layout.tsx` | edit — description (metadata + OpenGraph) and drop the "MCP", "AI agent" keywords |
| `README.md` | edit — product line, remove MCP bullet and "Connecting an MCP client" section |
| `app/policies/page.tsx`, `app/terms/page.tsx` | edit — remove MCP/AI sections and phrases |
| `AGENTS.md` | edit — product description, stack list, delete section 10, renumber |
| `.claude/context/progress-tracker.md` | edit — dated entry |

No new env keys. No new query keys. No `.env.example` change.

## Requirements

1. `GET/POST/DELETE /api/mcp` returns 404.
2. `/.well-known/oauth-authorization-server` and `/.well-known/oauth-protected-resource` return 404.
3. `/api/entries` (no suffix) returns 404; `/api/entries/create`, `/move`, `/toggle`, `/[id]` behave exactly as before.
4. `/settings/connections` returns 404; the avatar menu shows Workspace settings and Sign out only.
5. Google/GitHub/email sign-in, sign-out, invitations (email, link, accept page) all still work.
6. `lib/better-auth.ts` registers `organization()` and `nextCookies()` only; `nextCookies()` is still last.
7. The schema no longer defines `oauth_application`, `oauth_access_token`, `oauth_consent`; the generated migration drops exactly those three tables and nothing else.
8. `package.json` has neither `mcp-handler` nor `@modelcontextprotocol/sdk`.
9. No product copy (metadata, README, policies, terms) or `AGENTS.md` claims an MCP server or AI-client integration.
10. No export or helper that this change orphaned remains in `lib/worklog.ts` or `lib/workspace.ts`. (`getRecentEntries` and `getPaginatedEntries` were already unused before this change and are deliberately left; flagged in the tracker.)

## Data and schema

- Drops `oauth_application`, `oauth_access_token`, `oauth_consent` (children first, because `oauth_access_token` and `oauth_consent` reference `oauth_application.client_id`; drizzle orders this, verify in the generated SQL).
- **Destructive and not reversible by us.** Existing rows (connected-client records, consents, issued tokens) are lost. Work data is untouched.
- **I will not run `npm run db:migrate` until the user confirms which database `.env.local` points at and that it is fine to drop these tables there** (recommend a Neon branch or snapshot first). Generation is safe; application is the gated step.
- Never hand-edit applied migrations; `0008` stays as history.

## Security

- This change only shrinks the attack surface: removes a bearer-token entry point (`/api/mcp`, old `/api/entries`) and two unauthenticated discovery routes.
- Every remaining entry point keeps its own identity call (`requireViewerContext`, `getRequestIdentity`). Verify no remaining file imports `mcp-auth`.
- No secrets involved; `BETTER_AUTH_SECRET` and OAuth *provider* secrets (Google/GitHub sign-in) stay.
- Issued MCP access tokens stop working the moment the routes and tables are gone; after the migration there is nothing to revoke.
- Rate limiting: unchanged.

## Client data flow

None changes. No query key touches `connections`; confirm with a grep for `connections` in `lib/query-keys.ts`.

## Acceptance criteria

- [ ] Each requirement above is observable (routes 404, menu item gone, sign-in works, board works).
- [ ] `rg -i "mcp|modelcontext|oauthApplication|oauthAccessToken|oauthConsent|well-known" app components lib tests package.json README.md AGENTS.md` returns nothing except historical files listed under Decisions (`prompts/03`, `04`, `13`, tracker history).
- [ ] `rg -il "mcp-auth|resolveOAuthIdentity|verifyOAuthBearer"` returns nothing.
- [ ] `components/auth/oauth-buttons.tsx` and the sign-in page are untouched (social login is not MCP).
- [ ] The generated SQL contains three `DROP TABLE` statements and no other change.

## Checks

- [ ] `rm -rf .next && npx tsc --noEmit`
- [ ] `npx eslint app components lib tests` (expect the 6 known problems on `main`: no new ones)
- [ ] `npx vitest run`
- [ ] `timeout 150 npx next build` (confirm `/api/mcp` and the two `.well-known` routes are gone from the route list)
- [ ] `npx drizzle-kit generate` (then, only after approval: `npm run db:migrate`)

## Manual test steps

1. Commit or stash `feature/ui-foundation` first, then `git checkout -B chore/remove-mcp origin/main`.
2. `npm run dev` (port 3001), sign in with Google or GitHub.
3. Open a workspace: the canvas loads; click your avatar — the menu has no "Connections".
4. Visit `/settings/connections`, `/api/mcp`, `/.well-known/oauth-authorization-server`, `/api/entries`: all 404.
5. On the board: create a task, drag it to another column, toggle one, open its detail dialog, delete one. All work.
6. Invite a teammate; open the copied invite link in a private window and accept.
7. Sign out and back in.
8. After the migration is approved and applied: open Drizzle Studio (`npm run db:studio`) — the three oauth tables are gone and `user`, `session`, `account`, `organization`, `member`, `invitation` are intact.

## Follow-ups

- **Needs the user:** confirm the target database before `db:migrate`; read the edited policies and terms; say whether to commit `feature/ui-foundation` before this branch starts.
- Pre-existing, unrelated, untouched: two failing tests on `main` (`tests/summary-parser.test.ts` filler rule, `tests/widget-resizable.test.ts`), the tracker's old "per-user API key" README wording is removed here but the real fix is the deletion above.
- Still open from earlier: reference images for the visual retune; markdown note bug pass; gallery/docs rework. Whether those continue depends on whether the user keeps using the app.
