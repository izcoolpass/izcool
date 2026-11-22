-- =============================================================================================
-- D116 / D117 / D118 · Hardening of the support tools after review. Nothing here is callable by a
-- session (none of these functions is in the lock_down_functions() allowlist).
--
--  * support_require_super_admin(): in-function guard. The functions run on the owner connection, and
--    withSystemTransaction sets request.jwt.claim.sub to the acting admin, so auth.uid() is the actor.
--    Without an active super admin actor they raise, whatever the application layer did.
--  * support_change_email: guard; also clears a PENDING self-service e-mail change (D115) so a stale
--    confirmation link cannot move the login address again after the assisted change. The four
--    auth.users columns are touched only if they exist in this Auth version (checked at run time).
--  * support_set_status: guard; the last-super-admin check runs under an advisory lock so two admins
--    suspending each other at once cannot both pass; the affected person gets an e-mail notice
--    (outbox topic email.notice) in the same transaction.
--  * daily_maintenance: unchanged except that failed/dead email.notice rows older than 30 days go too.
-- =============================================================================================

create or replace function app_private.support_require_super_admin()
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
begin
  if v_actor is null or not exists (
    select 1 from app.role_assignments ra join app.accounts a on a.id = ra.account_id
     where ra.account_id = v_actor and ra.role = 'super_admin' and ra.status = 'active' and a.status = 'active') then
    raise exception 'support: the caller is not an active super admin';
  end if;
end;
$$;

