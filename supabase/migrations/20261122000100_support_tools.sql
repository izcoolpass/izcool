-- =============================================================================================
-- D116 / D117 · Super admin support tools. Two internal functions, called only from the privileged
-- (owner) connection by the support module; the actor is the transaction's jwt sub (set by
-- withSystemTransaction), which is also what app.write_audit records. Neither function is in the
-- lock_down_functions() allowlist: no session may call them.
--
-- support_change_email  -> 'ok' | 'same' | 'taken' | 'not_found'  (D116)
-- support_set_status    -> 'ok' | 'same' | 'not_found' | 'self' | 'last_super_admin' | 'invited'
-- =============================================================================================

create or replace function app_private.support_change_email(p_account uuid, p_email text, p_reason text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_old text;
begin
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
  v_actor uuid := (select auth.uid());
begin
  if p_status not in ('active', 'suspended') then
    raise exception 'support_set_status: status must be active or suspended';
  end if;
  if p_reason is null or length(btrim(p_reason)) < 10 or length(p_reason) > 500 then
    raise exception 'support_set_status: reason must have 10 to 500 characters';
  end if;
  select a.status::text into v_current from app.accounts a where a.id = p_account for update;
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
    if exists (select 1 from app.role_assignments ra where ra.account_id = p_account and ra.role = 'super_admin' and ra.status = 'active')
       and not exists (
         select 1 from app.role_assignments ra join app.accounts o on o.id = ra.account_id
          where ra.role = 'super_admin' and ra.status = 'active' and o.status = 'active' and o.id <> p_account) then
      return 'last_super_admin';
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
  return 'ok';
end;
$$;

select app_private.lock_down_functions();
