-- Make the first administrator (owner) of the site. Run once.
-- 1. Replace the email below with the owner's email.
-- 2. Run this in Supabase > SQL Editor.
-- 3. The owner then opens /admin/, types this email, "Continuer", and chooses a password (no e-mail is sent).
-- Other administrators are then added from the admin itself (page Équipe).
-- Role 'owner' manages everything (catalogue, settings, team);
-- role 'editor' manages products only.
insert into public.admin_users (email, role)
values (lower('REPLACE_WITH_ADMIN_EMAIL'), 'owner')
on conflict (email) do update set role = excluded.role;

-- Check:
-- select email, role, invited_by from public.admin_users;
