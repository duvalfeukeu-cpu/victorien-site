-- One-off update for a Supabase project installed with the first version
-- (VICTORIEN, English catalogue). Run AFTER the new schema.sql.
-- It renames the starter categories and products to the CV-EMVORA French
-- catalogue and adds the two new categories. A category or product that was
-- already edited in the admin (its slug changed) is left untouched.
-- Safe to re-run: once updated, rows no longer match and nothing changes.

-- Starter categories (only rows still carrying their original slug)
update public.categories set name = 'Bougies parfumées', slug = 'bougies-parfumees', description = 'Bougies parfumées, collections de bougies et coffrets cadeaux.', sort_order = 1 where id = 'c0000000-0000-4000-8000-000000000001' and slug = 'scented-candles';
update public.categories set name = 'Créations en résine', slug = 'creations-en-resine', description = 'Cadres photo, carnets, porte-clés et pièces décoratives en résine, personnalisés.', sort_order = 2 where id = 'c0000000-0000-4000-8000-000000000002' and slug = 'resin-creations';
update public.categories set name = 'Décoration intérieure', slug = 'decoration-interieure', description = 'Vases, objets et accessoires décoratifs pour la maison.', sort_order = 3 where id = 'c0000000-0000-4000-8000-000000000003' and slug = 'home-decor';
update public.categories set name = 'Mode & accessoires', slug = 'mode-accessoires', description = 'Babouches, bijoux et accessoires de mode.', sort_order = 4 where id = 'c0000000-0000-4000-8000-000000000004' and slug = 'fashion-accessories';
update public.categories set name = 'Produits frais', slug = 'produits-frais', description = 'Gombo, tomates et autres légumes de nos champs.', sort_order = 1 where id = 'c0000000-0000-4000-8000-000000000005' and slug = 'fresh-produce';
update public.categories set name = 'Production agricole', slug = 'production-agricole', description = 'Nos cultures, nos champs, nos récoltes et notre production.', sort_order = 2 where id = 'c0000000-0000-4000-8000-000000000006' and slug = 'farm-production';
update public.categories set name = 'Services agricoles', slug = 'services-agricoles', description = 'Les services agricoles proposés par EMVORA Agrifoods. Contactez-nous pour parler de votre besoin.', sort_order = 3 where id = 'c0000000-0000-4000-8000-000000000007' and slug = 'agricultural-services';

-- New categories from the logo (empty: no invented products)
insert into public.categories (id, name, slug, branch, description, cover_image, is_service, sort_order) values ('c0000000-0000-4000-8000-000000000008', 'Produits ménagers & cosmétiques', 'produits-menagers-cosmetiques', 'lifestyle', 'Produits ménagers et cosmétiques Christine Villa.', null, false, 5) on conflict (id) do nothing;
insert into public.categories (id, name, slug, branch, description, cover_image, is_service, sort_order) values ('c0000000-0000-4000-8000-000000000009', 'Transformation agroalimentaire', 'transformation-agroalimentaire', 'agriculture', 'Produits agricoles transformés par EMVORA Agrifoods.', null, false, 4) on conflict (id) do nothing;

-- Starter products (only rows still carrying their original slug; prices, photos and status are kept)
update public.products set name = 'Bougie bulle rose', slug = 'bougie-bulle-rose', description = 'Une bougie en forme de bulles, rose tendre, emballée dans du papier cristal avec un ruban rose et une étiquette « Thank you! ».

Un joli cadeau ou souvenir pour les mariages, anniversaires et fêtes. Demandez-nous les parfums, couleurs et quantités disponibles.' where id = '10000000-0000-4000-8000-000000000001' and slug = 'pink-bubble-candle';
update public.products set name = 'Carnet personnalisé en résine', slug = 'carnet-personnalise-en-resine', description = 'Un carnet à anneaux avec une couverture en résine faite main, personnalisée au prénom de votre choix. Présenté avec un stylo et un porte-clés en résine assortis.

Couleurs, paillettes et finitions sont personnalisables. Indiquez-nous le prénom et les couleurs souhaités.' where id = '10000000-0000-4000-8000-000000000002' and slug = 'personalized-resin-notebook-set';
update public.products set name = 'Cadre photo cœur en résine', slug = 'cadre-photo-coeur-en-resine', description = 'Un cadre en résine en forme de cœur qui accueille votre photo, décoré de paillettes dorées, d''un pendentif prénom et d''un message personnel sur le socle.

Un cadeau plein d''émotion pour les anniversaires et les moments importants.' where id = '10000000-0000-4000-8000-000000000003' and slug = 'heart-photo-frame-resin';
update public.products set name = 'Horloge murale en résine — noir & argent', slug = 'horloge-murale-en-resine-noir-argent', description = 'Une horloge murale ronde en résine marbrée noire et blanche, avec des reflets argentés façon géode et des chiffres métallisés.' where id = '10000000-0000-4000-8000-000000000004' and slug = 'resin-wall-clock-black-silver';
update public.products set name = 'Porte-clés initiale personnalisé', slug = 'porte-cles-initiale-personnalise', description = 'Un porte-clés lettre en résine, personnalisé avec des prénoms, des paillettes et un pompon.

Choisissez votre initiale, les couleurs et les prénoms à écrire.' where id = '10000000-0000-4000-8000-000000000005' and slug = 'personalized-initial-keychain';
update public.products set name = 'Plaque de diplôme personnalisée', slug = 'plaque-de-diplome-personnalisee', description = 'Une plaque transparente sur socle noir, personnalisée avec le nom du diplômé, son diplôme, son école et une illustration. Un souvenir pour le jour de la remise des diplômes.' where id = '10000000-0000-4000-8000-000000000006' and slug = 'personalized-graduation-plaque';
update public.products set name = 'Vases anneaux — orange & noir', slug = 'vases-anneaux-orange-noir', description = 'Des vases sculpturaux en forme d''anneau, à la finition striée, en orange et en noir. Présentés ici avec de l''herbe de la pampa.' where id = '10000000-0000-4000-8000-000000000007' and slug = 'ring-vases-orange-black';
update public.products set name = 'Vases bouteilles — bois & blanc', slug = 'vases-bouteilles-bois-blanc', description = 'Des vases bouteilles minimalistes aux tons bois naturel et blanc mat, présentés ici avec des fleurs séchées.' where id = '10000000-0000-4000-8000-000000000008' and slug = 'bottle-vases-wood-white';
update public.products set name = 'Gombo frais', slug = 'gombo-frais', description = 'Du gombo fraîchement récolté dans nos champs, mis en sacs à la récolte.

Contactez-nous pour les quantités, les prix et la disponibilité.' where id = '10000000-0000-4000-8000-000000000009' and slug = 'fresh-okra';
update public.products set name = 'Tomates fraîches', slug = 'tomates-fraiches', description = 'Des tomates mûres cueillies sur nos parcelles de tomates tuteurées.

Contactez-nous pour les quantités, les prix et la disponibilité.' where id = '10000000-0000-4000-8000-000000000010' and slug = 'fresh-tomatoes';
update public.products set name = 'Production de tomates', slug = 'production-de-tomates', description = 'Nos tomates sont cultivées en rangs tuteurés, du jeune plant à la récolte.

Écrivez-nous pour en savoir plus sur notre production.' where id = '10000000-0000-4000-8000-000000000011' and slug = 'tomato-production';

-- Business name (only if it is still the old one)
update public.settings set business_name = 'CV-EMVORA' where id = 1 and business_name = 'VICTORIEN';

-- Check:
-- select name, slug from public.categories order by branch, sort_order;
