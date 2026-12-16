# Forge Products: how to run, deploy and test

`docs/SPEC.md` is the source of truth. Build only the v1 stage; v2/v3 are later.
Work in phases, one branch + PR per phase, never push to `main`.

## What's where
| Path | What |
|---|---|
| `src/` | Web app (Vite + React + TypeScript). Pages in `src/pages`, shared UI in `src/components/ui.tsx`, styles in `src/styles.css` (black and white only). |
| `src/pdf/` | PDFs drawn in the browser with `@react-pdf/renderer` (Inter). |
| `supabase/migrations/` | SQL for `fp_*` tables, the `fp_files` bucket and read-only helpers. |
| `supabase/functions/fp_api` | Signed-in builder API (ForgeOS session token). |
| `supabase/functions/fp_public` | Public creator links (signed 14-day tokens). |
| `supabase/functions/_fp_shared` | Config, AI, prompts (with the agent rules), crypto, session, Gemini. |

## Hard rules
- Same Supabase project as ForgeOS (`vlemfxzahhvrkegdorpp`). Every new table, bucket and function starts with `fp_`.
- Never write to ForgeOS / Deal Rooms / Forge Content / Auto Split tables or functions. Creator data is read through `fp_forge_creators` and `fp_forge_creator_detail` (SELECT only). Missing data: call ForgeOS's own `creator-scan`. Never build a scraper.
- Keys live in Supabase secrets only. The browser holds only the public anon key.
- The browser never reads `fp_*` tables directly: RLS is on with no policies; everything goes through `fp_api` / `fp_public`, which check ownership (builder = `owner_id`, admins in `OWNER_EMAILS` see all).
- AI model lives in one place: `FP_AI_MODEL` (default `claude-haiku-5-5`), see `_fp_shared/config.ts`.
- Agent rules are in `_fp_shared/prompts.ts` (`RULES`) and go into every prompt.
- Samples are private, marked "Sample made for @creator — not for sale" on every page, never published or sold.
- Pin npm versions exactly, and only to releases that are at least two weeks old.

## Run locally
```bash
npm install
cp .env.example .env.local   # fill VITE_SUPABASE_ANON_KEY (public anon key)
npm run dev                  # http://localhost:5173
```
The app talks to the deployed `fp_api` / `fp_public` functions, so those must be deployed (below).

## Deploy
Database (once per migration):
```bash
supabase link --project-ref vlemfxzahhvrkegdorpp
supabase db push            # applies supabase/migrations/*
```
Functions:
```bash
supabase functions deploy fp_api --project-ref vlemfxzahhvrkegdorpp --no-verify-jwt
supabase functions deploy fp_public --project-ref vlemfxzahhvrkegdorpp --no-verify-jwt
```
Secrets (new ones for Forge Products; ANTHROPIC_API_KEY, SESSION_SIGNING_SECRET, OWNER_EMAILS already exist for ForgeOS):
```bash
supabase secrets set FP_KEY_SECRET="$(openssl rand -base64 32)" FP_LINK_SECRET="$(openssl rand -base64 32)" FP_APP_URL="https://<your-vercel-domain>" --project-ref vlemfxzahhvrkegdorpp
```
Optional: `FP_AI_MODEL`, `FP_GEMINI_IMAGE_MODEL`, `FP_GEMINI_TRANSCRIBE_MODEL`, `FP_LINK_DAYS`.
Never rotate `FP_KEY_SECRET` without re-saving builders' Gemini keys (old ones can't be decrypted).

Web app: its own Vercel project, framework "Vite", build `npm run build`, output `dist`.
Env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (public), later `VITE_AUTO_SPLIT_URL`.
`vercel.json` handles SPA routes and marks `/s/*` noindex.

## Test
```bash
npm run build                                                     # typecheck + build
cd supabase/functions && deno check --config deno.json fp_api/index.ts fp_public/index.ts
deno test --config deno.json --allow-env tests                    # token, links, crypto, estimate
deno lint --config deno.json
```
The migration can be checked on a throwaway local Postgres with stub ForgeOS tables before `db push`;
it is written to be safe to run twice.
Manual test steps per phase are in `docs/PHASE-*.md`.
