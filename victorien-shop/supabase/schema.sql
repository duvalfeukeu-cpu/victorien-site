-- =====================================================================
-- CV-EMVORA — Supabase schema
-- Run once in Supabase › SQL Editor (safe to re-run).
--
-- Security model (Row Level Security):
--   * Visitors (anon)            : read published products, categories, settings.
--   * Signed-in non-admins       : same as visitors.
--   * Admins (table admin_users) : owner  -> everything, including the team
--                                  editor -> products only
--   * Accounts can only be created for emails an owner has invited.
--   * Writes are always checked in the database, never only in the browser.
--   * The service_role key is never used by the website.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Administrators and roles
-- An administrator is identified by email. The owner adds an email in the
-- admin (Team page); that person then creates their account on /admin.
-- Only invited emails can create an account (trigger on auth.users below).
-- ---------------------------------------------------------------------
create table if not exists public.admin_users (
  email      text primary key,
  role       text not null default 'editor' check (role in ('owner', 'editor')),
  invited_by text,
  created_at timestamptz not null default now()
);

-- Upgrade from the first version (admin_users keyed by user_id).
do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'admin_users' and column_name = 'user_id') then
    alter table public.admin_users add column if not exists email text;
    alter table public.admin_users add column if not exists invited_by text;
    update public.admin_users a set email = lower(u.email) from auth.users u where u.id = a.user_id;
    delete from public.admin_users where email is null;
    drop policy if exists "admin_users: read own" on public.admin_users;
    alter table public.admin_users drop constraint if exists admin_users_pkey;
    alter table public.admin_users drop column user_id;
    alter table public.admin_users add primary key (email);
  end if;
end $$;

alter table public.admin_users drop constraint if exists admin_users_email_format;
alter table public.admin_users add constraint admin_users_email_format
  check (email = lower(email) and email ~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$');

-- Email of the signed-in user, only once their address is confirmed.
create or replace function public.current_admin_email()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null;
$$;

-- SECURITY DEFINER so policies can read admin_users without recursion.
create or replace function public.admin_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.admin_users where email = public.current_admin_email();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where email = public.current_admin_email());
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admin_users where email = public.current_admin_email() and role = 'owner');
$$;

-- Normalise the email and remember who added the administrator.
create or replace function public.admin_users_before()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.email := lower(trim(new.email));
  -- An administrator's email never changes: remove the person and add the new address instead.
  if tg_op = 'UPDATE' and new.email is distinct from old.email then
    raise exception 'The email of an administrator cannot be changed.' using errcode = 'P0001', hint = 'email_locked';
  end if;
  if tg_op = 'INSERT' then
    new.invited_by := coalesce(public.current_admin_email(), new.invited_by);
  end if;
  return new;
end $$;
drop trigger if exists admin_users_before on public.admin_users;
create trigger admin_users_before before insert or update on public.admin_users
  for each row execute function public.admin_users_before();

-- There must always be at least one owner (nobody can lock the site out).
create or replace function public.admin_users_keep_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.admin_users where role = 'owner') then
    raise exception 'At least one owner is required.' using errcode = 'P0001', hint = 'last_owner';
  end if;
  return null;
end $$;
drop trigger if exists admin_users_keep_owner on public.admin_users;
create trigger admin_users_keep_owner after update or delete on public.admin_users
  for each statement execute function public.admin_users_keep_owner();

-- A person removed from the team loses their login account at once: even the right password
-- no longer works. (If they are added again later, they use the "first sign-in" link again.)
-- If the account cannot be deleted for any reason, access is still refused by is_admin()/RLS.
create or replace function public.admin_users_revoke_account()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  begin
    delete from auth.users where lower(email) = old.email;
  exception when others then
    raise warning 'Could not delete the login account of %: %', old.email, sqlerrm;
  end;
  return null;
end $$;
drop trigger if exists admin_users_revoke_account on public.admin_users;
create trigger admin_users_revoke_account after delete on public.admin_users
  for each row execute function public.admin_users_revoke_account();

-- Only invited emails can create an account (sign-up stays closed to everyone else).
create or replace function public.only_invited_signups()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.admin_users where email = lower(trim(new.email))) then
    raise exception 'This email address has not been invited.' using errcode = 'P0001', hint = 'not_invited';
  end if;
  return new;
end $$;
drop trigger if exists only_invited_signups on auth.users;
create trigger only_invited_signups before insert on auth.users
  for each row execute function public.only_invited_signups();

