-- =============================================================================================
-- UniPass v3 · 0009 · Reference data + scheduled maintenance
-- =============================================================================================

-- Plans (PRD §8 / D21). member_limit on each school is copied from here and may be overridden.
insert into app.plans (id, name, max_members, monthly_price, is_public, sort_order) values
  ('essencial',   'Essencial',   200,  50.00, true, 1),
  ('crescimento', 'Crescimento', 500, 120.00, true, 2),
  ('rede',        'Rede',       1000, 220.00, true, 3),
  ('rede_plus',   'Rede+',      5000,   0.00, false, 4)
on conflict (id) do update set name = excluded.name, max_members = excluded.max_members,
  monthly_price = excluded.monthly_price, is_public = excluded.is_public, sort_order = excluded.sort_order;

-- Partner categories: icon names are lucide-react identifiers.
insert into app.partner_categories (id, name, icon, sort_order) values
  ('alimentacao',  'Alimentação',        'utensils',       1),
  ('cafeteria',    'Cafeteria',          'coffee',         2),
  ('livraria',     'Livraria e papelaria', 'book-open',    3),
  ('academia',     'Academia e esporte', 'dumbbell',       4),
  ('saude',        'Saúde e bem-estar',  'heart-pulse',    5),
  ('beleza',       'Beleza',             'sparkles',       6),
  ('moda',         'Moda',               'shirt',          7),
  ('tecnologia',   'Tecnologia',         'laptop',         8),
  ('cultura',      'Cultura e lazer',    'ticket',         9),
  ('servicos',     'Serviços',           'wrench',        10),
  ('outros',       'Outros',             'store',         99)
on conflict (id) do update set name = excluded.name, icon = excluded.icon, sort_order = excluded.sort_order;

-- ---------------------------------------------------------------------------------------------
-- Maintenance: partitions ahead + purges (SPECKS: attempts/security events 90 d, rate-limit 1 d).
-- ---------------------------------------------------------------------------------------------
create or replace function app_private.daily_maintenance()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempts int;
  v_events int;
  v_hits int;
  v_outbox int;
begin
  perform app_private.ensure_monthly_partitions('redemptions', 3);
  perform app_private.ensure_monthly_partitions('audit_logs', 3);
  delete from app.redemption_attempts where created_at < now() - interval '90 days';
  get diagnostics v_attempts = row_count;
  delete from app.security_events where last_seen_at < now() - interval '90 days';
  get diagnostics v_events = row_count;
  delete from app.rate_limit_hits where window_start < now() - interval '1 day';
  get diagnostics v_hits = row_count;
  delete from app.outbox where status = 'sent' and processed_at < now() - interval '30 days';
  get diagnostics v_outbox = row_count;
  return jsonb_build_object('attempts', v_attempts, 'security_events', v_events, 'rate_limit_hits', v_hits, 'outbox', v_outbox);
end;
$$;

-- Schedule with pg_cron when the extension is available; otherwise /api/cron/maintenance calls the
-- same function (Blueprint §3.5 fallback).
do $$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'unipass-daily-maintenance';
  perform cron.schedule('unipass-daily-maintenance', '17 6 * * *', 'select app_private.daily_maintenance()');
exception when others then
  raise notice 'pg_cron unavailable (%): run app_private.daily_maintenance() from /api/cron/maintenance', sqlerrm;
end;
$$;
