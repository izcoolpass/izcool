-- =============================================================================================
-- izcool pass v3 · 0020 · Member photo flow: draft → pending → approved | rejected (D89)
-- 1. A member keeps up to one current photo PER STATUS: the approved one in force, one pending in
--    the school's queue and one draft waiting for confirmation. Approving a new photo is what
--    retires the old approved one, so changing the photo never takes the discount away.
-- 2. Transitions live in the trigger: only the member confirms their own draft (within 5 days, on
--    an active card); only someone else decides a pending photo; a decision is final.
-- 3. Files: `file_deleted_at` marks a retired photo whose file is gone. The app deletes the file of
--    a rejected or replaced photo right away and the daily job sweeps what is left (drafts older
--    than 5 days included). Files are deleted only through the Storage API, never in SQL.
-- 4. The private `member-photos` bucket (WebP only: the server re-encodes every upload).
-- =============================================================================================

-- 1 -------------------------------------------------------------------------------------------
alter table app.member_photos add column if not exists submitted_at timestamptz;
alter table app.member_photos add column if not exists file_deleted_at timestamptz;
update app.member_photos set submitted_at = created_at where submitted_at is null and status <> 'draft';
update app.member_photos set is_current = false where status = 'rejected' and is_current;
alter table app.member_photos alter column status set default 'draft';

alter table app.member_photos drop constraint if exists member_photos_submitted;
alter table app.member_photos add constraint member_photos_submitted check ((status = 'draft') = (submitted_at is null));
alter table app.member_photos drop constraint if exists member_photos_rejected_not_current;
alter table app.member_photos add constraint member_photos_rejected_not_current check (status <> 'rejected' or not is_current);
alter table app.member_photos drop constraint if exists member_photos_file_gone_not_current;
alter table app.member_photos add constraint member_photos_file_gone_not_current check (file_deleted_at is null or not is_current);

drop index if exists app.member_photos_current_key;
create unique index if not exists member_photos_current_per_status on app.member_photos (member_id, status) where is_current;
drop index if exists app.member_photos_queue_idx;
create index if not exists member_photos_queue_idx on app.member_photos (school_id, submitted_at, id) where is_current and status = 'pending';
create index if not exists member_photos_member_idx on app.member_photos (member_id, created_at desc);
create index if not exists member_photos_purge_idx on app.member_photos (created_at)
  where file_deleted_at is null and (not is_current or status = 'draft');

-- 2 -------------------------------------------------------------------------------------------
-- Every upload starts as a fresh draft and replaces the member's previous draft.
create or replace function app_private.member_photos_new_draft()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from app.members m where m.id = new.member_id and m.status = 'active') then
    raise exception 'card is not active' using errcode = 'P0001', hint = 'card_inactive';
  end if;
  new.status := 'draft';
  new.is_current := true;
  new.submitted_at := null;
  new.file_deleted_at := null;
  new.rejection_reason := null;
  new.rejection_note := null;
  new.reviewed_by := null;
  new.reviewed_at := null;
  new.created_at := now();
  update app.member_photos set is_current = false where member_id = new.member_id and status = 'draft' and is_current;
  return new;
end;
$$;
drop trigger if exists member_photos_retire_previous on app.member_photos;
drop function if exists app_private.member_photos_retire_previous();
drop trigger if exists member_photos_new_draft on app.member_photos;
create trigger member_photos_new_draft before insert on app.member_photos for each row execute function app_private.member_photos_new_draft();

-- Security definer: retiring the sibling row touches `is_current`, which sessions cannot write.
create or replace function app_private.member_photos_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_own boolean := new.member_id in (select app.my_household_member_ids());
begin
  if new.status is not distinct from old.status then
    if (new.rejection_reason, new.rejection_note) is distinct from (old.rejection_reason, old.rejection_note) then
      if old.status in ('approved', 'rejected') then
        raise exception 'photo already reviewed' using errcode = 'P0001', hint = 'photo_already_reviewed';
      end if;
      raise exception 'invalid photo transition' using errcode = 'P0001', hint = 'invalid_transition';
    end if;
    -- Bookkeeping only (`is_current`, `file_deleted_at`), by this trigger or the file sweep.
    return new;
  end if;

  if old.status in ('approved', 'rejected') then
    raise exception 'photo already reviewed' using errcode = 'P0001', hint = 'photo_already_reviewed';
  end if;
  if not old.is_current then
    raise exception 'photo was replaced' using errcode = 'P0001', hint = 'photo_replaced';
  end if;

  if old.status = 'draft' and new.status = 'pending' then
    if not v_own then
      raise exception 'only the member submits their own photo' using errcode = '42501';
    end if;
    if old.created_at <= now() - interval '5 days' then
      raise exception 'draft expired' using errcode = 'P0001', hint = 'draft_expired';
    end if;
    if not exists (select 1 from app.members m where m.id = new.member_id and m.status = 'active') then
      raise exception 'card is not active' using errcode = 'P0001', hint = 'card_inactive';
    end if;
    new.submitted_at := now();
    update app.member_photos set is_current = false
     where member_id = new.member_id and status = 'pending' and is_current and id <> new.id;
  elsif old.status = 'pending' and new.status in ('approved', 'rejected') then
    if v_own then
      raise exception 'nobody moderates their own photo' using errcode = '42501';
    end if;
    new.reviewed_by := (select auth.uid());
    new.reviewed_at := now();
    if new.status = 'rejected' then
      new.is_current := false;
    else
      new.rejection_note := null;
      update app.member_photos set is_current = false
       where member_id = new.member_id and status = 'approved' and is_current and id <> new.id;
    end if;
  else
    raise exception 'invalid photo transition' using errcode = 'P0001', hint = 'invalid_transition';
  end if;
  return new;
end;
$$;

-- RLS: the member confirms only their own draft; staff decide only pending photos of their school.
drop policy if exists member_photos_review on app.member_photos;
create policy member_photos_review on app.member_photos for update to authenticated
  using (school_id in (select app.managed_school_ids()) and status = 'pending')
  with check (school_id in (select app.managed_school_ids()));
drop policy if exists member_photos_submit on app.member_photos;
create policy member_photos_submit on app.member_photos for update to authenticated
  using (member_id in (select app.my_household_member_ids()) and status = 'draft')
  with check (member_id in (select app.my_household_member_ids()));

-- 4 -------------------------------------------------------------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage schema unavailable: bucket member-photos not created';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('member-photos', 'member-photos', false, 1048576, array['image/webp'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
end;
$$;

-- Re-apply the allowlist (unchanged), as every migration that redefines a function does.
select app_private.lock_down_functions();
