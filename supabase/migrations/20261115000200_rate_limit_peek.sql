-- =============================================================================================
-- izcool pass v3 · 0032 · Rate limit peek (D104)
-- Reads the same sliding-window estimate as app.rate_limit_hit WITHOUT counting a hit, so a caller
-- can refuse early and count only what deserves counting (the counter's wrong PINs). `allowed` means
-- one more hit would still fit. Same guard as the writer: the app calls it on the privileged
-- connection; sessions have no EXECUTE (lock_down_functions revokes it).
-- =============================================================================================

create or replace function app.rate_limit_peek(p_bucket text, p_key_digest text, p_limit int, p_window_seconds int)
returns table (allowed boolean, retry_after_seconds int)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_window   int := least(greatest(coalesce(p_window_seconds, 60), 1), 86400);
  v_limit    int := greatest(coalesce(p_limit, 1), 1);
  v_epoch    double precision := extract(epoch from clock_timestamp());
  v_start    timestamptz := to_timestamp(floor(v_epoch / v_window) * v_window);
  v_current  int;
  v_previous int;
  v_elapsed  double precision;
  v_estimate double precision;
begin
  select coalesce(sum(h.hits) filter (where h.window_start = v_start), 0),
         coalesce(sum(h.hits) filter (where h.window_start = v_start - make_interval(secs => v_window)), 0)
    into v_current, v_previous
    from app.rate_limit_hits h
   where h.bucket = p_bucket and h.key_digest = p_key_digest
     and h.window_start >= v_start - make_interval(secs => v_window);

  v_elapsed  := least(greatest((v_epoch - extract(epoch from v_start)) / v_window, 0), 1);
  v_estimate := v_previous * (1 - v_elapsed) + v_current;

  if v_estimate + 1 <= v_limit then
    return query select true, 0;
  else
    return query select false, greatest(ceil((1 - v_elapsed) * v_window)::int, 1);
  end if;
end;
$$;

revoke execute on function app.rate_limit_peek(text, text, int, int) from public, anon, authenticated;

select app_private.lock_down_functions();
