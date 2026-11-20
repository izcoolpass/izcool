-- =============================================================================================
-- izcool pass v3 · 0022 · School logo files (D91)
-- The private `school-logos` bucket. Only the server writes to it (service role, after the image
-- pipeline re-encodes the upload to WebP) and only the server reads from it (`/api/logos/...`,
-- which checks the viewer may read the school). No Storage policy grants anything to sessions.
-- `school_settings.logo_path` already exists, with its guard (the file lives in the school folder).
-- =============================================================================================

do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage schema unavailable: bucket school-logos not created';
    return;
  end if;
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('school-logos', 'school-logos', false, 524288, array['image/webp'])
  on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
end;
$$;
