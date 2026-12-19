// Prompts and output shapes. The agent rules from the build brief are in RULES
// and go into every prompt.

import { z } from "npm:zod@4.6.7";

export const RULES = `Rules you always follow:
- Write in the creator's voice. When interview answers exist, build from them and quote the creator's own examples and stories. Before the interview, use only what the creator has publicly posted and the audit.
- If a fact, story, number or example is missing, write [ASK CREATOR: <the exact question>] instead of inventing it.
- No income claims or guarantees. No medical, legal or financial promises. No fake testimonials, results or quotes. Never put words in the creator's mouth that are not in the source material.
- Plain, warm, specific language. No hype, no filler, no generic "AI" phrasing.
- Do not copy or reference any other company's course, product, framework names or materials.
- End with a short self-check: does this match the promise and the audience? Name anything that doesn't.`;

const clip = (s: unknown, n: number) => (typeof s === "string" ? s.slice(0, n) : s == null ? "" : JSON.stringify(s).slice(0, n));

/** A compact, labelled dossier of what Forge knows about the creator. */
// deno-lint-ignore no-explicit-any
export function creatorDossier(d: any): string {
  const b = d?.base || {};
  const p = d?.pipeline || (d?.source === "pipeline" ? b : null) || {};
  const pick = (k: string) => p[k] ?? b[k] ?? "";
  const lines = [
    `Handle: @${d?.handle}`,
    `Name: ${pick("name")}`,
    `Platform: ${pick("platform") || "instagram"}`,
    `Niche: ${pick("niche") || b.post_about || ""}`,
    `Followers: ${pick("followers")}  Engagement %: ${pick("engagement")}  Avg views: ${pick("avg_views")}  Posts: ${pick("posts_count")}`,
    `Bio: ${clip(pick("bio"), 600)}`,
    `Link in bio: ${clip(pick("link_in_bio"), 300)}  Bio links: ${clip(pick("bio_links"), 800)}`,
    `What they post about: ${clip(pick("post_about"), 600)}`,
    `Already sells a product: ${pick("has_product") === true ? "yes" : pick("has_product") === false ? "no" : "unknown"} ${clip(pick("product_note"), 300)}`,
    `Forge notes: ${clip([pick("observation"), pick("notes"), pick("quick_note"), pick("fit_reason")].filter(Boolean).join(" | "), 1500)}`,
    `Scan verdict: ${clip(pick("scan_verdict"), 300)} ${clip(pick("scan_flags"), 600)}`,
    `Scan notes: ${clip(pick("scan_extra"), 2500)}`,
    "",
    `RECENT CAPTIONS (their own words):\n${clip(pick("raw_captions"), 12000) || "(none saved)"}`,
    "",
    `HASHTAGS: ${clip(pick("raw_hashtags"), 1500) || "(none)"}`,
    "",
    `TOP COMMENTS FROM THEIR AUDIENCE:\n${clip(pick("top_comments"), 10000) || "(none saved)"}`,
  ];
  if (d?.deep) lines.push("", deepSection(d.deep));
  if (d?.creator_file?.ai) lines.push("", `FORGE CREATOR FILE: ${clip(d.creator_file.ai, 3000)}`);
  if (d?.memory) lines.push("", `WHAT FORGE REMEMBERS: ${clip(d.memory, 2000)}`);
  if (d?.snapshots?.length) lines.push("", `FOLLOWER HISTORY: ${clip(d.snapshots, 1200)}`);
  if (d?.scan_job?.result) lines.push("", `LATEST SCAN RESULT: ${clip(d.scan_job.result, 4000)}`);
  if (d?.deal_room) lines.push("", `DEAL ROOM: ${clip(d.deal_room, 800)}`);
  if (d?.deal_room_messages?.length) lines.push(`DEAL ROOM CHAT (latest, oldest first):\n${clip(d.deal_room_messages.map((m: { body: string }) => "- " + m.body).join("\n"), 5000)}`);
  return lines.join("\n");
}

