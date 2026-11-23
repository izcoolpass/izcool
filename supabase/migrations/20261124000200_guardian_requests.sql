-- =============================================================================================
-- D136 · "Sou responsável por um aluno": a signed-in account asks the school to link it to a STUDENT.
--
-- app.guardian_requests holds the ask until the school decides. Approving creates an ACTIVE row in
-- app.guardianships (D134); nothing here grants access by itself. Rules held by the database:
--   * only students (composite FK on kind), the school of the request is the member's school;
--   * one PENDING request per (student, account) (partial unique index);
--   * a decided request is final; a refusal carries its reason (10 to 300 characters).
-- The requester name and the masked e-mail are snapshots taken when the ask is made, so the school
-- list never reads another person's account row. Writes are made by the app on the privileged
-- connection after the use case checked the actor; sessions only READ (RLS below).
-- =============================================================================================

create table if not exists app.guardian_requests (
  id                      uuid primary key default gen_random_uuid(),
  school_id               uuid not null,
  member_id               uuid not null,
  member_kind             app.member_kind not null default 'student' check (member_kind = 'student'),
  requester_account_id    uuid not null references app.accounts (id) on delete cascade,
  requester_name          text not null check (char_length(requester_name) between 2 and 120),
  requester_email_masked  text not null check (char_length(requester_email_masked) between 3 and 254),
  relationship            text not null check (relationship in ('mother', 'father', 'legal_guardian', 'other')),
  status                  text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by              uuid references app.accounts (id) on delete set null,
  decided_at              timestamptz,
  decision_reason         text check (decision_reason is null or char_length(decision_reason) between 10 and 300),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  foreign key (member_id, school_id, member_kind) references app.members (id, school_id, kind) on delete cascade,
  constraint guardian_requests_decided_shape check ((status = 'pending') = (decided_at is null)),
  constraint guardian_requests_reason_shape check ((status = 'rejected') = (decision_reason is not null))
);
create unique index if not exists guardian_requests_pending_key on app.guardian_requests (member_id, requester_account_id) where status = 'pending';
create index if not exists guardian_requests_member_idx on app.guardian_requests (member_id);
create index if not exists guardian_requests_school_status_idx on app.guardian_requests (school_id, status);
create index if not exists guardian_requests_requester_idx on app.guardian_requests (requester_account_id);
create index if not exists guardian_requests_decided_by_idx on app.guardian_requests (decided_by) where decided_by is not null;

drop trigger if exists guardian_requests_set_updated_at on app.guardian_requests;
create trigger guardian_requests_set_updated_at before update on app.guardian_requests
  for each row execute function app_private.set_updated_at();

-- A decided request is final and never moves to another student, school or person.
create or replace function app_private.guardian_requests_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status <> 'pending' then
    raise exception 'a decided guardian request is final' using errcode = 'P0001', hint = 'guardian_request_final';
  end if;
  if (new.member_id, new.school_id, new.requester_account_id) is distinct from (old.member_id, old.school_id, old.requester_account_id) then
    raise exception 'a guardian request cannot be moved' using errcode = 'P0001', hint = 'guardian_request_fixed';
  end if;
  return new;
end;
$$;
drop trigger if exists guardian_requests_guard on app.guardian_requests;
create trigger guardian_requests_guard before update on app.guardian_requests
  for each row execute function app_private.guardian_requests_guard();

alter table app.guardian_requests enable row level security;
revoke all on app.guardian_requests from public, anon, authenticated;
grant select on app.guardian_requests to authenticated;
drop policy if exists guardian_requests_read on app.guardian_requests;
create policy guardian_requests_read on app.guardian_requests for select to authenticated
  using (school_id in (select app.managed_school_ids()) or requester_account_id = (select auth.uid()));

-- No new function is callable by sessions: the allowlist of 20261124000100 stays as it is. The guard
-- function above is a trigger function (never executed by a session), so this only revokes its default grant.
select app_private.lock_down_functions();
