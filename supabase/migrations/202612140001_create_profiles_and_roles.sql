create type public.user_role as enum ('admin', 'staff');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  role public.user_role not null default 'staff',
  created_at timestamptz not null default now()
);

-- Plain usernames are stored in auth.users as <username>@cioffis.local (see src/lib/auth.ts).
create function public.username_from_email(email text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(coalesce(email, ''), '@cioffis\.local$', '');
$$;

-- Every new login gets a profile, including ones added in the Supabase dashboard. It always starts
-- as staff: sign-up metadata is chosen by the person signing up, so a role must never be read from it.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username) values (new.id, public.username_from_email(new.email));
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

insert into public.profiles (id, username)
  select id, public.username_from_email(email) from auth.users;

-- Security definer, so policies on profiles can call it without triggering themselves.
create function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select, update (role) on public.profiles to authenticated;
grant all on public.profiles to service_role;

create policy "users can read their own profile, admins all" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));
-- Admins can't change their own role, so one can't accidentally leave the store without an admin.
create policy "admins can change other users' roles" on public.profiles for update to authenticated
  using ((select public.is_admin()) and id <> (select auth.uid()))
  with check ((select public.is_admin()) and id <> (select auth.uid()));
