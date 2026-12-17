-- Only a cropped, silent JPEG is public. No account listing or profile table access.
create table public.logify_avatars (
  owner uuid primary key references auth.users(id) on delete cascade,
  image bytea check (image is null or (octet_length(image) between 32 and 196608
    and substring(image from 1 for 3) = decode('ffd8ff','hex')
    and substring(image from octet_length(image)-1) = decode('ffd9','hex'))),
  revision uuid not null default gen_random_uuid()
);
alter table public.logify_avatars enable row level security;
revoke all on public.logify_avatars from public, anon, authenticated;

-- Public lookup by known IDs only. Limit both the number and size of photos per response.
create function public.logify_avatars_get(p_owners uuid[])
returns table(owner uuid, photo text, revision uuid)
language sql stable security definer set search_path = '' as $$
  select a.owner, coalesce('data:image/jpeg;base64,' || replace(encode(a.image,'base64'), E'\n', ''), ''), a.revision
  from public.logify_avatars a
  where cardinality(p_owners) between 1 and 20 and a.owner = any(p_owners)
$$;
revoke all on function public.logify_avatars_get(uuid[]) from public;
grant execute on function public.logify_avatars_get(uuid[]) to anon, authenticated;

-- A tombstone invalidates an old local picture on other devices without keeping its bytes.
create function public.logify_avatar_set(p_owner uuid, p_photo text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  rev uuid;
  jpeg bytea;
begin
  if uid is null or uid is distinct from p_owner then
    raise exception 'account_changed' using errcode = '42501';
  end if;
  if p_photo is null or octet_length(p_photo) > 262167 then raise exception 'invalid_image'; end if;
  if p_photo <> '' then
    if not starts_with(p_photo,'data:image/jpeg;base64,') then raise exception 'invalid_image'; end if;
    jpeg := decode(substr(p_photo,24),'base64');
  end if;
  insert into public.logify_avatars(owner,image) values(uid,jpeg)
  on conflict(owner) do update set image=excluded.image, revision=excluded.revision
  returning revision into rev;
  return rev;
end $$;
revoke all on function public.logify_avatar_set(uuid,text) from public, anon;
grant execute on function public.logify_avatar_set(uuid,text) to authenticated;