-- Team list for the owner: who is invited, who has an active account.
create or replace function public.admin_team()
returns table (email text, role text, invited_by text, created_at timestamptz, status text, is_you boolean)
language sql
stable
security definer
set search_path = public
as $$
  select a.email, a.role, a.invited_by, a.created_at,
         case when u.email_confirmed_at is not null then 'active'
              when u.id is not null then 'unconfirmed'
              else 'invited' end,
         a.email = public.current_admin_email()
  from public.admin_users a
  left join auth.users u on lower(u.email) = a.email
  where public.is_owner()
  order by (a.role = 'owner') desc, a.created_at;
$$;

-- Sign-in without e-mail: the login page first asks whether an address is in the team.
-- 'none'        not added by an owner: no access
-- 'invited'     added, no account yet: the person creates their password (sign-up, allowed by only_invited_signups)
-- 'unconfirmed' account from an older e-mail confirmation flow, never confirmed: an owner resets it
-- 'active'      account ready: the person types their password
-- It tells anyone whether an address belongs to the team (needed for this sign-in flow), nothing more.
create or replace function public.admin_account_status(p_email text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when not exists (select 1 from public.admin_users a where a.email = lower(trim(p_email))) then 'none'
    when not exists (select 1 from auth.users u where lower(u.email) = lower(trim(p_email))) then 'invited'
    when exists (select 1 from auth.users u where lower(u.email) = lower(trim(p_email)) and u.email_confirmed_at is null) then 'unconfirmed'
    else 'active'
  end;
$$;

-- Forgotten password, without e-mail: an owner deletes the member's login account (they stay in the
-- team). At their next visit the member creates a new password, as on their first sign-in.
create or replace function public.admin_reset_account(p_email text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare target text := lower(trim(p_email));
begin
  if not public.is_owner() then
    raise exception 'Only an owner can reset a password.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.admin_users where email = target) then
    raise exception 'This email is not in the team.' using errcode = 'P0001', hint = 'not_in_team';
  end if;
  if target = public.current_admin_email() then
    raise exception 'Use "Changer mon mot de passe" for your own account.' using errcode = 'P0001', hint = 'own_account';
  end if;
  delete from auth.users where lower(email) = target;
end $$;

revoke all on function public.admin_role() from public;
revoke all on function public.is_admin() from public;
revoke all on function public.is_owner() from public;
revoke all on function public.current_admin_email() from public;
revoke all on function public.admin_team() from public;
grant execute on function public.admin_role(), public.is_admin(), public.is_owner(), public.current_admin_email() to anon, authenticated;
grant execute on function public.admin_team() to authenticated;
revoke all on function public.admin_account_status(text) from public;
revoke all on function public.admin_reset_account(text) from public;
grant execute on function public.admin_account_status(text) to anon, authenticated;
grant execute on function public.admin_reset_account(text) to authenticated;

-- ---------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(btrim(name)) between 1 and 80),
  slug        text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  branch      text not null check (branch in ('lifestyle', 'agriculture')),
  description text,
  cover_image text,
  is_service  boolean not null default false,
  sort_order  integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- target of the composite foreign key below
  unique (id, branch)
);