/** Deep scan: each post with its caption and audience comments, plus mined demand. */
// deno-lint-ignore no-explicit-any
function deepSection(deep: any): string {
  const posts = Array.isArray(deep?.data?.posts) ? deep.data.posts : [];
  const out = [`DEEP SCAN (${deep?.posts_read ?? posts.length} posts read)`];
  if (deep?.data?.profile) out.push(`Profile: ${clip(deep.data.profile, 300)}`);
  // deno-lint-ignore no-explicit-any
  posts.slice(0, 20).forEach((p: any, i: number) => {
    const comments = Array.isArray(p?.comments)
      // deno-lint-ignore no-explicit-any
      ? p.comments.slice(0, 15).map((c: any) => "  - " + clip(typeof c === "string" ? c : c?.text ?? c, 240)).join("\n")
      : clip(p?.comments, 1200);
    out.push(
      `POST ${i + 1} (${p?.type || "post"}, ${p?.date || ""}, likes ${p?.likes ?? "?"}, views ${p?.views ?? "?"}, comments ${p?.comments_count ?? "?"})`,
      `Caption: ${clip(p?.caption, 900)}`,
      comments ? `Comments:\n${comments}` : "Comments: (none saved)",
    );
  });
  if (deep?.mined) out.push(`WHAT THE AUDIENCE ASKS / WANTS (mined from comments): ${clip(deep.mined, 5000)}`);
  return out.join("\n");
}

// ── Audit & opportunity ─────────────────────────────────────────────────
export const AuditSchema = z.object({
  audit: z.object({
    audience: z.string().describe("Who follows this creator: who they are, where they are stuck, what they want"),
    they_ask: z.array(z.string()).describe("Questions and requests the audience actually writes, close to their wording, only from the comments/data"),
    struggles: z.array(z.string()),
    content_that_works: z.array(z.object({ theme: z.string(), evidence: z.string() })),
    existing_products: z.array(z.string()).describe("Products, links or offers they already have; empty if none found"),
    gaps: z.array(z.string()).describe("What the audience wants that nothing they sell covers yet"),
    voice: z.string().describe("How the creator writes and talks: tone, phrases, style"),
    missing_data: z.array(z.string()).describe("What Forge doesn't know yet that would make this audit better"),
  }),
  directions: z.array(z.object({
    title: z.string().describe("Working title of the ebook"),
    promise: z.string().describe("One sentence: what the reader can do after reading"),
    audience: z.string(),
    problem: z.string(),
    format: z.literal("ebook"),
    method_steps: z.array(z.string()).describe("3 to 5 steps of the creator's method, from their content"),
    price_usd: z.number(),
    score: z.number().describe("0-100 overall"),
    score_parts: z.object({
      demand: z.number().describe("1-10: how often the audience asks for this"),
      fit: z.number().describe("1-10: how well it matches what the creator already teaches"),
      proof: z.number().describe("1-10: how much real material exists to build from"),
      ease: z.number().describe("1-10: how easy to build and sell as a first product"),
    }),
    why: z.string(),
    evidence: z.array(z.string()).describe("Short references to the captions/comments behind it"),
    risks: z.string(),
  })).describe("Exactly 3 product directions, best first"),
  self_check: z.string(),
});
export type Audit = z.infer<typeof AuditSchema>;

export const AUDIT_SYSTEM = `You are the opportunity analyst for Forge Products. You read what Forge already knows about one creator and find the ebook their audience would pay for.
${RULES}
Scoring: score = round((demand*0.35 + fit*0.3 + proof*0.2 + ease*0.15) * 10). Price: a first ebook usually sits between $9 and $49; justify it from the audience.`;

export function auditPrompt(dossier: string): string {
  return `Here is everything Forge has on this creator.

${dossier}

Write the creator audit and exactly 3 different ebook directions, best first. Base every point on the data above. When the data is thin, say so in missing_data instead of guessing.`;
}

// ── Sample product (pitch) ──────────────────────────────────────────────
export const SampleSchema = z.object({
  title: z.string(),
  subtitle: z.string(),
  toc: z.array(z.object({ title: z.string(), summary: z.string() })).describe("5 to 7 chapters"),
  intro: z.string().describe("The ebook's introduction, 250-400 words, paragraphs separated by blank lines"),
  chapter: z.object({
    number: z.number(),
    title: z.string(),
    body: z.string().describe("One full sample chapter, 600-900 words, paragraphs separated by blank lines, short subheadings start with '## '"),
    worksheet: z.object({ title: z.string(), prompts: z.array(z.string()) }),
  }),
  fans_ask: z.array(z.string()).describe("4-6 things this creator's audience keeps asking for, from the audit"),
  self_check: z.string(),
});
export type Sample = z.infer<typeof SampleSchema>;

export const SAMPLE_SYSTEM = `You write a short sample ebook that a Forge builder shows a creator BEFORE the creator has agreed to anything. It exists to show the creator what their product could look like.
${RULES}
This sample is built only from the creator's public content and the audit. Do not invent personal stories, client results, numbers or quotes. Where the real book would need the creator's own story, write [ASK CREATOR: ...].`;

