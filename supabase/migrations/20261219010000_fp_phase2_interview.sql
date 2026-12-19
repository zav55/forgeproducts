-- Forge Products, Phase 2: the creator interview. Only creates fp_* objects.
-- Questions come from the APPROVED charter; the creator answers on a signed
-- 14-day link by text or voice note (stored in fp_files, transcribed with the
-- builder's own Gemini key).

create table if not exists public.fp_interviews (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid not null references public.fp_products(id) on delete cascade,
  charter_id      uuid references public.fp_charters(id) on delete set null,
  charter_version int,
  questions       jsonb not null,               -- [{id, q, why, chapter}]
  answers         jsonb not null default '{}'::jsonb,  -- {qid: {text, audio_path, transcript, transcript_status, updated_at}}
  status          text not null default 'draft'
                  check (status in ('draft','sent','in_progress','completed')),
  link_token      text unique,
  link_expires_at timestamptz,
  sent_at         timestamptz,
  completed_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists fp_interviews_product_idx on public.fp_interviews (product_id, created_at desc);

alter table public.fp_interviews enable row level security;
revoke all on public.fp_interviews from anon, authenticated;

-- Voice notes are recorded as WAV in the browser (every Gemini model accepts it).
update storage.buckets
   set allowed_mime_types = array['application/pdf','image/png','image/jpeg','image/webp',
                                  'audio/wav','audio/x-wav','audio/webm','audio/mpeg','audio/mp4','audio/ogg']
 where id = 'fp_files';

-- Save one answer atomically (two tabs or a slow phone can't overwrite each other's other answers).
create or replace function public.fp_interview_set_answer(p_id uuid, p_qid text, p_patch jsonb)
returns jsonb language sql security definer set search_path = public, pg_temp as $$
  update fp_interviews
     set answers = jsonb_set(answers, array[p_qid],
                             coalesce(answers->p_qid, '{}'::jsonb) || p_patch || jsonb_build_object('updated_at', now()), true),
         status = case when status in ('draft','sent') then 'in_progress' else status end,
         updated_at = now()
   where id = p_id
  returning answers
$$;
revoke all on function public.fp_interview_set_answer(uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.fp_interview_set_answer(uuid, text, jsonb) to service_role;
