# Phase 2: creator interview

## What's in it
- **Interview tab** (opens once the creator has approved the charter). The AI writes ~10 questions from the approved charter: the creator's own story, real examples, the exact steps they use, mistakes people make, what they tell people in DMs. Every method step and chapter is covered. You can edit, add or remove questions (3–15).
- **Send to creator**: a signed 14-day link (`/i/…`, noindex). Turn it off any time.
- **Creator's page** (phone-first, no login): one question per screen, progress bar, answer by **typing** (saves as they type) or **voice note** (tap the mic, up to 4 minutes). They can stop and come back with the same link, then tap **Send my answers**.
- **Voice notes** are recorded in the browser as 16 kHz mono WAV (works on iPhone and Android; every Gemini model accepts it), stored privately in `fp_files`, and turned into text with the **builder's own Gemini key** (`gemini-2.5-flash-lite` by default, `FP_GEMINI_TRANSCRIBE_MODEL` to change). No key yet? The audio is kept and you tap **Transcribe** after adding the key in Settings.
- **Builder view**: every question with the typed answer, an audio player and the transcript, plus answered count and status (sent / in progress / completed).
- Every AI call, transcription, answer and completion is logged in `fp_events`.

## Data
`fp_interviews`: product_id, charter_id + version, questions (json), answers (json: text, audio_path, transcript, transcript_status), status, link_token, link_expires_at, sent_at, completed_at. Answers are saved one at a time by `fp_interview_set_answer`, so two devices can't overwrite each other.

## How to test (10 minutes)
1. Settings → make sure your Gemini key is saved.
2. Open a product whose charter is **approved** → **Interview** → **Write the questions** (~20 s). Edit one, save.
3. **Send to creator** → open the link on your phone.
4. Q1: type an answer, wait for "Saved". Q2: tap the mic, talk 20 seconds, tap stop → "What we heard" shows the transcript.
5. Close the page, open the link again: it starts at the first unanswered question.
6. Finish → **Send my answers**.
7. Back in the app → **Refresh answers**: typed answer, audio player and transcript, status "completed".
