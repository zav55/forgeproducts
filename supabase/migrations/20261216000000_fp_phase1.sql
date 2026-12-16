-- Forge Products, Phase 1: products, audits, samples, events, builder keys,
-- the private fp_files bucket, and two read-only helpers over Forge's creator data.
--
-- Access model: the browser never reads these tables. Every read and write goes
-- through the fp_api / fp_public edge functions (service role), which check the
-- ForgeOS session token: a builder sees only rows where owner_id = their email,
-- admins (OWNER_EMAILS) see everything. RLS is ON with no policies, so anon and
-- authenticated get nothing even with the public anon key.
--
-- This migration only CREATES fp_* objects. It never alters ForgeOS, Deal Rooms,
-- Forge Content or Auto Split objects; the two helpers only SELECT from them.


-- ── Products ────────────────────────────────────────────────────────────
create table if not exists public.fp_products (
  id              uuid primary key default gen_random_uuid(),
  owner_id        text not null,                    -- builder email (lower case)
  workspace       text,                             -- builder's ForgeOS workspace
  creator_name    text,
  creator_handle  text not null,
  creator_source  text not null check (creator_source in ('pipeline','vault','clip_queue','deal_room','manual')),
  creator_ref     text,                             -- id of the Forge record it came from
  niche           text,
  audience        text,
  problem         text,
  format          text not null default 'ebook' check (format in ('ebook')),
  title           text,
  price           numeric(10,2),
  status          text not null default 'audit'
                  check (status in ('audit','sample','charter','interview','building','launch_kit','published','archived')),
  whop_product_id text,
  checkout_url    text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists fp_products_owner_idx on public.fp_products (owner_id, created_at desc);
create index if not exists fp_products_status_idx on public.fp_products (status);

-- ── Audit & opportunity ─────────────────────────────────────────────────
create table if not exists public.fp_audits (
  id               uuid primary key default gen_random_uuid(),
  product_id       uuid not null references public.fp_products(id) on delete cascade,
  source_refs      jsonb not null default '[]'::jsonb,  -- which Forge records were read
  audit            jsonb,
  directions       jsonb,                                -- 3 scored options
  chosen_direction int check (chosen_direction between 0 and 2),
  created_at       timestamptz not null default now()
);
create index if not exists fp_audits_product_idx on public.fp_audits (product_id, created_at desc);

-- ── Sample product (pitch) ──────────────────────────────────────────────
create table if not exists public.fp_samples (
  id               uuid primary key default gen_random_uuid(),
  product_id       uuid not null references public.fp_products(id) on delete cascade,
  content          jsonb,                  -- title, toc, intro, chapter, fans_ask
  estimate         jsonb,                  -- always labelled as an estimate
  cover_path       text,                   -- fp_files/<product>/sample-cover.png
  preview_pdf_path text,                   -- fp_files/<product>/sample-preview.pdf
  preview_token    text unique,            -- id inside the signed link; null = no link yet
  link_expires_at  timestamptz,
  opened_at        timestamptz,            -- first open
  last_opened_at   timestamptz,
  open_count       int not null default 0,
  created_at       timestamptz not null default now()
);
create index if not exists fp_samples_product_idx on public.fp_samples (product_id, created_at desc);

-- ── Audit log (incl. every AI call and, later, every Whop call) ─────────
create table if not exists public.fp_events (
  id            bigint generated always as identity primary key,
  product_id    uuid references public.fp_products(id) on delete set null,
  actor         text,                     -- builder email, 'creator', 'viewer' or 'system'
  action        text not null,
  detail        jsonb not null default '{}'::jsonb,
  model         text,
  input_tokens  int,
  output_tokens int,
  cost_usd      numeric(12,6),
  created_at    timestamptz not null default now()
);
create index if not exists fp_events_product_idx on public.fp_events (product_id, created_at desc);

-- ── Builder keys (Gemini), encrypted in the edge function with FP_KEY_SECRET ──
create table if not exists public.fp_builder_keys (
  owner_id   text not null,
  provider   text not null check (provider in ('gemini')),
  key_enc    text not null,               -- base64(iv).base64(ciphertext), AES-GCM
  key_hint   text,                        -- last 4 characters, for the settings screen
  updated_at timestamptz not null default now(),
  primary key (owner_id, provider)
);

-- ── RLS: on, no policies (service role only) ────────────────────────────
alter table public.fp_products     enable row level security;
alter table public.fp_audits       enable row level security;
alter table public.fp_samples      enable row level security;
alter table public.fp_events       enable row level security;
alter table public.fp_builder_keys enable row level security;
revoke all on public.fp_products, public.fp_audits, public.fp_samples, public.fp_events, public.fp_builder_keys
  from anon, authenticated;

-- ── Storage: private bucket for covers, PDFs and (later) voice notes ────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fp_files', 'fp_files', false, 26214400,
        array['application/pdf','image/png','image/jpeg','image/webp','audio/webm','audio/mpeg','audio/mp4','audio/ogg','audio/wav'])
