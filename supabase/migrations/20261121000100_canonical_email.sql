-- =============================================================================================
-- D114 · One inbox, one account. Gmail ignores dots and "+tag" in the local part, so
-- pedagogico.x@gmail.com and pedagogicox@gmail.com are the same mailbox. For gmail.com and
-- googlemail.com ONLY, two addresses are the same account when they match after lowercasing,
-- dropping every "." and everything from the first "+" in the local part, googlemail.com -> gmail.com.
-- Every other domain: lowercase + trim (exact). Mirror: src/shared/domain/email.ts (canonicalEmail).
--
-- Privileges: the function is internal. Postgres checks EXECUTE on the function behind a stored
-- generated column at write time, for the writing role. That works here because sessions never write
-- `email` (they may only update phone, notification_prefs, last_seen_at, full_name, and Postgres skips
-- regenerating the column when its base columns are unchanged), and the privileged connection (the
-- owner) does every e-mail write. The function is therefore NOT in the lock_down_functions()
-- allowlist; the call below revokes the default PUBLIC execute.
-- The TS side (canonicalEmail) trims Unicode whitespace before the address reaches this function.
-- =============================================================================================

create or replace function app_private.canonical_email(p text)
returns text
language sql
immutable
strict
parallel safe
set search_path = ''
as $$
  select case
           when position('@' in t.v) = 0 then t.v
           when d.v in ('gmail.com', 'googlemail.com')
                and replace(split_part(left(t.v, length(t.v) - length(d.v) - 1), '+', 1), '.', '') <> ''
             then replace(split_part(left(t.v, length(t.v) - length(d.v) - 1), '+', 1), '.', '') || '@gmail.com'
           else t.v
         end
    from (select lower(btrim(p)) as v) t,
         lateral (select substring(t.v from '[^@]*$') as v) d
$$;

do $$
declare
  v_dups integer;
begin
  select count(*) into v_dups from (
    select app_private.canonical_email(email::text)
      from app.accounts
     group by 1
    having count(*) > 1
  ) d;
  if v_dups > 0 then
    raise exception 'canonical_email: % group(s) of accounts share the same canonical e-mail (Gmail dots / +tag). Merge or change them before applying D114.', v_dups;
  end if;
end;
$$;

alter table app.accounts
  add column if not exists email_canonical text
  generated always as (app_private.canonical_email(email::text)) stored;

create unique index if not exists accounts_email_canonical_key on app.accounts (email_canonical);

select app_private.lock_down_functions();