create or replace function app_private.support_change_email(p_account uuid, p_email text, p_reason text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_old text;
  v_pending_set text;
begin
  perform app_private.support_require_super_admin();
  select a.email::text into v_old from app.accounts a where a.id = p_account for update;
  if not found then
    return 'not_found';
  end if;
  -- Internal guard: super admin accounts are changed by the script, never by this screen.
  if exists (select 1 from app.role_assignments ra where ra.account_id = p_account and ra.role = 'super_admin' and ra.status = 'active') then
    raise exception 'support_change_email: super admin accounts are not changed here';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 10 or length(p_reason) > 500 then
    raise exception 'support_change_email: reason must have 10 to 500 characters';
  end if;
  if app_private.canonical_email(p_email) = app_private.canonical_email(v_old) then
    return 'same';
  end if;
  if exists (select 1 from app.accounts o where o.id <> p_account and o.email_canonical = app_private.canonical_email(p_email)) then
    return 'taken';
  end if;

  -- email_changed_at stays untouched: an assisted change does not use the person's 30-day allowance.
  update app.accounts set email = p_email where id = p_account;
  -- Same rule as app_private.apply_email_change: the card keeps the contact e-mail the person had;
  -- it moves only where it was the login address and is free in the school.
  update app.members m set email = p_email
   where m.account_id = p_account
     and m.email = v_old::extensions.citext
     and not exists (
       select 1 from app.members o
        where o.school_id = m.school_id and o.id <> m.id and o.email = p_email::extensions.citext);

  -- A pending self-service change (D115) is dropped: its link must not move the address again.
  select string_agg(format('%I = %s', c.column_name, case when c.column_name = 'email_change_confirm_status' then '0' else '''''' end), ', ')
    into v_pending_set
    from information_schema.columns c
   where c.table_schema = 'auth' and c.table_name = 'users'
     and c.column_name in ('email_change', 'email_change_token_new', 'email_change_token_current', 'email_change_confirm_status');
  if v_pending_set is not null then
    execute format('update auth.users set %s where id = $1', v_pending_set) using p_account;
  end if;

  perform app.write_audit(
    'support.email_change', 'account', p_account, null::uuid, null::uuid,
    jsonb_build_object('email', left(split_part(v_old, '@', 1), 2) || '***@' || split_part(v_old, '@', 2)),
    jsonb_build_object('email', left(split_part(p_email, '@', 1), 2) || '***@' || split_part(p_email, '@', 2)),
    p_reason);

  -- Every session ends (refresh tokens cascade); access tokens expire with the JWT.
  delete from auth.sessions where user_id = p_account;

  -- Notice to the OLD address (the delivery is the outbox worker's). Masked new address only.
  insert into app.outbox (topic, payload) values ('email.notice', jsonb_build_object(
    'kind', 'support_email_changed',
    'to', v_old,
    'data', jsonb_build_object('newEmailMasked', left(split_part(p_email, '@', 1), 2) || '***@' || split_part(p_email, '@', 2))));
  return 'ok';
end;
$$;

create or replace function app_private.support_set_status(p_account uuid, p_status text, p_reason text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_current text;
  v_email text;
  v_actor uuid := (select auth.uid());
begin
  perform app_private.support_require_super_admin();
  if p_status not in ('active', 'suspended') then
    raise exception 'support_set_status: status must be active or suspended';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 10 or length(p_reason) > 500 then
    raise exception 'support_set_status: reason must have 10 to 500 characters';
  end if;
  select a.status::text, a.email::text into v_current, v_email from app.accounts a where a.id = p_account for update;
  if not found then
    return 'not_found';
  end if;
  if v_current = 'invited' then
    return 'invited';
  end if;
  if v_current = p_status then
    return 'same';
  end if;
  if p_status = 'suspended' then
    if v_actor is not null and v_actor = p_account then
      return 'self';
    end if;
    if exists (select 1 from app.role_assignments ra where ra.account_id = p_account and ra.role = 'super_admin' and ra.status = 'active') then
      -- One suspension of a super admin at a time: the count below must see the other one's commit.
      perform pg_advisory_xact_lock(hashtext('app.super_admin_set'));
      if not exists (
         select 1 from app.role_assignments ra join app.accounts o on o.id = ra.account_id
          where ra.role = 'super_admin' and ra.status = 'active' and o.status = 'active' and o.id <> p_account) then
        return 'last_super_admin';
      end if;
    end if;
  end if;

  update app.accounts set status = p_status::app.account_status where id = p_account;
  if p_status = 'suspended' then
    delete from auth.sessions where user_id = p_account;
  end if;
  perform app.write_audit(
    case when p_status = 'suspended' then 'support.suspend' else 'support.reactivate' end,
    'account', p_account, null::uuid, null::uuid,
    jsonb_build_object('status', v_current), jsonb_build_object('status', p_status), p_reason);

  -- The affected person is told (D117), at the account's current address, in this same transaction.
  insert into app.outbox (topic, payload) values ('email.notice', jsonb_build_object(
    'kind', case when p_status = 'suspended' then 'support_account_suspended' else 'support_account_reactivated' end,
    'to', v_email,
    'data', '{}'::jsonb));
  return 'ok';
end;
$$;

create or replace function app_private.daily_maintenance()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_year int := extract(year from now())::int;
  v_attempts int;
  v_events int;
  v_hits int;
  v_outbox int;
  v_notices int;
  v_claims int;
  v_redemptions int[];
  v_audit int[];
begin
  perform app_private.ensure_yearly_partitions('redemptions', v_year, v_year + 1);
  perform app_private.ensure_yearly_partitions('audit_logs', v_year, v_year + 1);
  v_redemptions := app_private.purge_expired_partitions('redemptions');
  v_audit := app_private.purge_expired_partitions('audit_logs');
  delete from app.redemption_attempts where created_at < now() - interval '90 days';
  get diagnostics v_attempts = row_count;
  delete from app.security_events where last_seen_at < now() - interval '90 days';
  get diagnostics v_events = row_count;
  delete from app.rate_limit_hits where window_start < now() - interval '1 day';
  get diagnostics v_hits = row_count;
  delete from app.outbox where status = 'sent' and processed_at < now() - interval '30 days';
  get diagnostics v_outbox = row_count;
  -- Notices that never went out (no key, refused address) are not worth keeping past 30 days.
  delete from app.outbox where topic = 'email.notice' and status in ('failed', 'dead') and processed_at < now() - interval '30 days';
  get diagnostics v_notices = row_count;
  v_outbox := v_outbox + v_notices;
  delete from app_private.activation_claims where expires_at < now();
  get diagnostics v_claims = row_count;
  return jsonb_build_object('attempts', v_attempts, 'security_events', v_events, 'rate_limit_hits', v_hits,
                            'outbox', v_outbox, 'activation_claims', v_claims,
                            'redemption_years_dropped', to_jsonb(v_redemptions), 'audit_years_dropped', to_jsonb(v_audit));
end;
$$;

select app_private.lock_down_functions();