drop trigger if exists categories_touch on public.categories;
create trigger categories_touch before update on public.categories
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Products
-- ---------------------------------------------------------------------
create table if not exists public.products (
  id           uuid primary key default gen_random_uuid(),
  name         text not null check (length(btrim(name)) between 1 and 120),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description  text,
  price        numeric(12, 2) check (price is null or price >= 0),   -- null = "Contact for Price"
  currency     text not null default 'XAF' check (currency ~ '^[A-Z]{3}$'),
  main_image   text,
  images       text[] not null default '{}',                        -- additional images
  category_id  uuid not null,
  branch       text not null check (branch in ('lifestyle', 'agriculture')),
  availability text not null default 'available'
               check (availability in ('available', 'made_to_order', 'seasonal', 'unavailable')),
  featured     boolean not null default false,
  status       text not null default 'draft' check (status in ('draft', 'published')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  -- A product's branch must match its category's branch.
  -- ON DELETE RESTRICT: a category that still has products cannot be deleted.
  -- ON UPDATE CASCADE : moving a category to the other branch moves its products.
  constraint products_category_branch_fk
    foreign key (category_id, branch) references public.categories (id, branch)
    on update cascade on delete restrict
);

create index if not exists products_status_idx on public.products (status);
create index if not exists products_category_idx on public.products (category_id);
create index if not exists products_branch_idx on public.products (branch);

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Settings (single row, id = 1)
-- ---------------------------------------------------------------------
create table if not exists public.settings (
  id              smallint primary key default 1 check (id = 1),
  business_name   text not null default 'CV-EMVORA',
  whatsapp_number text not null default '' check (whatsapp_number ~ '^[0-9 +()-]*$'),
  email           text not null default '',
  phone           text not null default '',
  location        text not null default '',
  currency        text not null default 'XAF' check (currency ~ '^[A-Z]{3}$'),
  facebook_url    text not null default '' check (facebook_url = '' or facebook_url ~ '^https://'),
  instagram_url   text not null default '' check (instagram_url = '' or instagram_url ~ '^https://'),
  tiktok_url      text not null default '' check (tiktok_url = '' or tiktok_url ~ '^https://'),
  contact_note    text not null default '',
  updated_at      timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict (id) do nothing;

drop trigger if exists settings_touch on public.settings;
create trigger settings_touch before update on public.settings
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------
alter table public.admin_users enable row level security;
alter table public.categories  enable row level security;
alter table public.products    enable row level security;
alter table public.settings    enable row level security;

-- admin_users: a user can see their own row; only owners manage the list.
drop policy if exists "admin_users: read own" on public.admin_users;
create policy "admin_users: read own" on public.admin_users
  for select to authenticated using (email = public.current_admin_email() or public.is_owner());
drop policy if exists "admin_users: owner manages" on public.admin_users;
create policy "admin_users: owner manages" on public.admin_users
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- categories: public read; owner writes.
drop policy if exists "categories: public read" on public.categories;
create policy "categories: public read" on public.categories
  for select to anon, authenticated using (true);
drop policy if exists "categories: owner insert" on public.categories;
create policy "categories: owner insert" on public.categories
  for insert to authenticated with check (public.is_owner());
drop policy if exists "categories: owner update" on public.categories;
create policy "categories: owner update" on public.categories
  for update to authenticated using (public.is_owner()) with check (public.is_owner());
drop policy if exists "categories: owner delete" on public.categories;
create policy "categories: owner delete" on public.categories
  for delete to authenticated using (public.is_owner());

-- products: visitors read published rows only; admins read and write everything.
drop policy if exists "products: public read published" on public.products;
create policy "products: public read published" on public.products
  for select to anon, authenticated using (status = 'published' or public.is_admin());
drop policy if exists "products: admin insert" on public.products;
create policy "products: admin insert" on public.products
  for insert to authenticated with check (public.is_admin());
drop policy if exists "products: admin update" on public.products;
create policy "products: admin update" on public.products
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "products: admin delete" on public.products;
create policy "products: admin delete" on public.products
  for delete to authenticated using (public.is_admin());

-- settings: public read (public contact information); owner updates.
drop policy if exists "settings: public read" on public.settings;
create policy "settings: public read" on public.settings
  for select to anon, authenticated using (true);
drop policy if exists "settings: owner update" on public.settings;
create policy "settings: owner update" on public.settings
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

-- Table privileges (RLS still applies on top of these).
grant usage on schema public to anon, authenticated;
grant select on public.categories, public.products, public.settings to anon, authenticated;
grant insert, update, delete on public.categories, public.products to authenticated;
grant update on public.settings to authenticated;
grant select, insert, update, delete on public.admin_users to authenticated;
revoke insert, update, delete on public.categories, public.products, public.settings, public.admin_users from anon;

-- ---------------------------------------------------------------------
-- Storage: public bucket for product images; only admins upload/delete.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 5242880, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = true,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "product-images: public read" on storage.objects;
create policy "product-images: public read" on storage.objects
  for select to anon, authenticated using (bucket_id = 'product-images');
drop policy if exists "product-images: admin insert" on storage.objects;
create policy "product-images: admin insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "product-images: admin update" on storage.objects;
create policy "product-images: admin update" on storage.objects
  for update to authenticated using (bucket_id = 'product-images' and public.is_admin());
drop policy if exists "product-images: admin delete" on storage.objects;
create policy "product-images: admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'product-images' and public.is_admin());

-- Tell the Supabase API about new or changed functions right away
-- (otherwise: "Could not find the function … in the schema cache").
notify pgrst, 'reload schema';
