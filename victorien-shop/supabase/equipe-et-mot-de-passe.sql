-- ===========================================================================
-- Équipe et mot de passe oublié — à exécuter dans Supabase › SQL Editor
-- ===========================================================================
-- 1. QUI A ACCÈS À L'ADMINISTRATION ?
--    Sélectionnez seulement cette requête et cliquez sur « Run ».
select a.email                                   as adresse,
       case a.role when 'owner' then 'Propriétaire' else 'Éditeur' end as role,
       case when u.id is null then 'Mot de passe pas encore créé'
            when u.email_confirmed_at is null then 'À réinitialiser (étape 2)'
            else 'Compte actif' end              as etat,
       u.last_sign_in_at                         as derniere_connexion,
       a.created_at                              as ajoute_le
from public.admin_users a
left join auth.users u on lower(u.email) = a.email
order by a.role desc, a.created_at;

-- 2. J'AI OUBLIÉ MON MOT DE PASSE (et personne d'autre ne peut le réinitialiser dans Équipe)
--    Remplacez l'adresse, sélectionnez seulement ces lignes et cliquez sur « Run ».
--    Votre ancien mot de passe ne marchera plus ; vous restez dans l'équipe avec le même rôle.
--    Ensuite : ouvrez /admin/, tapez votre adresse, « Continuer », choisissez un nouveau mot de passe.
-- delete from auth.users where lower(email) = lower('VOTRE-ADRESSE@exemple.com');
