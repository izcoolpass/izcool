-- =============================================================================================
-- izcool pass v3 · 0026 · Retention and erasure of personal data (D56–D60, D100)
-- 1. `retention_cutoff`: a link that ended before midnight (São Paulo) of the day 12 months before
--    `p_today` is past its retention (D56).
-- 2. `retention_candidates`: the cards whose retention is over (status ended + closed_at before the
--    cutoff). Read by the super admin screen and by the retention job (D60: manual in the pilot).
-- 3. `erase_member`: one transaction per erasure — tombstone (D59), the redemptions' member_code
--    snapshot nulled (BIZ-6), the member row deleted (D57) with its dependents, the `member.erase`
--    audit without PII. Returns the photo paths so the app deletes the files after commit.
--    Every FK pointing at app.members was checked:
--      CASCADE   member_photos, student_details, employee_details, activation_codes,
--                change_requests, dependent_slots (holder), dependent_links (dependent),
--                courtesy_grants, app_private.activation_claims
--      SET NULL  redemptions.member_id (D58), subscriptions.holder_member_id
--      RESTRICT  dependent_links → dependent_slots: a holder's slots cannot go while a dependent's
--                link still points at them, so the dependents are erased first, in the same
--                transaction (D18: a dependent's card only exists through the holder's slot).
-- Sessions cannot execute any of them (lock_down_functions at the end); only the privileged
-- connection does, after the use case checked the super admin.
-- =============================================================================================

create or replace function app_private.retention_cutoff(p_today date)
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select (p_today - interval '12 months')::timestamp at time zone 'America/Sao_Paulo';
$$;

-- Ordered by the end of the link (oldest first); `members_retention_idx` serves the range.
-- Never the name or the CPF: the screen shows school, code, kind and the closing date only.
create or replace function app_private.retention_candidates(p_today date default current_date)
returns table (member_id uuid, school_id uuid, school_name text, member_code text, kind app.member_kind, status app.member_status, closed_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.school_id, s.name, m.member_code, m.kind, m.status, m.closed_at
    from app.members m
    join app.schools s on s.id = m.school_id
   where m.closed_at is not null
     and m.closed_at < app_private.retention_cutoff(p_today)
     and m.status in ('cancelled', 'graduated', 'dismissed')
   order by m.closed_at, m.id;
$$;

create or replace function app_private.erase_member(p_member_id uuid, p_reason app.erasure_reason, p_actor uuid, p_justification text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_member app.members%rowtype;
  v_ids uuid[];
  v_paths text[];
  v_card record;
  v_justification text := nullif(btrim(coalesce(p_justification, '')), '');
begin
  -- Internal guard: a human actor must be an active super admin; no actor means the retention job.
  if p_actor is not null and not exists (
       select 1 from app.role_assignments ra
         join app.accounts a on a.id = ra.account_id and a.status = 'active'
        where ra.account_id = p_actor and ra.role = 'super_admin' and ra.status = 'active') then
    raise exception 'only a super admin erases members' using errcode = '42501';
  end if;
  if v_justification is not null and char_length(v_justification) > 500 then
    raise exception 'justification too long' using errcode = 'P0001', hint = 'justification_invalid';
  end if;
  if p_reason = 'data_subject_request' then
    if p_actor is null then
      raise exception 'a data subject request is erased by a person' using errcode = 'P0001', hint = 'actor_required';
    end if;
    if v_justification is null or char_length(v_justification) < 3 then
      raise exception 'a data subject request needs a justification' using errcode = 'P0001', hint = 'justification_invalid';
    end if;
  end if;

  select * into v_member from app.members where id = p_member_id for update;
  if not found then
    raise exception 'member not found' using errcode = 'P0001', hint = 'member_not_found';
  end if;
  if p_reason = 'retention' and (
       v_member.status not in ('cancelled', 'graduated', 'dismissed')
       or v_member.closed_at is null
       or v_member.closed_at >= app_private.retention_cutoff(current_date)) then
    raise exception 'retention period is not over' using errcode = 'P0001', hint = 'retention_not_due';
  end if;

  -- The card plus, for a holder, every dependent attached to its slots (any link status).
  select array_agg(x.id order by x.id) into v_ids from (
    select v_member.id as id
    union
    select l.member_id from app.dependent_links l where l.holder_member_id = v_member.id
  ) x;
  perform 1 from app.members where id = any (v_ids) order by id for update;

  -- Files still in the bucket; the app deletes them once this transaction commits.
  select coalesce(array_agg(p.storage_path order by p.storage_path), '{}') into v_paths
    from app.member_photos p where p.member_id = any (v_ids) and p.file_deleted_at is null;

  -- D59: "existed and was erased on <date>". A person erased before, re-registered and erased
  -- again keeps one tombstone per school, refreshed.
  insert into app.member_erasures (school_id, cpf_digest, member_code, kind, reason, erased_by)
  select m.school_id, m.cpf_digest, m.member_code, m.kind, p_reason, p_actor from app.members m where m.id = any (v_ids)
  on conflict (school_id, cpf_digest) do update
     set member_code = excluded.member_code, kind = excluded.kind, reason = excluded.reason,
         erased_by = excluded.erased_by, erased_at = now();

  -- BIZ-6: the history keeps no code that the tombstone could re-link to the person (D58).
  update app.redemptions set member_code = null where member_id = any (v_ids) and member_code is not null;

  -- No PII in the audit: the card id, its kind and the reason.
  for v_card in select m.id, m.school_id, m.kind from app.members m where m.id = any (v_ids) order by m.id loop
    perform app.write_audit('member.erase', 'member', v_card.id, v_card.school_id, null, null,
      jsonb_build_object('kind', v_card.kind, 'reason', p_reason, 'with_holder', v_card.id <> v_member.id), v_justification);
  end loop;

  -- Dependents first: their links hold the holder's slots (RESTRICT). Everything else cascades,
  -- and redemptions.member_id is set null by its FK.
  delete from app.members where id = any (v_ids) and id <> v_member.id;
  delete from app.members where id = v_member.id;

  return jsonb_build_object('erased', cardinality(v_ids), 'photo_paths', to_jsonb(v_paths));
end;
$$;

select app_private.lock_down_functions();
