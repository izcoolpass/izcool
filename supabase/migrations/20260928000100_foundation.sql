-- =============================================================================================
-- UniPass v3 · 0001 · Foundation: schemas, extensions, enums, utilities
-- Schema `app` holds every business table and is NOT exposed through the Data API (D63): only the
-- server reaches it (Drizzle), as role `authenticated` with the caller's JWT claims (RLS on) or as
-- the privileged owner for system work. Schema `app_private` holds internals nobody but the owner calls.
-- =============================================================================================

create schema if not exists app;
create schema if not exists app_private;

revoke all on schema app from public, anon;
revoke all on schema app_private from public, anon, authenticated;
grant usage on schema app to authenticated, service_role;
grant usage on schema app_private to service_role;

create extension if not exists citext with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- Functions created in `app` must not be executable by PUBLIC unless granted explicitly.
alter default privileges in schema app revoke execute on functions from public;
alter default privileges in schema app_private revoke execute on functions from public;

-- ---------------------------------------------------------------------------------------------
-- Enums: one per lifecycle (DATA-ARCHITECTURE §3.2 #6 — no reuse across unrelated states)
-- ---------------------------------------------------------------------------------------------
do $$
declare
  spec record;
begin
  for spec in
    select * from (values
      ('network_status',      array['active','suspended','cancelled']),
      ('school_status',       array['trial','active','suspended','cancelled']),
      ('account_status',      array['invited','active','suspended']),
      ('app_role',            array['super_admin','network_admin','school_admin','school_staff','partner_owner']),
      ('assignment_status',   array['active','revoked']),
      ('member_kind',         array['student','employee','dependent']),
      ('member_status',       array['active','suspended','cancelled','graduated','dismissed']),
      ('photo_status',        array['pending','approved','rejected']),
      ('review_status',       array['pending','approved','rejected']),
      ('record_source',       array['manual','import','api']),
      ('change_field',        array['full_name','cpf']),
      ('import_kind',         array['student','employee']),
      ('import_mode',         array['upsert','full_sync']),
      ('import_status',       array['dry_run','applied','failed']),
      ('erasure_reason',      array['retention','data_subject_request']),
      ('slot_type',           array['free','paid']),
      ('dependent_status',    array['pending','approved','rejected','removed']),
      ('partner_status',      array['pending','active','paused','blocked']),
      ('staff_status',        array['active','suspended']),
      ('partnership_status',  array['pending','active','paused','ended']),
      ('benefit_status',      array['draft','active','paused','archived']),
      ('offer_type',          array['permanente','relampago','evento','estoque_limitado','aniversario','primeira_visita','reconquista','horario_morto','progressiva']),
      ('discount_type',       array['percent','fixed','gift','combo']),
      ('benefit_audience',    array['todos','alunos','funcionarios']),
      ('limit_rule',          array['unlimited','per_day','per_week','per_month','per_semester','per_year','once_ever','cooldown','total_pool']),
      ('limit_scope',         array['member','family']),
      ('value_capture_mode',  array['estimated','real']),
      ('promo_approval_mode', array['auto','manual']),
      ('billing_cycle',       array['monthly','semester','yearly']),
      ('redemption_method',   array['cpf','member_code']),
      ('redemption_status',   array['approved','denied','cancelled','offline_invalidated']),
      ('deny_reason',         array['nao_encontrado','foto_pendente','dependente_nao_aprovado','aluno_suspenso','vinculo_encerrado','matricula_cancelada','carteirinha_vencida','escola_inativa','parceria_encerrada','promocao_encerrada','fora_do_horario','esgotado','limite_atingido','rate_limit']),
      ('value_mode',          array['estimated','real']),
      ('consent_doc',         array['termos_uso','privacidade','termo_aluno','termo_responsavel','ciencia_dependente_pago','contrato_escola','termo_parceiro']),
      ('notification_kind',   array['photo_approved','photo_rejected','dependent_approved','dependent_rejected','change_request_decided','courtesy_granted','access_link_sent','school_notice','promotion']),
      ('outbox_status',       array['pending','sent','failed','dead']),
      ('security_severity',   array['info','warning','critical']),
      ('subscription_kind',   array['school_plan','dependent_pack']),
      ('subscription_status', array['trialing','active','past_due','canceled']),
      ('payment_status',      array['pending','confirmed','overdue','refunded','canceled']),
      ('relationship',        array['conjuge','companheiro','filho','enteado','pai','mae','irmao','avo','neto','bisavo','tio','sobrinho','primo','padrasto','meio_irmao','sogro','genro_nora','cunhado','padrinho','afilhado','filho_adotivo','tutelado','curatelado','amigo','colega_republica','outro'])
    ) as t(name, labels)
  loop
    if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace where n.nspname = 'app' and t.typname = spec.name) then
      execute format('create type app.%I as enum (%s)', spec.name, (select string_agg(quote_literal(l), ', ') from unnest(spec.labels) l));
    end if;
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Utilities
-- ---------------------------------------------------------------------------------------------

