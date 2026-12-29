-- One-off update: the brand "Christine Villa" becomes "Villa Christine".
-- Run once in Supabase > SQL Editor (safe to run again: it only changes text that still says "Christine Villa").
-- Only the brand name is replaced; everything else written in the admin is kept.
update public.categories
   set name = replace(name, 'Christine Villa', 'Villa Christine'),
       description = replace(description, 'Christine Villa', 'Villa Christine')
 where name like '%Christine Villa%' or description like '%Christine Villa%';

update public.products
   set name = replace(name, 'Christine Villa', 'Villa Christine'),
       description = replace(description, 'Christine Villa', 'Villa Christine')
 where name like '%Christine Villa%' or description like '%Christine Villa%';

update public.settings
   set contact_note = replace(contact_note, 'Christine Villa', 'Villa Christine')
 where contact_note like '%Christine Villa%';
