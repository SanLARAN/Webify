begin;
do $$
declare
  u uuid:=gen_random_uuid();
  sample text:='data:image/jpeg;base64,'||encode(decode('ffd8ff'||repeat('00',40)||'ffd9','hex'),'base64');
  rev uuid;
begin
  insert into auth.users(id,email) values(u, u::text||'@example.invalid');
  perform set_config('request.jwt.claim.sub',u::text,true);
  set local role authenticated;
  rev := public.logify_avatar_set(u,sample);
  begin
    perform public.logify_avatar_set(gen_random_uuid(),sample);
    raise exception 'cross-account write permitted';
  exception when insufficient_privilege then null;
  end;
  reset role;
  set local role anon;
  if not exists(select 1 from public.logify_avatars_get(array[u]) a where a.photo=sample and a.revision=rev) then raise exception 'missing photo'; end if;
  if has_table_privilege('anon','public.logify_avatars','select') or has_function_privilege('anon','public.logify_avatar_set(uuid,text)','execute') then raise exception 'bad privileges'; end if;
  reset role;
  set local role authenticated;
  perform public.logify_avatar_set(u,'');
  if not exists(select 1 from public.logify_avatars_get(array[u]) a where a.photo='' and a.revision<>rev) then raise exception 'failed removal'; end if;
  reset role;
end $$;
rollback;
