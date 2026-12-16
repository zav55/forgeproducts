export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-forgeos-session",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json" },
  });
}

/** A failure the screen can show as-is: `error` is written for people, `code` for code. */
export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export function fail(status: number, code: string, error: string): never {
  throw new HttpError(status, code, error);
}

export function handleError(e: unknown): Response {
  if (e instanceof HttpError) return json({ ok: false, code: e.code, error: e.message }, e.status);
  console.error(e);
  return json({ ok: false, code: "server_error", error: "Something went wrong on our side. Try again." }, 500);
}

export async function readBody(req: Request, maxBytes = 2_000_000): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > maxBytes) fail(413, "too_large", "That request is too large.");
  if (!text) return {};
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" ? v : {};
  } catch {
    fail(400, "bad_json", "The request was not valid JSON.");
  }
}

export const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
