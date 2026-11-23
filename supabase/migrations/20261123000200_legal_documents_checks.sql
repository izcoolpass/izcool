-- =============================================================================================
-- D126 · Follow-up checks for the legal documents editor.
-- (a) A version in force must carry its text: a null body means the backfill hash did not match.
-- (b) The guard also freezes published_at (published_by stays mutable: ON DELETE SET NULL).
-- =============================================================================================

do $$
declare r record;
begin
  for r in
    select distinct on (doc_type) doc_type, version, body
      from app.legal_documents
     where effective_at <= now() and doc_type in ('termos_uso', 'privacidade')
     order by doc_type, effective_at desc, published_at desc
  loop
    if r.body is null then
      raise exception 'legal document % % is in force but has no text: the stored hash did not match the known text. Check the row before continuing.', r.doc_type, r.version;
    end if;
  end loop;
end $$;

create or replace function app.legal_documents_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.effective_at <= now() then
      raise exception 'legal document % % is in force and cannot be deleted', old.doc_type, old.version;
    end if;
    if exists (select 1 from app.consents c where c.doc_type = old.doc_type and c.version = old.version) then
      raise exception 'legal document % % has consents and cannot be deleted', old.doc_type, old.version;
    end if;
    return old;
  end if;
  if old.body is not null and (
       new.body is distinct from old.body or new.body_hash is distinct from old.body_hash or new.title is distinct from old.title
    or new.effective_at is distinct from old.effective_at or new.requires_reacceptance is distinct from old.requires_reacceptance
    or new.published_at is distinct from old.published_at
    or new.version is distinct from old.version or new.doc_type is distinct from old.doc_type) then
    raise exception 'legal document % % is published and immutable', old.doc_type, old.version;
  end if;
  return new;
end;
$$;

select app_private.lock_down_functions();
