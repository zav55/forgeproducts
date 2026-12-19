export type Source = "pipeline" | "vault" | "clip_queue" | "deal_room";

export type ForgeCreator = {
  source: Source; ref: string; name: string | null; handle: string; platform: string | null;
  niche: string | null; followers: number | null; engagement: number | null; grade: string | null;
  fit_score: number | null; bio: string | null; stage: string | null; updated_at: string | null;
  has_captions: boolean; has_comments: boolean; scanned: boolean; has_deep: boolean;
};

export type CreatorDetail = {
  source: Source; ref: string; handle: string; name: string; niche: string;
  followers: number; engagement: number | null;
  has_captions: boolean; has_comments: boolean; has_deep: boolean; scanned: boolean;
  deal_room: { id: string; name: string; status: string } | null;
};

export type Status = "audit" | "sample" | "charter" | "interview" | "building" | "launch_kit" | "published" | "archived";

export type Product = {
  id: string; owner_id: string; creator_name: string | null; creator_handle: string;
  creator_source: Source; niche: string | null; audience: string | null; problem: string | null;
  title: string | null; format: "ebook"; price: number | null; status: Status;
  whop_product_id: string | null; checkout_url: string | null; created_at: string; updated_at: string;
  sample?: { open_count: number; last_opened_at: string | null } | null;
};

export type Direction = {
  title: string; promise: string; audience: string; problem: string; format: "ebook";
  method_steps: string[]; price_usd: number; score: number;
  score_parts: { demand: number; fit: number; proof: number; ease: number };
  why: string; evidence: string[]; risks: string;
};

export type AuditRow = {
  id: string; product_id: string; source_refs: unknown[]; created_at: string;
  chosen_direction: number | null; directions: Direction[];
  audit: {
    audience: string; they_ask: string[]; struggles: string[];
    content_that_works: { theme: string; evidence: string }[];
    existing_products: string[]; gaps: string[]; voice: string; missing_data: string[]; self_check?: string;
  };
};

export type Estimate = {
  label: string; price: number; followers: number; engagement_pct: number | null;
  buyers_low: number; buyers_high: number; revenue_low: number; revenue_high: number; assumptions: string[];
};

export type SampleContent = {
  title: string; subtitle: string;
  toc: { title: string; summary: string }[];
  intro: string;
  chapter: { number: number; title: string; body: string; worksheet: { title: string; prompts: string[] } };
  fans_ask: string[]; self_check: string;
};

export type SampleView = {
  id: string; content: SampleContent; estimate: Estimate;
  cover_url: string | null; pdf_url: string | null; has_pdf: boolean; has_cover: boolean;
  link_live: boolean; link_expires_at: string | null;
  opened_at: string | null; last_opened_at: string | null; open_count: number; created_at: string;
};

export type Me = { email: string; workspace: string; admin: boolean; plan: string; gemini_key: { hint: string; updated_at: string } | null; ai_model: string };

export type CharterContent = {
  title: string; subtitle: string; audience: string; promise: string;
  transformation: { before: string; after: string };
  method: { name: string; steps: { name: string; what: string; why: string }[] };
  format: "ebook";
  chapters: { title: string; outcome: string; worksheet: string }[];
  price_usd: number; bonuses: string[]; creator_provides: string[]; not_included: string[];
  self_check: string;
};

export type CharterStatus = "draft" | "pending" | "approved" | "changes";

export type CharterView = {
  id: string; version: number; content: CharterContent; creator_status: CharterStatus;
  creator_notes: string | null; creator_name: string | null; approved_at: string | null;
  sent_at: string | null; responded_at: string | null; updated_at: string;
  link_live: boolean; link_expires_at: string | null;
};

export type InterviewQuestion = { id: string; q: string; why: string; chapter: string };
export type InterviewAnswer = { text?: string; audio_path?: string; audio_url?: string | null; transcript?: string; transcript_status?: string; updated_at?: string };
export type InterviewView = {
  id: string; charter_version: number; questions: InterviewQuestion[]; answers: Record<string, InterviewAnswer>;
  status: "draft" | "sent" | "in_progress" | "completed"; answered: number; total: number;
  sent_at: string | null; completed_at: string | null; updated_at: string; link_live: boolean; link_expires_at: string | null;
};
