-- =============================================================================================
-- UniPass v3 · 0004 · Dependents: fixed slots per student + request/approval links
-- The 6-month CPF lock lives on the SLOT, not the person (D10). Only students hold dependents (D48).
-- =============================================================================================

create table if not exists app.dependent_slots (
  id               uuid primary key default gen_random_uuid(),
  holder_member_id uuid not null,
  school_id        uuid not null,
  holder_kind      app.member_kind not null default 'student' check (holder_kind = 'student'),
  slot_index       smallint not null check (slot_index between 1 and 4),
  slot_type        app.slot_type not null,
  cpf_locked_until timestamptz,
  subscription_id  uuid,  -- FK added with app.subscriptions (migration 0007)
  created_at       timestamptz not null default now(),
  foreign key (holder_member_id, school_id, holder_kind) references app.members (id, school_id, kind) on delete cascade,
  constraint dependent_slots_holder_index_key unique (holder_member_id, slot_index),
  constraint dependent_slots_id_school_key unique (id, school_id),
  constraint dependent_slots_id_holder_key unique (id, holder_member_id)
);
create index if not exists dependent_slots_school_idx on app.dependent_slots (school_id);
create index if not exists dependent_slots_subscription_idx on app.dependent_slots (subscription_id) where subscription_id is not null;

create table if not exists app.dependent_links (
  member_id         uuid primary key,
  school_id         uuid not null,
  kind              app.member_kind not null default 'dependent' check (kind = 'dependent'),
  slot_id           uuid not null,
  holder_member_id  uuid not null,
  relationship      app.relationship not null,
  relationship_note text check (length(relationship_note) between 2 and 80),
  status            app.dependent_status not null default 'pending',
  decided_by        uuid references app.accounts (id) on delete set null,
  decided_at        timestamptz,
  rejection_reason  text check (length(rejection_reason) between 3 and 280),
  requested_at      timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  foreign key (member_id, school_id, kind) references app.members (id, school_id, kind) on delete cascade,
  foreign key (slot_id, school_id) references app.dependent_slots (id, school_id) on delete restrict,
  -- The link's holder is always the slot's holder.
  foreign key (slot_id, holder_member_id) references app.dependent_slots (id, holder_member_id) on delete restrict,
  constraint dependent_links_outro_note check (relationship <> 'outro' or relationship_note is not null),
  constraint dependent_links_rejection check ((status = 'rejected') = (rejection_reason is not null)),
  constraint dependent_links_decision check ((status in ('pending')) = (decided_at is null))
);
-- One live dependent per slot; rejected/removed rows stay as history.
create unique index if not exists dependent_links_live_slot_key on app.dependent_links (slot_id) where status in ('pending', 'approved');
create index if not exists dependent_links_slot_idx on app.dependent_links (slot_id);
create index if not exists dependent_links_holder_idx on app.dependent_links (holder_member_id);
create index if not exists dependent_links_school_pending_idx on app.dependent_links (school_id, requested_at) where status = 'pending';
create index if not exists dependent_links_decided_by_idx on app.dependent_links (decided_by) where decided_by is not null;

drop trigger if exists dependent_links_set_updated_at on app.dependent_links;
create trigger dependent_links_set_updated_at before update on app.dependent_links for each row execute function app_private.set_updated_at();

-- A new student gets the school's slot layout: free slots first, then paid ones.
create or replace function app_private.members_create_slots()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_free smallint;
  v_paid smallint;
begin
  if new.kind <> 'student' then
    return new;
  end if;
  select coalesce(s.free_dependents, 0), coalesce(s.paid_slots, 0) into v_free, v_paid
    from app.school_settings s where s.school_id = new.school_id;
  insert into app.dependent_slots (holder_member_id, school_id, slot_index, slot_type)
  select new.id, new.school_id, i, case when i <= coalesce(v_free, 0) then 'free'::app.slot_type else 'paid'::app.slot_type end
    from generate_series(1, coalesce(v_free, 0) + coalesce(v_paid, 0)) as i;
  return new;
end;
$$;
drop trigger if exists members_create_slots on app.members;
create trigger members_create_slots after insert on app.members for each row execute function app_private.members_create_slots();

-- D18: when a student is suspended, cancelled or graduated, their live dependents follow.
-- Reactivating the student does not reactivate dependents (each needs a deliberate decision).
create or replace function app_private.members_cascade_to_dependents()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.kind = 'student' and new.status is distinct from old.status and new.status in ('suspended', 'cancelled', 'graduated') then
    update app.members d
       set status = case when new.status = 'graduated' then 'cancelled'::app.member_status else new.status end
      from app.dependent_links l
     where l.holder_member_id = new.id
       and l.member_id = d.id
       and l.status in ('pending', 'approved')
       and d.status = 'active';
  end if;
  return new;
end;
$$;
drop trigger if exists members_cascade_to_dependents on app.members;
create trigger members_cascade_to_dependents after update of status on app.members for each row execute function app_private.members_cascade_to_dependents();

-- Approval stamps the decision and locks the slot's CPF for 6 months; rejection cancels the card.
create or replace function app_private.dependent_links_decide()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status is not distinct from old.status then
    return new;
  end if;
  if old.status = 'pending' and new.status in ('approved', 'rejected') then
    new.decided_by := coalesce(new.decided_by, (select auth.uid()));
    new.decided_at := now();
    if new.status = 'approved' then
      update app.dependent_slots set cpf_locked_until = now() + interval '6 months' where id = new.slot_id;
      update app.members set activated_at = coalesce(activated_at, now()) where id = new.member_id;
    else
      update app.members set status = 'cancelled' where id = new.member_id and status = 'active';
    end if;
  elsif old.status = 'approved' and new.status = 'removed' then
    update app.members set status = 'cancelled' where id = new.member_id and status = 'active';
  elsif old.status = 'rejected' and new.status = 'pending' then
    -- Re-request of a previously rejected person reuses the member row (DATA-ARCH §3.2 #3).
    new.decided_by := null;
    new.decided_at := null;
    new.rejection_reason := null;
    new.requested_at := now();
  else
    raise exception 'invalid dependent transition % → %', old.status, new.status using errcode = 'P0001', hint = 'invalid_transition';
  end if;
  return new;
end;
$$;
drop trigger if exists dependent_links_decide on app.dependent_links;
create trigger dependent_links_decide before update of status on app.dependent_links for each row execute function app_private.dependent_links_decide();

-- Members visible to a holder: their own cards plus their dependents' cards.
create or replace function app.my_household_member_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select app.my_member_ids()
  union
  select l.member_id from app.dependent_links l where l.holder_member_id in (select app.my_member_ids());
$$;
grant execute on function app.my_household_member_ids() to authenticated;
