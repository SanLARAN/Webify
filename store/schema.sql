-- Apply once to the Justify Supabase project. Review submissions before approval.
begin;
create table public.webify_extensions (
 id uuid primary key default gen_random_uuid(),
 author uuid not null default auth.uid() references auth.users on delete cascade,
 name text not null check (length(name) between 1 and 80),
 version text not null check (length(version) between 1 and 32),
 description text not null check (length(description) <= 500),
 digest text not null check (digest ~ '^[0-9a-f]{64}$'),
 package text not null check (octet_length(package) between 1 and 2800000),
 approved boolean not null default false,
 created_at timestamptz not null default now(),
 unique(author,name,version),
 check (encode(sha256(decode(package,'base64')),'hex') = digest)
);
create index webify_latest on public.webify_extensions(created_at desc) where approved;
alter table public.webify_extensions enable row level security;
revoke all on public.webify_extensions from public, anon, authenticated;
grant select on public.webify_extensions to anon, authenticated;
grant insert (name,version,description,digest,package) on public.webify_extensions to authenticated;
create policy read_catalog on public.webify_extensions for select using (approved or author=auth.uid());
create policy submit on public.webify_extensions for insert to authenticated
 with check (author=auth.uid() and not approved);

commit;
