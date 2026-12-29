-- RLS test suite. Run by scripts/test-rls.sh on a throwaway database:
-- supabase-stub.sql -> ../schema.sql -> ../seed.sql -> this file.
\set ON_ERROR_STOP on
\set QUIET on

create schema tst;
grant usage on schema tst to anon, authenticated;

-- Runs a statement as the current role and checks the affected row count.
create function tst.expect_rows(stmt text, expected int, label text) returns void language plpgsql as $$
declare n int;
begin
  execute stmt;
  get diagnostics n = row_count;
  if n <> expected then raise exception 'FAIL: % (expected % rows, got %)', label, expected, n; end if;
  raise notice 'ok - %', label;
end $$;

-- Checks that a statement is refused; optional SQLSTATE.
create function tst.expect_error(stmt text, label text, state text default null) returns void language plpgsql as $$
begin
  begin
    execute stmt;
  exception when others then
    if state is not null and sqlstate <> state then
      raise exception 'FAIL: % (expected SQLSTATE %, got % %)', label, state, sqlstate, sqlerrm;
    end if;
    raise notice 'ok - % (refused: %)', label, sqlstate;
    return;
  end;
  raise exception 'FAIL: % (statement was allowed)', label;
end $$;

create function tst.expect_value(query text, expected bigint, label text) returns void language plpgsql as $$
declare v bigint;
begin
  execute query into v;
  if v is distinct from expected then raise exception 'FAIL: % (expected %, got %)', label, expected, v; end if;
  raise notice 'ok - %', label;
end $$;
grant execute on all functions in schema tst to anon, authenticated;

-- Fixtures -------------------------------------------------------------
insert into public.admin_users (email, role) values
  ('Owner@Test.local', 'owner'),
  ('editor@test.local', 'editor');
select tst.expect_value($$select count(*) from public.admin_users where email = 'owner@test.local'$$, 1, 'admin emails are stored in lower case');
insert into auth.users (id, email, email_confirmed_at) values
  ('00000000-0000-0000-0000-00000000000a', 'owner@test.local', now()),
  ('00000000-0000-0000-0000-00000000000b', 'editor@test.local', now());
-- Sign-up is closed to emails nobody invited.
select tst.expect_error($$insert into auth.users (email) values ('stranger@test.local')$$, 'an email that was not invited cannot sign up', 'P0001');
-- (the stranger fixture bypasses that check on purpose)
alter table auth.users disable trigger only_invited_signups;
insert into auth.users (id, email, email_confirmed_at) values ('00000000-0000-0000-0000-00000000000c', 'stranger@test.local', now());
alter table auth.users enable trigger only_invited_signups;
insert into public.products (name, slug, category_id, branch, status)
values ('Secret draft', 'secret-draft', 'c0000000-0000-4000-8000-000000000001', 'lifestyle', 'draft');

-- Visitor (anon) -------------------------------------------------------
set role anon;
set request.jwt.claim.sub = '';
select tst.expect_value($$select count(*) from public.products$$, 11, 'anon sees the 11 published products');
select tst.expect_value($$select count(*) from public.products where status = 'draft'$$, 0, 'anon cannot see drafts');
select tst.expect_value($$select count(*) from public.categories$$, 9, 'anon reads categories');
select tst.expect_value($$select count(*) from public.settings$$, 1, 'anon reads public settings');
select tst.expect_error($$insert into public.products (name, slug, category_id, branch) values ('x','x','c0000000-0000-4000-8000-000000000001','lifestyle')$$, 'anon cannot insert products', '42501');
select tst.expect_error($$update public.products set price = 1$$, 'anon cannot update products', '42501');
select tst.expect_error($$delete from public.products$$, 'anon cannot delete products', '42501');
select tst.expect_error($$update public.settings set whatsapp_number = '123'$$, 'anon cannot change settings', '42501');
select tst.expect_error($$delete from public.categories$$, 'anon cannot delete categories', '42501');
select tst.expect_error($$insert into public.admin_users (email, role) values ('anon@test.local', 'owner')$$, 'anon cannot create admins', '42501');
select tst.expect_value($$select count(*) from storage.objects$$, 0, 'anon can read the storage bucket');
select tst.expect_error($$insert into storage.objects (bucket_id, name) values ('product-images', 'hack.webp')$$, 'anon cannot upload images', '42501');
reset role;

