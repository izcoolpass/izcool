-- =============================================================================================
-- izcool pass v3 · 0028 · Store logo files (D102)
-- The private `partner-logos` bucket. Only the server writes to it (service role, after the image
-- pipeline re-encodes the upload to WebP) and only the server reads from it (`/api/lojas/...`,
-- which checks the viewer may read the store). No Storage policy grants anything to sessions.
-- `partners.logo_path` already exists, with its guard (the file lives in the store folder).
-- =============================================================================================

do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage schema unavailable: bucket partner-logos not created';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('partner-logos', 'partner-logos', false, 524288, array['image/webp'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
end;
$$;
