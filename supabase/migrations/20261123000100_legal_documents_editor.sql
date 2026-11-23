-- =============================================================================================
-- D126 · Legal documents edited in the super admin: stored text, scheduled versions, drafts.
--
-- `app.legal_documents` was a registry of hashes (the text lived in the code). It now also keeps
-- the TEXT, its title, WHEN it takes effect (a version can be scheduled) and who published it.
-- The hash stays the proof of consent: a check ties `body` to `body_hash`, and a trigger makes a
-- published text immutable. Drafts live apart, server-only (no session policy, no grant).
-- =============================================================================================

alter table app.legal_documents
  add column if not exists title        text check (title is null or length(title) between 3 and 120),
  add column if not exists body         text check (body is null or length(body) <= 60000),
  add column if not exists effective_at timestamptz,
  add column if not exists published_by uuid references app.accounts (id) on delete set null;

-- Existing rows take effect on their version date (00:00 São Paulo), not on published_at: published_at is when
-- the first activation happened to register the row, which can be later than a newer version's date.
update app.legal_documents
   set effective_at = least(published_at, (substring(version from 1 for 10))::date::timestamp at time zone 'America/Sao_Paulo')
 where effective_at is null;
alter table app.legal_documents alter column effective_at set not null, alter column effective_at set default now();

create index if not exists legal_documents_published_by_idx on app.legal_documents (published_by) where published_by is not null;
create index if not exists legal_documents_effective_idx on app.legal_documents (doc_type, effective_at desc);

-- Backfill: the texts the code carried (canonical body = paragraphs joined by a blank line). A text is
-- attached ONLY where its hash equals the stored one: never a text whose hash differs. The strings
-- use E'' escapes (not literal newlines) so a CRLF checkout cannot change the bytes that are hashed.
do $$
declare k record;
begin
  for k in
    select * from (values
    ('termos_uso', '2026-11-22', E'Termos de Uso', E'A carteirinha digital é pessoal e intransferível. O uso do benefício exige a apresentação do código de membro ou do CPF no balcão do parceiro, com conferência da foto pelo atendente.\n\nA foto enviada é usada exclusivamente para essa conferência e passa por aprovação da escola. Enquanto não houver foto aprovada, o benefício não é liberado.\n\nSuspensão em cascata: se a matrícula do titular for suspensa ou cancelada, todos os dependentes vinculados a ele são suspensos junto, inclusive os de vagas pagas, sem devolução dos valores já cobrados.\n\nO desconto é concedido pelo parceiro, não pela Izcool pass. Regras, horários e limites de uso são definidos por cada parceiro e podem mudar.', true),
    ('termos_uso', '2026-09-30', E'Termos de Uso', E'A carteirinha digital é pessoal e intransferível. O uso do benefício exige a apresentação do código de membro ou do CPF no balcão do parceiro, com conferência da foto pelo atendente.\n\nA foto enviada é usada exclusivamente para essa conferência e passa por aprovação da escola. Enquanto não houver foto aprovada, o benefício não é liberado.\n\nSuspensão em cascata: se a matrícula do titular for suspensa ou cancelada, todos os dependentes vinculados a ele são suspensos junto, inclusive os de vagas pagas, sem devolução dos valores já cobrados.\n\nO desconto é concedido pelo parceiro, não pelo izcool pass. Regras, horários e limites de uso são definidos por cada parceiro e podem mudar.', false),
    ('privacidade', '2026-09-28', E'Política de Privacidade', E'Coletamos nome, CPF, data de nascimento, contato e foto para emitir a carteirinha e permitir a validação do benefício no balcão.\n\nO parceiro nunca recebe a base de alunos e o sistema jamais devolve um CPF: o atendente digita o identificador e recebe apenas aprovado ou negado, com nome, foto e data de nascimento para conferência. No histórico do parceiro, o CPF aparece mascarado.\n\nCada validação é registrada — data, hora, parceiro e benefício — e esse registro é compartilhado com a sua escola e com o parceiro em que foi usado, em relatórios de uso.\n\nQuando o vínculo com a escola termina, seus dados pessoais são apagados em até 12 meses. O histórico de validações permanece sem identificar você.\n\nVocê pode pedir correção dos seus dados à escola a qualquer momento.', true)
    ) as t (doc_type, version, title, body, is_current)
  loop
    update app.legal_documents d
       set title = k.title, body = k.body
     where d.doc_type = k.doc_type::app.consent_doc and d.version = k.version and d.body is null
       and d.body_hash = encode(sha256(convert_to(k.body, 'UTF8')), 'hex');

    -- Fresh databases (test, demo) never saw these versions: register the current ones, effective at
    -- the version date 00:00 America/Sao_Paulo.
    if k.is_current then
      insert into app.legal_documents (doc_type, version, body_hash, title, body, effective_at, published_at)
      values (k.doc_type::app.consent_doc, k.version, encode(sha256(convert_to(k.body, 'UTF8')), 'hex'), k.title, k.body,
              (k.version::date)::timestamp at time zone 'America/Sao_Paulo', (k.version::date)::timestamp at time zone 'America/Sao_Paulo')
      on conflict (doc_type, version) do nothing;
    end if;
  end loop;
end $$;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'legal_documents_body_matches_hash' and conrelid = 'app.legal_documents'::regclass) then
    alter table app.legal_documents add constraint legal_documents_body_matches_hash
      check (body is null or body_hash = encode(sha256(convert_to(body, 'UTF8')), 'hex'));
  end if;
end $$;

-- A published text never changes (the consent proof depends on it). A version that is still in the
-- future and has no consent may be deleted: that is "cancelar agendamento".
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
    or new.version is distinct from old.version or new.doc_type is distinct from old.doc_type) then
    raise exception 'legal document % % is published and immutable', old.doc_type, old.version;
  end if;
  return new;
end;
$$;

drop trigger if exists legal_documents_guard on app.legal_documents;
create trigger legal_documents_guard before update or delete on app.legal_documents
  for each row execute function app.legal_documents_guard();

-- Drafts: one per document, server-only.
create table if not exists app.legal_document_drafts (
  doc_type              app.consent_doc primary key,
  title                 text not null default '' check (length(title) <= 120),
  body                  text not null default '' check (length(body) <= 60000),
  requires_reacceptance boolean not null default false,
  effective_on          date,
  updated_by            uuid references app.accounts (id) on delete set null,
  updated_at            timestamptz not null default now()
);
create index if not exists legal_document_drafts_updated_by_idx on app.legal_document_drafts (updated_by) where updated_by is not null;

alter table app.legal_document_drafts enable row level security;
revoke all on app.legal_document_drafts from public, anon, authenticated;

select app_private.lock_down_functions();