-- Signed-in user who is NOT an admin -----------------------------------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000c';
select tst.expect_value($$select count(*) from public.products where status = 'draft'$$, 0, 'non-admin cannot see drafts');
select tst.expect_error($$insert into public.products (name, slug, category_id, branch) values ('x','x','c0000000-0000-4000-8000-000000000001','lifestyle')$$, 'non-admin cannot insert products', '42501');
select tst.expect_rows($$update public.products set price = 1$$, 0, 'non-admin updates no product');
select tst.expect_rows($$delete from public.products$$, 0, 'non-admin deletes no product');
select tst.expect_rows($$update public.settings set whatsapp_number = '123'$$, 0, 'non-admin cannot change settings');
select tst.expect_error($$insert into public.admin_users (email, role) values ('stranger@test.local', 'owner')$$, 'non-admin cannot make themselves admin', '42501');
select tst.expect_value($$select count(*) from public.admin_users$$, 0, 'non-admin cannot list admins');
select tst.expect_value($$select count(*) from public.admin_team()$$, 0, 'non-admin gets an empty team list');
select tst.expect_error($$insert into storage.objects (bucket_id, name) values ('product-images', 'x.webp')$$, 'non-admin cannot upload images', '42501');
reset role;

-- Editor ------------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select tst.expect_value($$select count(*) from public.products$$, 12, 'editor sees drafts too');
select tst.expect_rows($$insert into public.products (name, slug, category_id, branch, status) values ('Editor item','editor-item','c0000000-0000-4000-8000-000000000003','lifestyle','published')$$, 1, 'editor adds a product');
select tst.expect_rows($$update public.products set price = 5000, featured = true where slug = 'editor-item'$$, 1, 'editor edits a product');
select tst.expect_rows($$delete from public.products where slug = 'editor-item'$$, 1, 'editor deletes a product');
select tst.expect_rows($$insert into storage.objects (bucket_id, name) values ('product-images', 'products/a.webp')$$, 1, 'editor uploads an image');
select tst.expect_error($$insert into public.categories (name, slug, branch) values ('X','x','lifestyle')$$, 'editor cannot add categories', '42501');
select tst.expect_rows($$delete from public.categories where slug = 'mode-accessoires'$$, 0, 'editor cannot delete categories');
select tst.expect_rows($$update public.settings set whatsapp_number = '123'$$, 0, 'editor cannot change settings');
select tst.expect_rows($$update public.admin_users set role = 'owner' where email = public.current_admin_email()$$, 0, 'editor cannot promote themselves');
select tst.expect_value($$select count(*) from public.admin_users$$, 1, 'editor only sees their own admin row');
select tst.expect_error($$insert into public.admin_users (email, role) values ('friend@test.local', 'editor')$$, 'editor cannot invite administrators', '42501');
select tst.expect_value($$select count(*) from public.admin_team()$$, 0, 'editor cannot list the team');
reset role;
select tst.expect_value($$select count(*) from public.admin_users where role = 'owner'$$, 1, 'still exactly one owner');

