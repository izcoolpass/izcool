-- =============================================================================================
-- izcool pass v3 · 0017 · Hardening of activation codes and correction requests (D87, D88)
-- 1. `app.issue_activation_codes`: a concurrent batch without "replace" picked the same cards from
--    its snapshot and its upsert overwrote the codes the other batch had just shown. The upsert now
--    only overwrites a code it may replace; a card that loses the race drops out of the result, so
--    its code is never shown.
-- 2. A decided change request is final: no update at all once it left `pending`.
-- 3. One pending request per card and field (replaces the cap of 5, which counted without a lock).
-- 4. Only an ACTIVE card may file a request (`my_member_ids()` checks the account, not the card).
-- =============================================================================================

-- 1 -------------------------------------------------------------------------------------------
create or replace function app.issue_activation_codes(
  p_school_id   uuid,
  p_kind        app.member_kind,
  p_class_group text,
  p_replace     boolean,
  p_digests     text[]
)
returns table (ord integer, member_id uuid, full_name text, member_code text, detail text)
language plpgsql
volatile
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_count integer;
begin
  if p_school_id is null or p_school_id not in (select app.managed_school_ids()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_kind not in ('student', 'employee') then
    raise exception 'codes are issued to students and employees only' using errcode = 'P0001', hint = 'invalid_kind';
  end if;
  if coalesce(cardinality(p_digests), 0) = 0 or cardinality(p_digests) > 500 then
    raise exception 'between 1 and 500 codes per batch' using errcode = 'P0001', hint = 'batch_size';
  end if;
  if exists (select 1 from unnest(p_digests) d where d is null or d !~ '^[0-9a-f]{64}$') then
    raise exception 'malformed code digest' using errcode = 'P0001', hint = 'bad_digest';
  end if;

  return query
  with eligible as (
    select m.id, m.full_name, m.member_code,
           nullif(case when m.kind = 'student' then concat_ws(' · ', sd.course, sd.class_group)
                       else concat_ws(' · ', ed.job_title, ed.department) end, '') as detail,
           row_number() over (order by m.full_name, m.id)::integer as ord
      from app.members m
      left join app.student_details sd on sd.member_id = m.id
      left join app.employee_details ed on ed.member_id = m.id
      left join app.activation_codes ac on ac.member_id = m.id
     where m.school_id = p_school_id and m.kind = p_kind and m.status = 'active' and m.account_id is null
       and (p_class_group is null or sd.class_group = p_class_group)
       -- Without `p_replace`, a code already handed out (unused, not expired) stays valid.
       and (p_replace or ac.member_id is null or ac.used_at is not null or ac.expires_at <= now())
     order by m.full_name, m.id
     limit cardinality(p_digests)
  ),
  written as (
    insert into app.activation_codes as ac (member_id, school_id, code_digest, created_by, expires_at, used_at, created_at)
    select e.id, p_school_id, p_digests[e.ord], (select auth.uid()), now() + interval '30 days', null, now()
      from eligible e
    on conflict on constraint activation_codes_pkey do update
       set code_digest = excluded.code_digest, created_by = excluded.created_by, expires_at = excluded.expires_at,
           used_at = null, created_at = excluded.created_at
     -- Re-checked against the row as committed: a code another batch just wrote stays untouched.
     where p_replace or ac.used_at is not null or ac.expires_at <= now()
    returning ac.member_id
  )
  select e.ord, e.id, e.full_name, e.member_code, e.detail
    from eligible e join written w on w.member_id = e.id
   order by e.ord;

  get diagnostics v_count = row_count;
  perform app.write_audit('activation_codes.issue', 'school', p_school_id, p_school_id, null, null,
    jsonb_build_object('kind', p_kind, 'class_group', p_class_group, 'replace', p_replace, 'issued', v_count), null);
end;
$$;

-- 2 -------------------------------------------------------------------------------------------
create or replace function app_private.change_requests_review()
returns trigger language plpgsql set search_path = '' as $$
begin
  if old.status <> 'pending' then
    raise exception 'change request already decided' using errcode = 'P0001', hint = 'already_decided';
  end if;
  if new.status is distinct from old.status then
    new.reviewed_by := (select auth.uid());
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;

-- 3 -------------------------------------------------------------------------------------------
create unique index if not exists change_requests_one_pending_per_field
  on app.change_requests (member_id, field) where status = 'pending';

-- 4 -------------------------------------------------------------------------------------------
drop trigger if exists change_requests_cap on app.change_requests;
drop function if exists app_private.change_requests_cap();

create or replace function app_private.change_requests_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from app.members m where m.id = new.member_id and m.status = 'active') then
    raise exception 'card is not active' using errcode = 'P0001', hint = 'card_inactive';
  end if;
  return new;
end;
$$;
drop trigger if exists change_requests_guard on app.change_requests;
create trigger change_requests_guard before insert on app.change_requests for each row execute function app_private.change_requests_guard();

-- The new function starts with the default PUBLIC execute: re-apply the allowlist (unchanged).
select app_private.lock_down_functions();
