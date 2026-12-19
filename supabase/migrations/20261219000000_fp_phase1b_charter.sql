-- Forge Products, Phase 1b: the product charter (with method map) that the
-- creator approves on a public, signed 14-day link. Only creates fp_* objects.
-- Each edit after a charter was sent or approved makes a new version, so an
-- approval always belongs to the exact text the creator saw.

create table if not exists public.fp_charters (
  id              uuid primary key default gen_random_uuid(),
  product_id      uuid not null references public.fp_products(id) on delete cascade,
  version         int  not null default 1,
  content         jsonb not null,
  creator_status  text not null default 'draft'
                  check (creator_status in ('draft','pending','approved','changes')),
  creator_notes   text,
  creator_name    text,                    -- name the creator typed when approving
  approved_at     timestamptz,
  link_token      text unique,             -- id inside the signed link; null = no live link
  link_expires_at timestamptz,
  sent_at         timestamptz,
  responded_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (product_id, version)
);
create index if not exists fp_charters_product_idx on public.fp_charters (product_id, version desc);

alter table public.fp_charters enable row level security;
revoke all on public.fp_charters from anon, authenticated;
