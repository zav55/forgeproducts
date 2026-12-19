# Phase 1b: charter

## What's in it
- **Charter step** (unlocks once a direction is chosen). The AI writes the charter from the audit, the chosen direction and the sample: title, promise, who it's for, before → after, the creator's **3–5 step method map** (with an original name), 5–8 chapters with a worksheet each, price, bonuses, what we'll ask the creator for, and what the ebook does **not** promise. Same agent rules as everywhere: creator's voice, `[ASK CREATOR: …]` instead of invented facts, no income/medical/legal/financial promises, self-check at the end.
- **Edit** every field (add/remove method steps 3–5 and chapters 3–12). Empty required fields are refused on screen and on the server.
- **Send to creator**: a signed 14-day link (`/c/…`, noindex), copied for the DM. "Turn off link" any time.
- **Creator's page** (phone-first, no login): reads the charter, then **Approve** (types their name) or **Ask for changes** (writes notes). Nothing is published or sold until they agree.
- **Versions**: once the creator has seen a version, any edit saves a *new* version that needs approval again, so an approval always belongs to the exact text they saw. Approval sets the product to **Interview** (Phase 2).
- Every AI call, send, open, approval and change request is logged in `fp_events`.

## Data
`fp_charters`: product_id, version, content (json), creator_status (draft / pending / approved / changes), creator_notes, creator_name, approved_at, link_token, link_expires_at, sent_at, responded_at. RLS on, no browser access.

## How to test (5 minutes)
1. Open a product where you've chosen a direction → **Charter** tab → **Write the charter** (~30 s).
2. **Edit** → change the price, add a bonus on a new line → **Save**.
3. **Send to creator** → the link is copied. Open it on your phone in a private window.
4. Tap **Ask for changes**, write a note, send. Back in the app (refresh): "Changes asked" with the note.
5. **Edit** → fix it → **Save as new version** (version goes up) → **Send to creator** again.
6. On the phone, open the new link → **Approve** → type a name. Back in the app: "Approved by …", the Charter step gets a tick and the product status becomes **Interview**.
7. Old links stop working once a new version exists or you tap **Turn off link**.
