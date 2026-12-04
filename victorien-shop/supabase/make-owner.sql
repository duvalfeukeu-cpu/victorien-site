-- Give administrator rights to an account created in Supabase › Authentication › Users.
-- 1. Replace the email below with the administrator's email.
-- 2. Run this in Supabase › SQL Editor.
-- Role 'owner' manages everything; role 'editor' manages products only.
insert into public.admin_users (user_id, role)
select id, 'owner' from auth.users where email = 'REPLACE_WITH_ADMIN_EMAIL'
on conflict (user_id) do update set role = excluded.role;

-- Check:
-- select u.email, a.role from public.admin_users a join auth.users u on u.id = a.user_id;