-- Owner -----------------------------------------------------------------
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select tst.expect_rows($$update public.settings set whatsapp_number = '+237 600 000 000', email = 'hello@example.com'$$, 1, 'owner updates settings');
select tst.expect_rows($$insert into public.categories (name, slug, branch) values ('Babouches','babouches','lifestyle')$$, 1, 'owner adds a category');
select tst.expect_rows($$update public.categories set description = 'Babouches faites main.' where slug = 'babouches'$$, 1, 'owner edits a category');
select tst.expect_rows($$delete from public.categories where slug = 'babouches'$$, 1, 'owner deletes an empty category');
select tst.expect_error($$delete from public.categories where slug = 'creations-en-resine'$$, 'a category with products cannot be deleted', '23503');
-- Data integrity
select tst.expect_error($$insert into public.products (name, slug, category_id, branch) values ('Wrong','wrong-branch','c0000000-0000-4000-8000-000000000005','lifestyle')$$, 'product branch must match its category', '23503');
select tst.expect_error($$insert into public.products (name, slug, category_id, branch, price) values ('Neg','neg','c0000000-0000-4000-8000-000000000001','lifestyle',-5)$$, 'negative prices are refused', '23514');
select tst.expect_error($$insert into public.products (name, slug, category_id, branch) values ('Bad','Bad Slug!','c0000000-0000-4000-8000-000000000001','lifestyle')$$, 'invalid slugs are refused', '23514');
select tst.expect_error($$insert into public.products (name, slug, category_id, branch) values ('Dup','gombo-frais','c0000000-0000-4000-8000-000000000005','agriculture')$$, 'duplicate slugs are refused', '23505');
select tst.expect_error($$update public.settings set facebook_url = 'javascript:alert(1)'$$, 'social links must be https', '23514');
select tst.expect_rows($$update public.categories set branch = 'agriculture' where slug = 'decoration-interieure'$$, 1, 'owner moves a category to the other branch');
select tst.expect_value($$select count(*) from public.products where category_id = 'c0000000-0000-4000-8000-000000000003' and branch <> 'agriculture'$$, 0, 'its products follow (cascade)');
-- Team management (owner)
select tst.expect_rows($$insert into public.admin_users (email, role) values ('  Sister@Test.local ', 'owner')$$, 1, 'owner invites a second owner');
select tst.expect_value($$select count(*) from public.admin_users where email = 'sister@test.local' and invited_by = 'owner@test.local'$$, 1, 'the invitation is normalised and records who invited');
select tst.expect_value($$select count(*) from public.admin_team() where status = 'invited'$$, 1, 'the team list shows the pending invitation');
select tst.expect_value($$select count(*) from public.admin_team() where is_you$$, 1, 'the team list marks the current user');
select tst.expect_error($$insert into public.admin_users (email, role) values ('not-an-email', 'editor')$$, 'invalid emails are refused', '23514');
select tst.expect_error($$insert into public.admin_users (email, role) values ('x@test.local', 'superuser')$$, 'unknown roles are refused', '23514');
reset role;
-- The invited person signs up, then confirms their email.
insert into auth.users (id, email) values ('00000000-0000-0000-0000-00000000000d', 'sister@test.local');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
select tst.expect_value($$select count(*) from public.products where status = 'draft'$$, 0, 'an unconfirmed account has no admin rights');
reset role;
update auth.users set email_confirmed_at = now() where id = '00000000-0000-0000-0000-00000000000d';
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
select tst.expect_value($$select count(*) from public.products where status = 'draft'$$, 1, 'once confirmed, the invited owner sees drafts');
select tst.expect_rows($$update public.admin_users set role = 'editor' where email = 'editor@test.local'$$, 1, 'second owner manages the team');
select tst.expect_error($$update public.admin_users set email = 'other@test.local' where email = 'editor@test.local'$$, 'an administrator''s email cannot be changed', 'P0001');
select tst.expect_rows($$delete from public.admin_users where email = 'owner@test.local'$$, 1, 'an owner can remove another owner');
select tst.expect_value($$select count(*) from public.admin_team() where email = 'owner@test.local'$$, 0, 'the removed owner left the team list');
select tst.expect_error($$delete from public.admin_users where email = 'sister@test.local'$$, 'the last owner cannot be removed', 'P0001');
reset role;
select tst.expect_value($$select count(*) from auth.users where id = '00000000-0000-0000-0000-00000000000a'$$, 0, 'removing someone deletes their login account (the right password no longer works)');
select tst.expect_value($$select count(*) from auth.users where email = 'sister@test.local'$$, 1, 'a refused removal keeps the account');
select tst.expect_error($$insert into auth.users (email) values ('owner@test.local')$$, 'a removed person cannot create a new account', 'P0001');
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
select tst.expect_error($$update public.admin_users set role = 'editor' where email = 'sister@test.local'$$, 'the last owner cannot be demoted', 'P0001');
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000a';
select tst.expect_rows($$update public.settings set whatsapp_number = '1'$$, 0, 'a removed administrator loses access at once');
reset role;

-- Sign-in without e-mail: account status and password reset by an owner
set role anon;
select tst.expect_value($$select count(*) from (select public.admin_account_status('nobody@test.local') s) x where s = 'none'$$, 1, 'status: an address outside the team is refused');
select tst.expect_value($$select count(*) from (select public.admin_account_status(' Editor@Test.local ') s) x where s = 'active'$$, 1, 'status: a member with an account types their password');
reset role;
insert into public.admin_users (email, role) values ('newcomer@test.local', 'editor');
set role anon;
select tst.expect_value($$select count(*) from (select public.admin_account_status('newcomer@test.local') s) x where s = 'invited'$$, 1, 'status: a new member creates their password');
select tst.expect_error($$select public.admin_reset_account('editor@test.local')$$, 'a visitor cannot reset a password', '42501');
reset role;
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000ee', 'newcomer@test.local');
set role anon;
select tst.expect_value($$select count(*) from (select public.admin_account_status('newcomer@test.local') s) x where s = 'unconfirmed'$$, 1, 'status: an unconfirmed old account is reported');
reset role;
set role authenticated;
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000b';
select tst.expect_error($$select public.admin_reset_account('newcomer@test.local')$$, 'an editor cannot reset a password', '42501');
set request.jwt.claim.sub = '00000000-0000-0000-0000-00000000000d';
select tst.expect_error($$select public.admin_reset_account('sister@test.local')$$, 'an owner resets their own password from their account, not here', 'P0001');
select tst.expect_error($$select public.admin_reset_account('stranger@test.local')$$, 'only team members can be reset', 'P0001');
select public.admin_reset_account('Editor@Test.local');
reset role;
select tst.expect_value($$select count(*) from auth.users where email = 'editor@test.local'$$, 0, 'owner reset: the old password no longer works (account deleted)');
select tst.expect_value($$select count(*) from public.admin_users where email = 'editor@test.local'$$, 1, 'owner reset: the person stays in the team');
select tst.expect_value($$select count(*) from (select public.admin_account_status('editor@test.local') s) x where s = 'invited'$$, 1, 'owner reset: they create a new password at their next visit');

\o
\echo 'All RLS tests passed.'
