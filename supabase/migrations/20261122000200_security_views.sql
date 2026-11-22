-- D118: /admin/seguranca and /admin/auditoria filters. Existing indexes already cover the newest-first
-- listing (security_events_last_seen_idx), the kind filter, actor, school and partner. Missing: the
-- support code (digest) lookup and the severity filter. Audit lists keyset on seq (audit_logs_seq_idx).
create index if not exists security_events_digest_idx on app.security_events (digest) where digest is not null;
create index if not exists security_events_severity_idx on app.security_events (severity, last_seen_at desc);