on conflict (id) do nothing;

-- ── Read-only helpers over Forge's creator data ─────────────────────────
-- Normalised handle: lower case, no "@", no spaces.
create or replace function public.fp_norm_handle(p text)
returns text language sql immutable as $$
  select nullif(lower(regexp_replace(coalesce(p,''), '[@\s]', '', 'g')), '')
$$;

-- Handle from an Instagram/TikTok profile URL.
create or replace function public.fp_handle_from_url(p text)
returns text language sql immutable as $$
  select public.fp_norm_handle(
    (regexp_match(coalesce(p,''), '^https?://(?:www\.)?(?:instagram\.com|tiktok\.com/@?)/?@?([^/?#]+)', 'i'))[1]
  )
$$;

-- Every creator this builder can pick: Pipeline, Vault, Clip queue and the
-- Deal Rooms they are a member of (admins: every room).
create or replace function public.fp_forge_creators(p_workspace text, p_email text, p_admin boolean default false)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $$
  with pipeline as (
    select 'pipeline'::text as source, c.id::text as ref, c.name,
           public.fp_norm_handle(c.handle) as handle, c.platform, c.niche,
           c.followers, c.engagement, c.grade, c.fit_score, c.bio,
           c.deal_stage as stage, coalesce(c.refreshed_at, c.created_at) as updated_at,
           (coalesce(c.raw_captions,'') <> '') as has_captions,
           (coalesce(c.top_comments,'') <> '') as has_comments,
           c.scanned_at is not null as scanned
      from so_creators c
     where c.owner_email = p_workspace and c.archived_at is null
  ), vault as (
    select 'vault', v.id::text, v.name, public.fp_handle_from_url(v.profile_url), v.platform,
           v.post_about, v.followers, v.engagement, null::text, null::int, v.bio,
           v.status, v.created_at, false, false, false
      from so_creator_vault v
     where v.owner_email = p_workspace
  ), clips as (
    select 'clip_queue', q.id::text, q.name,
           coalesce(public.fp_norm_handle(q.handle), public.fp_handle_from_url(q.profile_url)),
           q.platform, q.niche, q.followers,
           nullif(regexp_replace(coalesce(q.engagement,''), '[^0-9.]', '', 'g'), '')::numeric,
           q.grade, q.fit_score, q.bio, q.status, coalesce(q.refreshed_at, q.created_at),
           (coalesce(q.raw_captions,'') <> ''), (coalesce(q.top_comments,'') <> ''), false
      from so_clip_queue q
     where q.owner_email = p_workspace
  ), rooms as (
    select 'deal_room', r.id::text, r.name,
           public.fp_norm_handle(coalesce(r.creator_handle, r.creator_username)),
           'instagram', r.niche, r.follower_count::numeric, null::numeric, null::text, null::int,
           r.sub, r.status, r.updated_at, false, false, false
      from dealrooms.rooms r
     where p_admin
        or exists (select 1 from dealrooms.room_members m
                     join dealrooms.profiles p on p.id = m.user_id
                    where m.room_id = r.id and lower(p.email) = lower(p_email))
  ), allrows as (
    select * from pipeline union all select * from vault
    union all select * from clips union all select * from rooms
  )
  select coalesce(jsonb_agg(to_jsonb(a) order by a.updated_at desc nulls last), '[]'::jsonb)
    from allrows a
   where a.handle is not null
$$;

-- Everything Forge knows about one creator, joined by handle across tables.
create or replace function public.fp_forge_creator_detail(
  p_workspace text, p_email text, p_admin boolean, p_source text, p_ref text)
returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp
as $$
declare
  base jsonb;
  h text;
  v_room uuid;
  v_out jsonb;
