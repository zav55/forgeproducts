# Forge Products — Spec

Status: planned Dec 15, 2026. Forge's own version of Monetise's product system (Synthesise AI + Ghostwriter OS), built around our flow: real creator → product → live Whop product → Auto Split.

## One line
Turn a creator's real content and expertise into a finished digital product (ebook, course, challenge), its sales page and launch copy, and publish it to Whop with the revenue split ready.

## Research summary (Dec 15, 2026)
- **Monetise** (Iman Gadzhi, $1,995 one-time, runs on Whop). Partnership flow: find a creator → reach out with a specific monetisation opportunity → develop the product → promote it to the creator's audience. 2026 version also targets people with no audience.
- **Synthesise AI** (inside Monetise): give it a topic or a creator; it finds the niche, maps the product and builds it. 4 steps: (1) find the Unique Value Zone, (2) turn 100+ sources into a 3–5 step map, (3) package as ebook / challenge / plan (outline, cover, Product Charter, PDF table of contents with chapters + worksheets), (4) launch an MVP and validate with the first sale.
- **Ghostwriter OS** (inside Monetise): sales pages, emails, ad copy.
- **Their gaps (our opening):** no proof of chapter quality or sales in public walkthroughs; doesn't supply missing expertise or find buyers; stops before a live, paid product; ~12-month access.
- **Our edge:** starts from the creator ForgeOS already found (real content + real audience questions), injects the creator's own expertise through an interview, and ends with a live Whop product + Auto Split. Included in the $97 Forge community.
- Rule: build our own system on the same ideas. Never copy Monetise's lessons, names or materials.

## The 8 agents (full vision)
1. **Creator research** — creator's top posts, captions, reel transcripts and the questions their audience asks in comments. If the creator connects their own Instagram in the Deal Room, use their full insights (official API).
2. **Opportunity (our UVZ)** — audience problems × creator expertise → 3 product directions, each scored, with a check of what similar products already sell.
3. **Method map** — a 3–5 step framework + the before/after transformation.
4. **Product charter** — audience, promise, format, modules, price, bonuses. Creator approves.
5. **Creator interview** — ~10 questions the creator answers by text or voice note, so the content carries real expertise.
6. **Builder** — full ebook chapters / course lessons / challenge days, worksheets, cover image, PDF export.
7. **Ghostwriter** — sales page, 3–5 launch emails, creator posts + story scripts, DM scripts.
8. **Publisher** — creates the Whop product (course + lessons or file download), price, checkout link → hands off to Forge Auto Split.

## Checkpoints
- Creator approves the direction and the charter.
- Builder (monetized member) edits everything.
- Nothing is published without the builder's approval.

## Stages
| Stage | Scope | When |
|---|---|---|
| v1 (launch) | Agent 1 (creator audit from data already in Forge), agent 2 (opportunity: 3 scored product directions), agent 3 folded into the charter, agents 4, 5, 6 (ebook only), 7 (sales page + emails + posts), 8 (publish to Whop → Auto Split). | ~4 days, before launch |
| v2 | Fresh deep research beyond Forge's saved data (comment mining at scale, competitor product check), courses and challenges | After the first real launch |
| v3 | Idea validation, chatbot per product, template library from products that sold, sales analytics | With launch data |

## v1 screens
1. **Products** — list with status (Audit / Charter / Interview / Building / Launch kit / Published).
2. **New product** — **Pick creator from Forge** (Pipeline / Scan / Deal Room). Everything Forge already knows about the creator loads automatically: profile, followers, engagement, niche, scores, saved posts and captions, deep-scan analysis, notes and Deal Room history. If something is missing, it runs the existing ForgeOS Scan for that creator — no new scraper.
3. **Audit & opportunity** — creator audit (who the audience is, what they ask and struggle with, what content performs, existing products/links, gaps) + **3 product directions**, each with a score, the promise, the format and a suggested price. Builder picks one (or edits it).
3b. **Sample product (pitch)** — made BEFORE the creator agrees, from the audit + their public content only: a cover, a 3–5 page preview PDF (intro + one chapter + table of contents), what their audience keeps asking for, and an estimated launch range. Shared as a private preview link the scout attaches to the DM. Every page is marked "Sample made for @creator — not for sale". Opens are tracked so the scout knows when to follow up.
4. **Charter** — AI draft (includes the 3–5 step method map and before/after transformation), editable; **Send to creator** (public link) → creator taps Approve or leaves notes.
5. **Interview** — AI writes ~10 questions from the charter; creator answers on a public link by text or voice note (transcribed).
6. **Build** — chapter list; each chapter: Generate · Edit · Regenerate; worksheets; cover (Gemini image); **Export PDF**.
7. **Launch kit** — sales page copy, 3–5 emails, 5 posts, story scripts, DM scripts; all editable, copy buttons.
8. **Publish (automatic)** — publishes to Zav's Whop automatically once all 4 gates pass: (1) creator approved the charter, (2) quality check passed, (3) everyone accepted the split in Forge Auto Split, (4) $1 test checkout succeeded once for this product. Then it creates the Whop product, uploads the PDF (or course lessons later), sets the price, returns the checkout link → **Set up split** (opens Forge Auto Split with the product).

## Launch-kit extras (v1)
- **Story polls:** 2–3 Instagram story polls for the creator to check the chosen direction with their real audience.
- **Quality check (blocks publishing):** no `[ASK CREATOR]` gaps left, not generic AI text, matches the charter promise, no income/medical claims.
- **7-day launch calendar:** a post, a story and an email for each day.

## Later ideas
- Pre-sell / founding-price waitlist on Whop before building (right after launch)
- Buyer onboarding: welcome message, quick-start page, day 1/3/7 check-ins (right after launch)
- Chapters → 3–5 posts/reels each in Forge Content format (after launch)
- Product ladder: ebook → challenge → course → community for the same buyers (with sales data)

## Rules (do / don't)
- DO mark every sample "Sample made for @creator — not for sale" and keep it as a private link. DON'T publish, sell or post a sample, or use the creator's name publicly before they agree.
- DO build samples only from public content and the audit. DON'T invent quotes, results or testimonials for the creator.
- DO label every revenue number as an estimate. DON'T promise income.
- DO build from the creator's own answers. DON'T publish a product whose content is only generic AI text.
- DO get the creator's approval on the charter before building. DON'T publish without the builder's approval.
- DO sell only through the Whop checkout link so Auto Split works. DON'T publish to any other store.
- DO keep keys in Supabase secrets. DON'T put keys in code or the browser.
- DON'T copy Monetise / Synthesise content, names or materials.
