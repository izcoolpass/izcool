-- =============================================================================================
-- izcool pass v3 · 0021 · Invite delivery lookup by account (performance plan, step 4)
-- The school page shows the latest `auth.invite` of each staff account (`inviteStatuses`). Without
-- an index that is a scan of the whole outbox, which only grows. This partial index matches the
-- query exactly: invite rows, by account, newest first. No table, function or grant changes.
-- =============================================================================================

create index if not exists outbox_invite_account_idx
  on app.outbox ((payload ->> 'account_id'), id desc)
  where topic = 'auth.invite';
