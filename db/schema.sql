create sequence if not exists card_seq;

create table if not exists members (
  id serial primary key,
  card_number text unique not null default ('MM' || lpad(nextval('card_seq')::text, 6, '0')),
  name text not null,
  email text unique not null,
  phone text,
  -- Current reward cycle, in euro-cents of credit: 1 point = 2000 (20 €). Leftover euros carry over.
  value_cents integer not null default 0 check (value_cents >= 0),
  points integer generated always as (value_cents / 2000) stored,
  cycle integer not null default 1,
  terms_accepted_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists movements (
  id serial primary key,
  member_id integer not null references members(id),
  value_cents integer not null, -- credit added/removed (2000 = 1 point)
  reason text not null,
  source_key text unique, -- "ticket:<id>" makes POS imports idempotent
  created_at timestamptz not null default now()
);
create index if not exists movements_member_idx on movements(member_id, created_at desc);

-- One-time rewards unlocked at 3/5/8/10 points within a cycle.
create table if not exists rewards (
  id serial primary key,
  member_id integer not null references members(id),
  cycle integer not null,
  tier integer not null,
  unlocked_at timestamptz not null default now(),
  redeemed_at timestamptz,
  unique (member_id, cycle, tier)
);

create table if not exists sync_state (key text primary key, value text not null);
