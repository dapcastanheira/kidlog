-- Private storage buckets. Every object path starts with the family id:
--   <family_id>/<anything>
-- Clients read files only through short-lived signed URLs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  ('family-photos', 'family-photos', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  ('documents', 'documents', false, 26214400, array['application/pdf', 'image/jpeg', 'image/png', 'image/heic'])
on conflict (id) do nothing;

create or replace function private.storage_family_id(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return (storage.foldername(p_name))[1]::uuid;
exception when others then
  return null;
end;
$$;

-- Avatars and family photos: whole family (including the tablet) can read;
-- parents upload and delete.
create policy "family media read" on storage.objects for select to authenticated
  using (bucket_id in ('avatars', 'family-photos') and private.is_family_member(private.storage_family_id(name)));
create policy "family media insert" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars', 'family-photos') and private.is_family_parent(private.storage_family_id(name)));
create policy "family media update" on storage.objects for update to authenticated
  using (bucket_id in ('avatars', 'family-photos') and private.is_family_parent(private.storage_family_id(name)));
create policy "family media delete" on storage.objects for delete to authenticated
  using (bucket_id in ('avatars', 'family-photos') and private.is_family_parent(private.storage_family_id(name)));

-- Documents: parents and admins only.
create policy "documents parents" on storage.objects for all to authenticated
  using (bucket_id = 'documents' and private.is_family_parent(private.storage_family_id(name)))
  with check (bucket_id = 'documents' and private.is_family_parent(private.storage_family_id(name)));