// deno-lint-ignore no-explicit-any
export function samplePrompt(dossier: string, audit: any, direction: any): string {
  return `CREATOR DATA
${dossier}

AUDIT
${JSON.stringify(audit).slice(0, 8000)}

CHOSEN DIRECTION
${JSON.stringify(direction)}

Write the sample: a title and subtitle, a table of contents (5-7 chapters following the method steps), the introduction, and the one chapter that best shows the method, with a short worksheet. Then list what their audience keeps asking for.`;
}

// ── Product charter (with the method map) ──────────────────────────────
export const CharterSchema = z.object({
  title: z.string(),
  subtitle: z.string(),
  audience: z.string().describe("Exactly who this ebook is for, in the audience's own terms"),
  promise: z.string().describe("One sentence: what the reader will be able to do after reading. No income or health guarantees."),
  transformation: z.object({
    before: z.string().describe("Where the reader is now: the struggle, in their words"),
    after: z.string().describe("Where they are after following the method"),
  }),
  method: z.object({
    name: z.string().describe("A short, original name for the creator's method (not borrowed from any other company)"),
    steps: z.array(z.object({
      name: z.string(),
      what: z.string().describe("What the reader does in this step"),
      why: z.string().describe("Why it works, from the creator's content"),
    })).describe("3 to 5 steps"),
  }),
  format: z.literal("ebook"),
  chapters: z.array(z.object({
    title: z.string(),
    outcome: z.string().describe("What the reader can do after this chapter"),
    worksheet: z.string().describe("The worksheet or exercise at the end of the chapter"),
  })).describe("5 to 8 chapters that follow the method steps"),
  price_usd: z.number(),
  bonuses: z.array(z.string()).describe("0 to 3 simple bonuses the creator can really deliver (e.g. a checklist); none if not obvious"),
  creator_provides: z.array(z.string()).describe("What we will ask the creator for in the interview: stories, examples, steps only they know"),
  not_included: z.array(z.string()).describe("What this ebook does NOT promise or cover, to keep it honest"),
  self_check: z.string(),
});
export type Charter = z.infer<typeof CharterSchema>;

export const CHARTER_SYSTEM = `You write the product charter for an ebook a Forge builder will make with a creator. The creator reads it on their phone and approves it or asks for changes, so it must be clear, short and honest.
${RULES}
The method map is the heart of the charter: 3-5 steps that come from what the creator already teaches in their posts. Name the method originally. Where the method needs the creator's own experience, list it under creator_provides instead of inventing it.`;

// deno-lint-ignore no-explicit-any
export function charterPrompt(dossier: string, audit: any, direction: any, sample: any): string {
  return `CREATOR DATA
${dossier}

AUDIT
${JSON.stringify(audit).slice(0, 8000)}

CHOSEN DIRECTION (the builder may have edited it; follow it)
${JSON.stringify(direction)}

${sample ? `SAMPLE THE CREATOR WAS SHOWN (keep the charter consistent with it)\n${JSON.stringify({ title: sample.title, subtitle: sample.subtitle, toc: sample.toc }).slice(0, 3000)}\n` : ""}
Write the product charter.`;
}

// ── Creator interview ──────────────────────────────────────────────────
export const InterviewSchema = z.object({
  questions: z.array(z.object({
    q: z.string().describe("One clear, friendly question the creator can answer by voice in 1-3 minutes"),
    why: z.string().describe("One short line for the creator: why we ask this"),
    chapter: z.string().describe("Which charter chapter or method step this feeds"),
  })).describe("About 10 questions, in a natural order"),
  self_check: z.string(),
});

export const INTERVIEW_SYSTEM = `You write the interview questions a Forge builder sends to a creator so the ebook carries the creator's real expertise, stories and examples.
${RULES}
Ask for what only the creator knows: their own story, real examples from their work or life, the exact steps they use, mistakes people make, what they tell people in DMs. Each question asks for one thing. No yes/no questions. Warm and simple, written to the creator as "you". Never ask for income figures or private data about other people.`;

// deno-lint-ignore no-explicit-any
export function interviewPrompt(charter: any): string {
  return `APPROVED CHARTER
${JSON.stringify(charter).slice(0, 12000)}

Write about 10 interview questions that cover every method step and chapter, starting with an easy one about their own story. Use the "creator_provides" list.`;
}