create or replace function app_private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- CPF check digits. Mirrors src/shared/domain/cpf.ts (both are tested). Used by CHECKs on
-- plaintext inputs only — CPFs are stored as HMAC digest + ciphertext, never in clear (D72).
create or replace function app.is_valid_cpf(p_value text)
returns boolean
language plpgsql
immutable
parallel safe
set search_path = ''
as $$
declare
  d text := regexp_replace(coalesce(p_value, ''), '\D', '', 'g');
  s int;
  r int;
begin
  if length(d) <> 11 or d ~ '^(\d)\1{10}$' then
    return false;
  end if;
  s := 0;
  for i in 1..9 loop s := s + substr(d, i, 1)::int * (11 - i); end loop;
  r := (s * 10) % 11;
  if r = 10 then r := 0; end if;
  if r <> substr(d, 10, 1)::int then return false; end if;
  s := 0;
  for i in 1..10 loop s := s + substr(d, i, 1)::int * (12 - i); end loop;
  r := (s * 10) % 11;
  if r = 10 then r := 0; end if;
  return r = substr(d, 11, 1)::int;
end;
$$;
grant execute on function app.is_valid_cpf(text) to authenticated, service_role;

-- Random code from the unambiguous 31-char alphabet (same as src/shared/domain/member-code.ts),
-- using a CSPRNG (the v2 generator used random()).
create or replace function app_private.random_code(p_length int)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  bytes bytea := extensions.gen_random_bytes(p_length);
  out text := '';
begin
  for i in 0..p_length - 1 loop
    out := out || substr(alphabet, 1 + (get_byte(bytes, i) % 31), 1);
  end loop;
  return out;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Rate limiting (DB layer behind the future edge limiter). Sliding-window estimate ported from v2.
-- Keys arrive already HMAC'd by the app — the table never sees an email, IP or CPF.
-- ---------------------------------------------------------------------------------------------
create table if not exists app.rate_limit_hits (
  bucket       text        not null check (bucket ~ '^[a-z0-9_.]{1,60}$'),
  key_digest   text        not null check (length(key_digest) between 16 and 128),
  window_start timestamptz not null,
  hits         integer     not null default 1 check (hits > 0),
  primary key (bucket, key_digest, window_start)
);
create index if not exists rate_limit_hits_window_idx on app.rate_limit_hits (window_start);
alter table app.rate_limit_hits enable row level security;

create or replace function app.rate_limit_hit(p_bucket text, p_key_digest text, p_limit int, p_window_seconds int)
returns table (allowed boolean, remaining int, retry_after_seconds int)
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_window   int := least(greatest(coalesce(p_window_seconds, 60), 1), 86400);
  v_limit    int := greatest(coalesce(p_limit, 1), 1);
  v_epoch    double precision := extract(epoch from clock_timestamp());
  v_start    timestamptz := to_timestamp(floor(v_epoch / v_window) * v_window);
  v_current  int;
  v_previous int;
  v_elapsed  double precision;
  v_estimate double precision;
begin
  insert into app.rate_limit_hits as r (bucket, key_digest, window_start, hits)
  values (p_bucket, p_key_digest, v_start, 1)
  on conflict (bucket, key_digest, window_start) do update set hits = r.hits + 1
  returning r.hits into v_current;

  select coalesce(sum(h.hits), 0) into v_previous
    from app.rate_limit_hits h
   where h.bucket = p_bucket and h.key_digest = p_key_digest
     and h.window_start = v_start - make_interval(secs => v_window);

  v_elapsed  := least(greatest((v_epoch - extract(epoch from v_start)) / v_window, 0), 1);
  v_estimate := v_previous * (1 - v_elapsed) + v_current;

  if v_estimate <= v_limit then
    return query select true, greatest(floor(v_limit - v_estimate)::int, 0), 0;
  else
    return query select false, 0, greatest(ceil((1 - v_elapsed) * v_window)::int, 1);
  end if;
end;
$$;
revoke execute on function app.rate_limit_hit(text, text, int, int) from public, anon, authenticated;
