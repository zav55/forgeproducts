-- Forge Products: treat empty lists ("[]", "{}", "null") as missing data, and
-- report whether a deep scan exists. ForgeOS stores raw_captions / top_comments
-- as "[]" when nothing was saved; the real posts + comments live in the deep scan.

create or replace function public.fp_has_text(p text)
returns boolean language sql immutable as $$
  select coalesce(length(btrim(p)), 0) > 2 and btrim(p) not in ('[]', '{}', 'null', '""')
$$;

create or replace function public.fp_forge_creators(p_workspace text, p_email text, p_admin boolean default false)
returns jsonb
language sql stable security definer set search_path = public, pg_temp
as $$
  with deep as (
    select distinct public.fp_norm_handle(d.handle) as handle
      from so_creator_deep d where d.owner_email = p_workspace
  ), pipeline as (
    select 'pipeline'::text as source, c.id::text as ref, c.name,
           public.fp_norm_handle(c.handle) as handle, c.platform, c.niche,
           c.followers, c.engagement, c.grade, c.fit_score, c.bio,
           c.deal_stage as stage, coalesce(c.refreshed_at, c.created_at) as updated_at,
           public.fp_has_text(c.raw_captions) as has_captions,
           public.fp_has_text(c.top_comments) as has_comments,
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
           public.fp_has_text(q.raw_captions), public.fp_has_text(q.top_comments), false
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
  select coalesce(jsonb_agg(to_jsonb(a) || jsonb_build_object('has_deep', a.handle in (select handle from deep))
                            order by a.updated_at desc nulls last), '[]'::jsonb)
    from allrows a
   where a.handle is not null
$$;

revoke all on function public.fp_forge_creators(text, text, boolean) from public, anon, authenticated;
grant execute on function public.fp_forge_creators(text, text, boolean) to service_role;
