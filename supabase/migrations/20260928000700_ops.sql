-- =============================================================================================
-- UniPass v3 · 0007 · Notifications, outbox, audit (hash-chained), security events, billing seam
-- =============================================================================================

create table if not exists app.notifications (
  id         uuid primary key default gen_random_uuid(),
  account_id uuid not null references app.accounts (id) on delete cascade,
  school_id  uuid references app.schools (id) on delete set null,
  kind       app.notification_kind not null,
  title      text not null check (length(title) between 2 and 120),
  body       text not null check (length(body) between 2 and 500),
  deep_link  text check (deep_link ~ '^/[A-Za-z0-9/_\-?=&.]{0,200}$'),  -- internal paths only
  is_push    boolean not null default false,
  sent_at    timestamptz,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_account_idx on app.notifications (account_id, created_at desc);
create index if not exists notifications_unread_idx on app.notifications (account_id) where read_at is null;
create index if not exists notifications_school_idx on app.notifications (school_id) where school_id is not null;

-- Members only mark their own notifications as read (v2 let them rewrite any column — V10).
create or replace function app.mark_notifications_read(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  if not app.current_account_is_active() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  update app.notifications set read_at = now()
   where account_id = (select auth.uid()) and read_at is null and (p_ids is null or id = any (p_ids));
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
grant execute on function app.mark_notifications_read(uuid[]) to authenticated;

-- Side effects that must not run inside the DB transaction (Auth invites, e-mails) are enqueued
-- here in the SAME transaction as the business change, then delivered with retries (R1).
create table if not exists app.outbox (
  id              bigint generated always as identity primary key,
  topic           text not null check (topic in ('auth.invite', 'auth.recovery', 'auth.verify_email', 'email.notice')),
  payload         jsonb not null check (jsonb_typeof(payload) = 'object'),
  dedupe_key      text unique check (length(dedupe_key) <= 200),
  status          app.outbox_status not null default 'pending',
  attempts        smallint not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  last_error      text check (length(last_error) <= 500),
  created_at      timestamptz not null default now(),
  processed_at    timestamptz
);
create index if not exists outbox_due_idx on app.outbox (next_attempt_at) where status = 'pending';

-- ---------------------------------------------------------------------------------------------
-- Audit log: written only through app.write_audit inside the use-case transaction (V14), chained
-- by SHA-256 so silent edits or deletions are detectable. Partitioned monthly.
-- ---------------------------------------------------------------------------------------------
create sequence if not exists app.audit_logs_seq;

create table if not exists app.audit_logs (
  id               uuid not null default gen_random_uuid(),
  created_at       timestamptz not null default clock_timestamp(),
  seq              bigint not null,
  actor_account_id uuid references app.accounts (id) on delete set null,
  school_id        uuid references app.schools (id) on delete set null,
  partner_id       uuid references app.partners (id) on delete set null,
  action           text not null check (action ~ '^[a-z_]+(\.[a-z_]+){1,3}$'),
  entity           text not null check (entity ~ '^[a-z_]{2,40}$'),
  entity_id        uuid,
  before           jsonb,
  after            jsonb,
  justification    text check (length(justification) <= 500),
  ip               inet,
  prev_hash        text not null check (prev_hash ~ '^[0-9a-f]{64}$'),
  row_hash         text not null check (row_hash ~ '^[0-9a-f]{64}$'),
  primary key (id, created_at)
) partition by range (created_at);
create index if not exists audit_logs_seq_idx on app.audit_logs (seq desc);
create index if not exists audit_logs_school_idx on app.audit_logs (school_id, created_at desc) where school_id is not null;
create index if not exists audit_logs_partner_action_idx on app.audit_logs (partner_id, action, created_at desc) where partner_id is not null;
create index if not exists audit_logs_actor_idx on app.audit_logs (actor_account_id, created_at desc) where actor_account_id is not null;
create index if not exists audit_logs_entity_idx on app.audit_logs (entity, entity_id);

select app_private.ensure_monthly_partitions('audit_logs', 12);

-- The server sets `app.request_ip` per transaction (trusted header only, V19).
create or replace function app.write_audit(
  p_action text, p_entity text, p_entity_id uuid, p_school_id uuid, p_partner_id uuid,
  p_before jsonb, p_after jsonb, p_justification text
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_prev text;
  v_seq bigint;
  v_now timestamptz := clock_timestamp();
  v_actor uuid := (select auth.uid());
  v_ip inet := nullif(current_setting('app.request_ip', true), '')::inet;
  v_hash text;
begin
  -- Serialize the chain: the lock is held until commit, so `seq` order = commit order.
  perform pg_advisory_xact_lock(hashtext('app.audit_logs.chain'));
  select row_hash into v_prev from app.audit_logs order by seq desc limit 1;
  v_prev := coalesce(v_prev, repeat('0', 64));
  v_seq := nextval('app.audit_logs_seq');
  v_hash := encode(extensions.digest(concat_ws('|',
    v_prev, v_seq, extract(epoch from v_now), v_actor, p_school_id, p_partner_id, p_action, p_entity, p_entity_id,
    p_before::text, p_after::text, p_justification), 'sha256'), 'hex');
  insert into app.audit_logs (created_at, seq, actor_account_id, school_id, partner_id, action, entity, entity_id, before, after, justification, ip, prev_hash, row_hash)
  values (v_now, v_seq, v_actor, p_school_id, p_partner_id, p_action, p_entity, p_entity_id, p_before, p_after, p_justification, v_ip, v_prev, v_hash);
end;
$$;
grant execute on function app.write_audit(text, text, uuid, uuid, uuid, jsonb, jsonb, text) to authenticated;

-- Recomputes the chain; returns the first broken seq, or null when intact.
create or replace function app_private.verify_audit_chain()
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r record;
  v_prev text := repeat('0', 64);
begin
  for r in select * from app.audit_logs order by seq loop
    if r.prev_hash <> v_prev or r.row_hash <> encode(extensions.digest(concat_ws('|',
         r.prev_hash, r.seq, extract(epoch from r.created_at), r.actor_account_id, r.school_id, r.partner_id, r.action, r.entity, r.entity_id,
         r.before::text, r.after::text, r.justification), 'sha256'), 'hex') then
      return r.seq;
    end if;
    v_prev := r.row_hash;
  end loop;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Security events (403/404/429, auth failures, errors, scan alerts). Metadata is scrubbed by the
-- app before insert (V13). Repeats within an hour are folded by fingerprint.
-- ---------------------------------------------------------------------------------------------
create table if not exists app.security_events (
  id               uuid primary key default gen_random_uuid(),
  kind             text not null check (kind ~ '^[a-z0-9_]+(\.[a-z0-9_]+){1,3}$'),
  severity         app.security_severity not null default 'info',
  status_code      smallint check (status_code between 100 and 599),
  fingerprint      text not null check (fingerprint ~ '^[0-9a-f]{32,64}$'),
  actor_account_id uuid references app.accounts (id) on delete set null,
  school_id        uuid references app.schools (id) on delete set null,
  partner_id       uuid references app.partners (id) on delete set null,
  ip               inet,
  user_agent       text check (length(user_agent) <= 400),
  method           text check (method ~ '^[A-Z]{3,7}$'),
  path             text check (length(path) <= 300),
  message          text check (length(message) <= 500),
  digest           text check (length(digest) <= 64),
  metadata         jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object' and length(metadata::text) <= 4000),
  occurrences      integer not null default 1 check (occurrences > 0),
  first_seen_at    timestamptz not null default now(),
  last_seen_at     timestamptz not null default now(),
  resolved_at      timestamptz,
  resolved_by      uuid references app.accounts (id) on delete set null
);
create index if not exists security_events_last_seen_idx on app.security_events (last_seen_at desc);
create index if not exists security_events_kind_idx on app.security_events (kind, last_seen_at desc);
create index if not exists security_events_fingerprint_idx on app.security_events (fingerprint, last_seen_at desc);
create index if not exists security_events_open_idx on app.security_events (last_seen_at desc) where resolved_at is null;
create index if not exists security_events_actor_idx on app.security_events (actor_account_id) where actor_account_id is not null;
create index if not exists security_events_school_idx on app.security_events (school_id) where school_id is not null;
create index if not exists security_events_partner_idx on app.security_events (partner_id) where partner_id is not null;
create index if not exists security_events_resolved_by_idx on app.security_events (resolved_by) where resolved_by is not null;

create or replace function app_private.log_security_event(
  p_kind text, p_severity app.security_severity, p_status_code smallint, p_fingerprint text,
  p_actor uuid, p_school_id uuid, p_partner_id uuid, p_ip inet, p_user_agent text, p_method text,
  p_path text, p_message text, p_digest text, p_metadata jsonb
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update app.security_events
     set occurrences = occurrences + 1, last_seen_at = now()
   where id = (select id from app.security_events
                where fingerprint = p_fingerprint and last_seen_at > now() - interval '1 hour' and resolved_at is null
                order by last_seen_at desc limit 1)
  returning id into v_id;
  if v_id is null then
    insert into app.security_events (kind, severity, status_code, fingerprint, actor_account_id, school_id, partner_id, ip, user_agent, method, path, message, digest, metadata)
    values (p_kind, p_severity, p_status_code, p_fingerprint, p_actor, p_school_id, p_partner_id, p_ip,
            left(p_user_agent, 400), p_method, left(p_path, 300), left(p_message, 500), left(p_digest, 64), coalesce(p_metadata, '{}'::jsonb))
    returning id into v_id;
  end if;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Billing seam (backlog, D73): tables exist so slots can reference subscriptions; no writer yet.
-- ---------------------------------------------------------------------------------------------
create table if not exists app.subscriptions (
  id                      uuid primary key default gen_random_uuid(),
  kind                    app.subscription_kind not null,
  school_id               uuid not null references app.schools (id) on delete restrict,
  holder_member_id        uuid references app.members (id) on delete set null,
  payer_account_id        uuid references app.accounts (id) on delete set null,
  gateway                 text not null default 'asaas' check (gateway in ('asaas')),
  gateway_customer_id     text,
  gateway_subscription_id text unique,
  amount                  numeric(10,2) not null check (amount >= 0),
  cycle                   app.billing_cycle not null,
  status                  app.subscription_status not null default 'trialing',
  trial_ends_at           timestamptz,
  current_period_end      timestamptz,
  cancelled_at            timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint subscriptions_shape check (
    (kind = 'school_plan' and holder_member_id is null) or
    (kind = 'dependent_pack' and payer_account_id is not null)
  )
);
create index if not exists subscriptions_school_idx on app.subscriptions (school_id);
create index if not exists subscriptions_holder_idx on app.subscriptions (holder_member_id) where holder_member_id is not null;
create index if not exists subscriptions_payer_idx on app.subscriptions (payer_account_id) where payer_account_id is not null;

create table if not exists app.payments (
  id                 uuid primary key default gen_random_uuid(),
  subscription_id    uuid not null references app.subscriptions (id) on delete restrict,
  gateway_payment_id text not null unique,
  amount             numeric(10,2) not null check (amount >= 0),
  status             app.payment_status not null,
  due_date           date not null,
  paid_at            timestamptz,
  created_at         timestamptz not null default now()
);
create index if not exists payments_subscription_idx on app.payments (subscription_id);

create table if not exists app.webhook_events (
  id             uuid primary key default gen_random_uuid(),
  provider       text not null check (provider in ('asaas')),
  event_id       text not null,
  payload_digest text not null check (payload_digest ~ '^[0-9a-f]{64}$'),
  status         text not null default 'received' check (status in ('received', 'processed', 'failed', 'ignored')),
  received_at    timestamptz not null default now(),
  processed_at   timestamptz,
  constraint webhook_events_idempotency_key unique (provider, event_id)
);

alter table app.dependent_slots drop constraint if exists dependent_slots_subscription_fk;
alter table app.dependent_slots add constraint dependent_slots_subscription_fk foreign key (subscription_id) references app.subscriptions (id) on delete set null;

drop trigger if exists subscriptions_set_updated_at on app.subscriptions;
create trigger subscriptions_set_updated_at before update on app.subscriptions for each row execute function app_private.set_updated_at();
