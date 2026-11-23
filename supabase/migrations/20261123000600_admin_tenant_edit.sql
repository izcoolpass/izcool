-- =============================================================================================
-- D133 · The super admin edits schools and partners (support edit with a reason and a history).
--
-- Schools: the super admin session may also update `slug` and `member_code_prefix`, but only while
-- the school has no members (codes already printed carry the prefix). A trigger enforces it.
-- Partners: a super-admin UPDATE policy (the owner policy stays), and the CNPJ-once guard lets the
-- super admin correct a CNPJ. The history cards read app.audit_logs directly as the super admin's
-- own session (audit_logs_read), so no new session-callable function is added.
-- =============================================================================================

-- Schools --------------------------------------------------------------------------------------
grant update (slug, member_code_prefix) on app.schools to authenticated;

create or replace function app_private.schools_identity_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.slug is distinct from old.slug or new.member_code_prefix is distinct from old.member_code_prefix)
     and exists (select 1 from app.members m where m.school_id = old.id) then
    raise exception 'slug and member code prefix are fixed once the school has members'
      using errcode = 'P0001', hint = 'school_identity_locked';
  end if;
  return new;
end;
$$;
drop trigger if exists schools_identity_guard on app.schools;
create trigger schools_identity_guard before update of slug, member_code_prefix on app.schools
  for each row execute function app_private.schools_identity_guard();

-- Partners -------------------------------------------------------------------------------------
drop policy if exists partners_update_admin on app.partners;
create policy partners_update_admin on app.partners for update to authenticated
  using ((select app.is_super_admin())) with check ((select app.is_super_admin()));

-- CNPJ is set once by the store; the super admin may correct it (audited by the support edit).
create or replace function app_private.partners_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.cnpj is not null and new.cnpj is distinct from old.cnpj and not app.is_super_admin() then
    raise exception 'cnpj is immutable once set' using errcode = 'P0001', hint = 'cnpj_immutable';
  end if;
  if new.status is distinct from old.status and current_setting('app.partner_status_change', true) is distinct from 'allowed' then
    raise exception 'partner status changes only through set_partner_status' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- New functions start executable by PUBLIC: close them again (allowlist unchanged).
select app_private.lock_down_functions();
