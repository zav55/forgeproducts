# Phase 1: creator + audit + sample

## What's in it
- **Login**: the ForgeOS emailed code, then ForgeOS's `verify-email` returns the same signed session token (`forgeos_session_token`). No new auth.
- **Products**: your products with status and how often the sample was opened. Admins (`OWNER_EMAILS`) also get **All products**: every product any builder made.
- **New product → Pick creator from Forge**: one list from Pipeline, Vault, Clip queue and the Deal Rooms you're in. Tap a creator to see what Forge knows. If there are no captions or comments yet, **Run Forge Scan** (ForgeOS's own `creator-scan`, your daily limit, saves to your Pipeline). Optional deep scan.
- **Audit & opportunity**: Claude reads everything Forge has and writes the audit (audience, what they ask, struggles, what works, existing products, gaps, voice, missing data) plus **3 scored ebook directions** (demand / fit / proof / ease, promise, method steps, price). Pick one and edit it.
- **Sample (pitch)**: title, contents, intro, one chapter + worksheet, what the audience asks for, and a labelled launch estimate. Optional Gemini cover (your key, illustration only, no people). **Create private link** draws the 4–5 page PDF in your browser, uploads it, and gives a signed 14-day link. Every page says "Sample made for @creator — not for sale". Opens are counted. You can turn the link off.

## Ownership
Forge owns every product (the Whop product will be in Zav's business). The builder who made it sees and works on it. Admins see all of them on **All products**.

## Where creator data comes from (read only)
| Forge source | Table / function |
|---|---|
| Pipeline | `public.so_creators` (captions, comments, hashtags, scan fields, notes) |
| Vault / Clip queue | `public.so_creator_vault`, `public.so_clip_queue` (also matched to the Pipeline row with the same handle) |
| Deep scan, Creator File, memory, history, scan jobs | `so_creator_deep`, `so_creator_files`, `so_creator_memory`, `so_creator_snapshots`, `so_scan_jobs` |
| Deal Room | `dealrooms.rooms` + last 40 text messages from `dealrooms.messages` (rooms you're a member of) |
| Missing data | ForgeOS `creator-scan` (`scan` / `deep`) |
Each audit stores the records it used in `fp_audits.source_refs`.

## Setup before testing
1. Apply the migration: `supabase db push` (creates only `fp_*` objects and the private `fp_files` bucket).
2. No new secrets needed (`FP_KEY_SECRET` / `FP_LINK_SECRET` are optional and derived when unset). Set `FP_APP_URL` only if the app isn't at https://forgeproducts.vercel.app.
3. Deploy `fp_api` and `fp_public` with `--no-verify-jwt`.
4. Create the Vercel project from this repo with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. In Supabase Auth → URL configuration, nothing new is needed (the code is typed, not a link).

## How to test (10 minutes)
1. Open the app, enter your Forge email, type the 6-digit code. You land on **Products** (empty).
2. **Settings** → paste your Gemini key → Save. You see "Saved key ending in ••••".
3. **New product** → filter chips show how many creators each source has. Search a handle. Tap a creator.
   - If "Captions saved" is unticked, tap **Run Forge Scan**, then the ticks update.
4. **Start product** → the audit runs by itself (~30 s). Check the 3 cards add up (score, bars, price) and the audit cites real comments.
5. **Choose this one** → edit the title or price → **Use this direction**. You move to **Sample**.
6. **Make the sample** (~30 s) → **Make a cover** (optional) → **Create private link**. The link is copied.
7. Open the link in a private window on your phone: black band "Sample made for @… — not for sale", cover, what the audience asks, contents, intro, estimate, **Open the preview PDF** (4–5 pages, watermark on each).
8. Back in the app (refresh): **1 open**, "Last opened just now". Reloading the creator page in the same tab doesn't count again.
9. **Turn off** → the link now says "This preview isn't available".
10. Admin only: **All products** lists every builder's products with "Built by …".

## What's not in Phase 1
Charter (1b), interview (2), build (3), launch kit + publish (4). They show as locked steps.
