begin;

create table public.mediacenter_nodes_lab12 (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) <= 150 and name ~ '[^[:space:]]'),
  node_type text not null check (char_length(node_type) <= 150 and node_type ~ '[^[:space:]]'),
  segment text not null check (char_length(segment) <= 150 and segment ~ '[^[:space:]]'),
  created_at timestamptz not null default now()
);

insert into public.mediacenter_nodes_lab12 (id, name, node_type, segment, created_at)
overriding system value values
  (1, 'Сервер відеопотоків NDI/SRT', 'Медіасервер', 'Апаратна прямих трансляцій', '2026-12-03T22:59:34.035849+02:00'),
  (2, 'Магістральний комутатор 100GbE', 'Комутатор', 'Серверна ядра', '2026-12-03T22:59:34.035849+02:00'),
  (3, 'Міжмережевий екран периметра', 'Брандмауер', 'Серверна ядра', '2026-12-03T22:59:34.035849+02:00'),
  (4, 'Ядро маршрутизації мовлення', 'Маршрутизатор', 'Серверна ядра', '2026-12-03T22:59:34.035849+02:00'),
  (5, 'Комутатор ефірного сегмента', 'Комутатор', 'Ефірна апаратна', '2026-12-03T22:59:34.035849+02:00'),
  (6, 'Службова точка доступу Wi-Fi 6', 'Точка доступу', 'Монтажний блок', '2026-12-03T22:59:34.035849+02:00'),
  (7, 'Апаратний кодер прямого ефіру', 'Кодер / Декодер', 'Студія А', '2026-12-03T22:59:34.035849+02:00'),
  (8, 'Сховище відеоархіву SAN', 'Сховище NAS/SAN', 'Архівний вузол', '2026-12-03T22:59:34.035849+02:00'),
  (9, 'Комутатор студії Б', 'Комутатор', 'Студія Б', '2026-12-03T22:59:34.035849+02:00');

select pg_catalog.setval(pg_catalog.pg_get_serial_sequence('public.mediacenter_nodes_lab12', 'id'), max(id))
from public.mediacenter_nodes_lab12;

create table public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null default 'user' check (role in ('user', 'admin'))
);

alter table public.user_roles enable row level security;
revoke all on table public.user_roles from public, anon, authenticated;

create schema if not exists private;
create function private.lab12_is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;
grant usage on schema private to authenticated;
revoke all on function private.lab12_is_admin() from public, anon, authenticated;
grant execute on function private.lab12_is_admin() to authenticated;

create function public.check_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$ select private.lab12_is_admin(); $$;
revoke all on function public.check_admin() from public, anon, authenticated;
grant execute on function public.check_admin() to authenticated;

alter table public.mediacenter_nodes_lab12 enable row level security;
revoke all on table public.mediacenter_nodes_lab12 from public, anon, authenticated;
grant select on table public.mediacenter_nodes_lab12 to anon, authenticated;
grant insert (name, node_type, segment), update (name, node_type, segment), delete
  on table public.mediacenter_nodes_lab12 to authenticated;

create policy lab12_read_nodes on public.mediacenter_nodes_lab12
  for select to anon, authenticated using (true);
create policy lab12_insert_nodes on public.mediacenter_nodes_lab12
  for insert to authenticated with check ((select private.lab12_is_admin()));
create policy lab12_update_nodes on public.mediacenter_nodes_lab12
  for update to authenticated using ((select private.lab12_is_admin()))
  with check ((select private.lab12_is_admin()));
create policy lab12_delete_nodes on public.mediacenter_nodes_lab12
  for delete to authenticated using ((select private.lab12_is_admin()));

commit;
