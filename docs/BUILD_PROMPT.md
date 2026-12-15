You are building **Forge Products v1** in this repo (zav55/forgeproducts). Read `docs/SPEC.md` fully before writing any code — it is the source of truth. Build ONLY the v1 stage; v2 and v3 are later.

## What it is
A tool for Forge community builders (monetized members) to turn a creator's expertise into a finished ebook, its sales page and launch copy, and publish it to Whop so Forge Auto Split can split every sale. Flow: pick creator from Forge → audit & opportunity (3 product directions) → sample product for the pitch → charter (creator approves) → creator interview → build chapters → launch kit → publish to Whop → Set up split.

## Stack (keep it simple)
- Frontend: Vite + React + TypeScript, its own Vercel project, mobile-first for creator links, desktop-friendly for builders.
- Backend: the SAME Supabase project ForgeOS uses (`vlemfxzahhvrkegdorpp`). Prefix every new table, bucket and edge function with `fp_`. Row-level security: each builder sees only their own products; I (Zav, admin) see everything.
- Login: check how zav55/forgeos signs users in (HMAC-signed session token in `localStorage.forgeos_session_token`) and reuse it. If you can't, stop and tell me before choosing another auth. Creator links (charter approval, interview) work without login: signed, single-purpose, 14-day tokens.
- AI text (charter, interview questions, chapters, worksheets, launch kit): Claude Haiku 5.5 (`claude-haiku-5-5`) with the ForgeOS Anthropic key from Supabase secrets. Keep the model name in one config value so I can switch it.
- Voice notes: transcribe with Gemini Flash-Lite using the builder's Gemini key (Supabase, encrypted).
- Cover image: Gemini image model with the builder's Gemini key. Illustrations only, never real people's faces.
- PDF export: generate in the browser (e.g. @react-pdf/renderer). Clean layout: cover, table of contents, chapters, worksheets. Inter font.
- Whop: Whop API with MY business account API key (Supabase secret). Use docs.whop.com — do not guess endpoints. Create the product (as a draft until I publish), attach the PDF as a downloadable file, create the plan/price, return the checkout link. The product is created in MY Whop business.
- Creator data: Forge already stores creators (ForgeOS Pipeline, Scan results incl. deep scans, Deal Rooms). FIRST inspect zav55/forgeos and the Supabase schema, list every table/function that holds creator data, and show me the mapping before building. Read from them only (never write to ForgeOS tables). If data is missing, call the existing ForgeOS Scan function — do not build a new scraper.
- Hand-off: **Set up split** button opens Forge Auto Split (zav55/forgesplite) with the Whop product ID.

## Data (draft)
- `fp_products`: id, owner_id, creator_name, creator_handle, niche, audience, problem, format, price, status, whop_product_id, checkout_url, created_at.
- `fp_audits`: product_id, source_refs (which Forge records were used), audit (json), directions (json: 3 scored options), chosen_direction, created_at.
- `fp_samples`: product_id, cover_path, preview_pdf_path, preview_token, estimate (json, labelled estimate), opened_at, open_count, created_at.
- `fp_charters`: product_id, content (json), version, creator_status (pending / approved / changes), creator_notes, approved_at.
- `fp_interviews`: product_id, questions (json), answers (json: text and/or voice transcript + audio path), completed_at.
- `fp_chapters`: product_id, position, title, content, worksheet, status.
- `fp_launch_kits`: product_id, sales_page, emails (json), posts (json), stories (json), dm_scripts (json).
- `fp_events`: audit log (who, what, when) incl. every AI call (model, tokens, cost) and every Whop call.
- Storage bucket `fp_files`: voice notes, covers, PDFs.

## Screens
Dark purple theme, Inter font, gradient buttons (`--p:#7b5cf6`, `--p2:#22d3ee`). Calm, simple, every action in 1–3 taps. Exactly the v1 screens in the spec: Products · New product (pick creator from Forge) · Audit & opportunity · Sample product (pitch) · Charter · Interview · Build · Launch kit · Publish.

## Agent rules (put these in each prompt)
- Write in the creator's voice using their interview answers. Quote their own examples and stories.
- If an answer is missing for a chapter, mark it `[ASK CREATOR: …]` instead of inventing facts.
- No income claims or guarantees, no medical/legal/financial promises, no fake testimonials.
- End each generation with a short self-check: does it match the charter's promise and audience?

## Build in phases. Stop after each phase, show me how to test it, list any secrets or setup I must do, and wait for my OK.
1. **Phase 1 — creator + audit + sample:** map Forge's creator data (show me first), tables, login, Products list, Pick creator from Forge, audit, 3 scored directions, pick one, sample product (cover + 3–5 page preview PDF + estimate) as a private preview link marked "Sample made for @creator — not for sale", open tracking.
1b. **Phase 1b — charter:** AI charter (with method map), edit, Send to creator, public approval page.
2. **Phase 2 — interview:** AI questions from the charter, public interview page (text + voice note), transcription, answers shown to the builder.
3. **Phase 3 — build:** chapters + worksheets (generate / edit / regenerate one at a time), cover, PDF export.
4. **Phase 4 — launch kit + publish:** sales page, emails, posts, stories, DM scripts, story polls, 7-day launch calendar, quality check; Set up split hand-off; automatic publish to my Whop once all 4 gates pass (creator approved charter, quality check passed, everyone accepted the split in Auto Split, $1 test checkout succeeded for this product). Until then the Whop product stays a draft.

## Rules (do / don't)
- DO read existing files before changing them. DON'T build v2/v3 features (new scrapers, large-scale comment mining, competitor checks, courses, chatbots, analytics).
- DO keep every key in Supabase secrets. DON'T put keys in code or the browser.
- DO require the creator's charter approval before building, and my approval before publishing.
- DO keep Whop products as drafts until all 4 publish gates pass; then publish automatically. DON'T publish if any gate fails — show which one.
- DO mark samples "not for sale" and keep them private. DON'T publish or sell a sample or use the creator's name publicly before they agree. DON'T invent quotes, results or testimonials.
- DON'T copy Monetise / Synthesise content, names or materials.
- DON'T touch ForgeOS, Deal Rooms, Forge Content or Auto Split tables or functions.
- DO commit to a branch per phase and open a PR; DON'T push to main directly.
- DO write a `CLAUDE.md` in this repo with how to run, deploy and test it.
