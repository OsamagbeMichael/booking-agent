-- btree_gist lets one rule compare ordinary columns (same desk, same chair) and time ranges together.
create extension if not exists btree_gist;

-- One day is one visitor's copy of the salon. The clock is demo time, in minutes since midnight.
create table days (
  id uuid primary key default gen_random_uuid(),
  clock int not null check (clock between 0 and 1440),
  created_at timestamptz not null default now()
);

-- A cancellation, and the agent's work to fill it.
create table gaps (
  id int generated always as identity primary key,
  day_id uuid not null references days on delete cascade,
  chair text not null,
  starts int not null,
  ends int not null,
  name text not null,
  service text not null,
  state text not null check (state in ('working', 'waiting', 'closed')),
  message text
);
-- one open gap at a time
create unique index one_open_gap on gaps (day_id) where state <> 'closed';

create table visits (
  id int generated always as identity primary key,
  day_id uuid not null references days on delete cascade,
  chair text not null,
  starts int not null,
  ends int not null,
  name text not null,
  service text not null,
  state text not null check (state in ('booked', 'held', 'ended')),
  client_id text,                        -- empty for people who were already in the book
  gap_id int references gaps on delete cascade,
  round int not null default 1 check (round in (1, 2)),
  stage text not null check (stage in ('held', 'draft', 'sent', 'answered', 'done')),
  drafts int not null default 0 check (drafts between 0 and 3),
  body text check (length(body) <= 500),
  why text,
  expires int,
  reply text check (length(reply) <= 300),
  ended text check (ended in ('cancelled', 'declined', 'expired', 'stopped', 'skipped')),
  check (ends > starts),
  -- every hold has an end, so a chair can't stay blocked for ever
  check (state <> 'held' or expires is not null),
  -- one offer per person per gap, and a second only as round 2
  unique (gap_id, client_id, round),
  -- NO DOUBLE BOOKING: on one day and one chair, two live visits may not overlap. '[)' means 10:30-11:30 and 11:30-12:30 are fine.
  constraint no_double_booking exclude using gist (day_id with =, chair with =, int4range(starts, ends, '[)') with &&) where (state in ('booked', 'held'))
);

-- People who asked for no more messages.
create table stops (
  day_id uuid not null references days on delete cascade,
  client_id text not null,
  primary key (day_id, client_id)
);

-- A stop is obeyed here too: the database refuses to keep a time for them, whoever asks.
create function refuse_stopped() returns trigger language plpgsql as $$
begin
  if new.state = 'held' and exists (select 1 from stops where day_id = new.day_id and client_id = new.client_id) then
    raise exception 'this client asked for no more messages' using errcode = 'check_violation', constraint = 'stop_is_obeyed';
  end if;
  return new;
end $$;
create trigger stop_is_obeyed before insert or update on visits for each row execute function refuse_stopped();

-- The trace: every event and every tool call, in order.
create table log (
  gap_id int not null references gaps on delete cascade,
  n int not null,
  by text not null check (by in ('event', 'ai', 'rules')),
  clock int not null,
  tool text,
  args json not null default '{}', -- json, not jsonb: jsonb rearranges the fields, and then the log no longer matches the recorded question
  why text,
  result text not null,
  ok boolean not null,
  recorded boolean not null,
  primary key (gap_id, n)                -- step 7 can only happen once, even with two tabs open
);

-- Saved AI answers, and how many times we asked the AI each day.
create table ai_answers (key text primary key, answer json not null, created_at timestamptz not null default now());
create table ai_days (day date primary key, calls int not null);

create index on visits (day_id);
create index on gaps (day_id);
