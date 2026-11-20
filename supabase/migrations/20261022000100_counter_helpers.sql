-- =============================================================================================
-- izcool pass v3 · 0030 · Counter helpers (D104)
-- Two internal functions the counter engine uses on the privileged connection. Neither is granted
-- to sessions (lock_down_functions revokes by default); the app decides, the database counts.
--   family_member_ids  the household of a card: the holder and every approved dependent. A dependent
--                      resolves to its holder, so "per family" limits count the same people from
--                      either side (D18, US7.1 scope "family").
--   benefit_window     the calendar window of a limit rule in the SCHOOL's time zone: the day, the
--                      week (Monday first), the month, the semester (Jan-Jun / Jul-Dec) or the year
--                      that contains now, as [starts_at, ends_at) instants. Rules without a calendar
--                      window return no row.
-- =============================================================================================

create or replace function app_private.family_member_ids(p_member_id uuid)
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  with holder as (
    select coalesce((select l.holder_member_id from app.dependent_links l where l.member_id = p_member_id and l.status = 'approved'), p_member_id) as id
  )
  select h.id from holder h
  union
  select l.member_id from app.dependent_links l join holder h on h.id = l.holder_member_id where l.status = 'approved';
$$;

create or replace function app_private.benefit_window(p_rule app.limit_rule, p_time_zone text)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with local as (select (now() at time zone p_time_zone) as now_local),
  bounds as (
    select case p_rule
             when 'per_day' then date_trunc('day', now_local)
             when 'per_week' then date_trunc('week', now_local)
             when 'per_month' then date_trunc('month', now_local)
             when 'per_semester' then date_trunc('year', now_local) + case when extract(month from now_local) > 6 then interval '6 months' else interval '0' end
             when 'per_year' then date_trunc('year', now_local)
           end as start_local,
           case p_rule
             when 'per_day' then interval '1 day'
             when 'per_week' then interval '1 week'
             when 'per_month' then interval '1 month'
             when 'per_semester' then interval '6 months'
             when 'per_year' then interval '1 year'
           end as span
      from local
  )
  select start_local at time zone p_time_zone, (start_local + span) at time zone p_time_zone from bounds where start_local is not null;
$$;

select app_private.lock_down_functions();
