// One place for every Claude call: model from CONFIG, JSON shaped by a Zod
// schema (structured outputs), and one fp_events row per call with tokens + cost.

import Anthropic from "npm:@anthropic-ai/sdk@1.14.0";
import { zodOutputFormat } from "npm:@anthropic-ai/sdk@1.14.0/helpers/zod";
import type { z } from "npm:zod@4.6.7";
import { CONFIG, SECRETS } from "./config.ts";
import { logEvent } from "./db.ts";
import { fail } from "./http.ts";

let client: Anthropic | null = null;
function anthropic(): Anthropic {
  if (!SECRETS.anthropicKey) fail(500, "not_configured", "The AI key isn't set up on the server yet.");
  if (!client) client = new Anthropic({ apiKey: SECRETS.anthropicKey, maxRetries: 2 });
  return client;
}

export type AiCall<T extends z.ZodType> = {
  action: string;              // e.g. "ai.audit" (goes to fp_events.action)
  actor: string;
  productId?: string | null;
  system: string;
  prompt: string;
  schema: T;
  maxTokens?: number;
};

export async function generateJson<T extends z.ZodType>(c: AiCall<T>): Promise<z.infer<T>> {
  const started = Date.now();
  let res;
  try {
    res = await anthropic().messages.parse({
      model: CONFIG.aiModel,
      max_tokens: c.maxTokens ?? 16000,
      system: c.system,
      messages: [{ role: "user", content: c.prompt }],
      output_config: { format: zodOutputFormat(c.schema) },
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await logEvent({ product_id: c.productId, actor: c.actor, action: c.action + ".error", model: CONFIG.aiModel, detail: { error: msg.slice(0, 500) } });
    if (e instanceof Anthropic.RateLimitError) fail(429, "ai_busy", "The AI is busy right now. Try again in a minute.");
    if (e instanceof Anthropic.APIError) fail(502, "ai_error", "The AI couldn't finish this. Try again.");
    if (e instanceof Anthropic.APIConnectionError) fail(502, "ai_unreachable", "Couldn't reach the AI. Try again.");
    throw e;
  }

  const inTok = res.usage?.input_tokens ?? 0;
  const outTok = res.usage?.output_tokens ?? 0;
  const cost = (inTok * CONFIG.aiPriceInPerM + outTok * CONFIG.aiPriceOutPerM) / 1_000_000;
  await logEvent({
    product_id: c.productId,
    actor: c.actor,
    action: c.action,
    model: res.model || CONFIG.aiModel,
    input_tokens: inTok,
    output_tokens: outTok,
    cost_usd: Number(cost.toFixed(6)),
    detail: { stop_reason: res.stop_reason, ms: Date.now() - started },
  });

  if (res.stop_reason === "refusal") fail(422, "ai_refused", "The AI declined this request. Edit the inputs and try again.");
  if (res.stop_reason === "max_tokens") fail(502, "ai_too_long", "The answer was too long and got cut off. Try again.");
  if (!res.parsed_output) fail(502, "ai_bad_output", "The AI's answer wasn't in the right shape. Try again.");
  return res.parsed_output as z.infer<T>;
}
