-- =============================================================================================
-- D115 · A signed-in person changes their own login e-mail. Supabase Auth sends a confirmation link
-- to the NEW address; only when it is opened does Auth switch auth.users.email and the app call
-- app_private.apply_email_change (privileged connection) to mirror it onto the app rows.
--
-- Rules enforced here (the use case checks them first, for friendly messages):
--   * at most one change every 30 days per account (email_changed_at);
--   * unique by canonical e-mail (D114);
--   * the audit row is written inside the same transaction, with masked addresses.
--
-- Returns 'ok' | 'too_soon' | 'same' | 'taken'. Internal function: called only from the privileged
-- (owner) connection, so it is NOT in the lock_down_functions() allowlist; the call below revokes
-- the default PUBLIC execute.
-- =============================================================================================

alter table app.accounts add column if not exists email_changed_at timestamptz;

create or replace function app_private.apply_email_change(p_account uuid, p_email text)
returns text
language plpgsql
set search_path = ''
as $$
declare
  v_old text;
  v_changed timestamptz;
begin
  select a.email::text, a.email_changed_at into v_old, v_changed
    from app.accounts a where a.id = p_account for update;
  if not found then
    raise exception 'apply_email_change: account % not found', p_account;
  end if;

  if v_changed is not null and v_changed > now() - interval '30 days' then
    return 'too_soon';
  end if;
  if app_private.canonical_email(p_email) = app_private.canonical_email(v_old) then
    return 'same';
  end if;
  if exists (select 1 from app.accounts o where o.id <> p_account and o.email_canonical = app_private.canonical_email(p_email)) then
    return 'taken';
  end if;

  update app.accounts set email = p_email, email_changed_at = now() where id = p_account;
  -- The member card keeps the contact e-mail the person had: move it only where it was the login
  -- address, and never onto an address another card of the same school already uses.
  update app.members m set email = p_email
   where m.account_id = p_account
     and m.email = v_old::extensions.citext
     and not exists (
       select 1 from app.members o
        where o.school_id = m.school_id and o.id <> m.id and o.email = p_email::extensions.citext);

  perform app.write_audit(
    'account.email_change', 'account', p_account, null::uuid, null::uuid,
    jsonb_build_object('email', left(split_part(v_old, '@', 1), 2) || '***@' || split_part(v_old, '@', 2)),
    jsonb_build_object('email', left(split_part(p_email, '@', 1), 2) || '***@' || split_part(p_email, '@', 2)),
    null);
  return 'ok';
end;
$$;

select app_private.lock_down_functions();