begin
  if p_source = 'pipeline' then
    select to_jsonb(c) - 'email' - 'identities' into base
      from so_creators c where c.id::text = p_ref and c.owner_email = p_workspace;
    h := public.fp_norm_handle(base->>'handle');
    v_room := nullif(base->>'room_id','')::uuid;
  elsif p_source = 'vault' then
    select to_jsonb(v) - 'email' into base
      from so_creator_vault v where v.id::text = p_ref and v.owner_email = p_workspace;
    h := public.fp_handle_from_url(base->>'profile_url');
  elsif p_source = 'clip_queue' then
    select to_jsonb(q) - 'email' into base
      from so_clip_queue q where q.id::text = p_ref and q.owner_email = p_workspace;
    h := coalesce(public.fp_norm_handle(base->>'handle'), public.fp_handle_from_url(base->>'profile_url'));
  elsif p_source = 'deal_room' then
    select to_jsonb(r) into base from dealrooms.rooms r
     where r.id::text = p_ref
       and (p_admin or exists (select 1 from dealrooms.room_members m
                                 join dealrooms.profiles p on p.id = m.user_id
                                where m.room_id = r.id and lower(p.email) = lower(p_email)));
    h := public.fp_norm_handle(coalesce(base->>'creator_handle', base->>'creator_username'));
    v_room := (base->>'id')::uuid;
  end if;

  if base is null or h is null then
    return null;
  end if;

  -- If the pick came from Vault / Clip queue / a room, also use the Pipeline row
  -- for the same handle when one exists (it carries captions, comments and scans).
  v_out := jsonb_build_object(
    'source', p_source, 'ref', p_ref, 'handle', h, 'base', base,
    'pipeline', case when p_source = 'pipeline' then null else (
      select to_jsonb(c) - 'email' - 'identities' from so_creators c
       where c.owner_email = p_workspace and public.fp_norm_handle(c.handle) = h and c.archived_at is null
       order by c.created_at desc limit 1) end,
    'deep', (select jsonb_build_object('data', d.data, 'mined', d.mined, 'posts_read', d.posts_read, 'extracted_at', d.extracted_at)
               from so_creator_deep d
              where d.owner_email = p_workspace and public.fp_norm_handle(d.handle) = h
              order by d.extracted_at desc nulls last limit 1),
    'creator_file', (select jsonb_build_object('ai', f.ai, 'generated_at', f.generated_at)
                       from so_creator_files f
                      where f.owner_email = p_workspace and public.fp_norm_handle(f.handle) = h
                      order by f.generated_at desc nulls last limit 1),
    'memory', (select m.memory from so_creator_memory m
                where m.owner_email = p_workspace
                  and public.fp_norm_handle(regexp_replace(m.creator_key, '^[a-z]+:', '')) = h
                order by m.updated_at desc nulls last limit 1),
    'snapshots', (select coalesce(jsonb_agg(jsonb_build_object('at', s.at, 'followers', s.followers, 'engagement', s.engagement) order by s.at), '[]'::jsonb)
                    from (select * from so_creator_snapshots s
                           where s.owner_email = p_workspace and public.fp_norm_handle(s.handle) = h
                           order by s.at desc limit 12) s),
    'scan_job', (select jsonb_build_object('result', j.result, 'deep_result', j.deep_result, 'updated_at', j.updated_at)
                   from so_scan_jobs j
                  where j.owner_email = p_workspace and public.fp_norm_handle(j.username) = h and j.status = 'done'
                  order by j.updated_at desc limit 1)
  );

  if v_room is null then
    select r.id into v_room from dealrooms.rooms r
     where public.fp_norm_handle(coalesce(r.creator_handle, r.creator_username)) = h
       and (p_admin or exists (select 1 from dealrooms.room_members m
                                 join dealrooms.profiles p on p.id = m.user_id
                                where m.room_id = r.id and lower(p.email) = lower(p_email)))
     limit 1;
  end if;

  if v_room is not null then
    v_out := v_out || jsonb_build_object(
      'deal_room', (select jsonb_build_object('id', r.id, 'name', r.name, 'status', r.status,
                                              'stage', r.pipeline_stage, 'niche', r.niche,
                                              'followers', r.follower_count, 'whop_product_id', r.whop_product_id)
                      from dealrooms.rooms r where r.id = v_room),
      'deal_room_messages', (select coalesce(jsonb_agg(jsonb_build_object('at', x.created_at, 'body', x.body) order by x.created_at), '[]'::jsonb)
                               from (select created_at, body from dealrooms.messages
                                      where messages.room_id = v_room and kind = 'text'
                                        and deleted_at is null and coalesce(moderation_status,'') <> 'blocked'
                                        and coalesce(body,'') <> ''
                                      order by created_at desc limit 40) x));
  end if;

  return v_out;
end
$$;

revoke all on function public.fp_forge_creators(text, text, boolean) from public, anon, authenticated;
revoke all on function public.fp_forge_creator_detail(text, text, boolean, text, text) from public, anon, authenticated;
grant execute on function public.fp_forge_creators(text, text, boolean) to service_role;
grant execute on function public.fp_forge_creator_detail(text, text, boolean, text, text) to service_role;

-- Atomic open counter for the public sample link.
create or replace function public.fp_sample_opened(p_token text)
returns void language sql security definer set search_path = public, pg_temp as $$
  update fp_samples
     set open_count = open_count + 1,
         opened_at = coalesce(opened_at, now()),
         last_opened_at = now()
   where preview_token = p_token
$$;
revoke all on function public.fp_sample_opened(text) from public, anon, authenticated;
grant execute on function public.fp_sample_opened(text) to service_role;
