# Livraison du site CV-EMVORA

Ce document est la liste à suivre le jour de la mise en ligne, dans l'ordre.
Le code est terminé et testé sur la branche `claude/fervent-cannon-u42tyu`.

---

## Étape 0 — Ce qu'il faut avoir sous la main

| Information | Obligatoire pour livrer ? | Où elle va |
|---|---|---|
| **Numéro WhatsApp** (avec indicatif, ex. `+237 6XX XXX XXX`) | **Oui** : sans lui, aucun bouton de commande ne fonctionne | Netlify (étape 2), puis Admin › Réglages |
| **Adresses e-mail des administrateurs** (le propriétaire et sa sœur) | Oui pour l'option B | `make-owner.sql`, puis Admin › Équipe |
| E-mail public, ville, réseaux sociaux | Non (les blocs restent masqués s'ils sont vides) | Admin › Réglages |
| Prix | Non (sans prix, le site affiche *Prix sur demande*) | Admin › Produits |
| Photos : babouches, bijoux, produits ménagers et cosmétiques, produits transformés, services agricoles | Non (les catégories vides affichent un message neutre) | Admin › Produits |
| Accord pour la photo « KIM DECO » et pour la plaque portant un nom réel | **Oui, avant de publier** | Sinon : Admin › Produits › passer ces 2 produits en *Brouillon* |
| Relecture de la page `/confidentialite/` | Recommandé | Code (`confidentialite/index.html`) |

---

## Étape 1 — Fusionner la branche dans `main` (5 min)

1. Ouvrir https://github.com/duvalfeukeu-cpu/victorien-site/compare/main...claude/fervent-cannon-u42tyu
2. Cliquer sur **Create pull request**, puis sur **Merge pull request**.
3. Netlify déploie automatiquement `main` en 2 à 3 minutes. Suivre le déploiement dans Netlify › **Deploys**.

Le fichier `netlify.toml` à la racine indique à Netlify que le site est dans `victorien-shop/` : il n'y a rien à régler à la main.

## Étape 2 — Mettre le numéro WhatsApp (5 min, sans Supabase)

1. Netlify › **Site configuration › Environment variables › Add a variable**
   - Key : `VITE_DEFAULT_WHATSAPP`
   - Value : le numéro, ex. `+237 6XX XXX XXX`
2. Netlify › **Deploys › Trigger deploy › Deploy site**.

Vérifié : avec cette variable, tous les boutons *Commander sur WhatsApp* et *Demander des informations* ouvrent WhatsApp sur ce numéro, avec le nom du produit déjà écrit.

## Étape 3 — Recette sur téléphone (15 min)

Sur le site en ligne, avec un vrai téléphone :

- [ ] L'accueil affiche le logo et « Ensemble pour une vie meilleure ». Le menu mobile s'ouvre et se ferme.
- [ ] *Christine Villa* : les bougies sont en tête et les catégories s'ouvrent.
- [ ] *EMVORA Agrifoods* : gombo, tomates, production de tomates.
- [ ] Une fiche produit : la galerie photo fonctionne, et **Commander sur WhatsApp** ouvre WhatsApp avec le nom du produit.
- [ ] *Tous les produits* : la recherche « gombo » trouve le gombo, et les filtres fonctionnent.
- [ ] *Contact* : le formulaire ouvre WhatsApp avec le message.
- [ ] Une adresse inexistante (`/produit/test`) affiche la page « introuvable ».
- [ ] Partager un lien produit dans WhatsApp : l'aperçu montre la photo et le nom.

## Étape 4 — Choisir le mode de l'administration

### Option A — Livrer sans Supabase (le plus rapide)
Le site public fonctionne entièrement. L'admin `/admin/` fonctionne en **mode démo** :
1. Le propriétaire prépare tout dans l'admin (produits, photos, prix, réglages).
2. Il clique sur **Réglages › Données du mode démo › Exporter mes modifications** et vous envoie le fichier.
3. Vous le publiez :
```bash
cd victorien-shop
npm run import:export -- cv-emvora-catalogue-AAAA-MM-JJ.json
git add -A && git commit -m "Mise à jour du catalogue" && git push
```
En mode démo, il n'y a pas de vrais comptes : chacun travaille dans son propre navigateur.

### Option B — Admin en ligne avec Supabase et plusieurs administrateurs (environ 30 min, recommandé)
Suivre `README.md` › section 4. En résumé :
1. Exécuter `schema.sql`, puis `seed.sql`, puis `make-owner.sql` avec l'e-mail du propriétaire.
2. Dans Supabase › Authentication :
   - laisser **les inscriptions activées** et **la confirmation de l'e-mail activée** ;
   - renseigner **Site URL** et **Redirect URLs** (`https://<site>/admin/`) ;
   - configurer l'envoi d'e-mails (**Emails › SMTP Settings**, ex. Brevo ou Resend) : sans cela, Supabase n'écrit qu'aux membres du compte Supabase.
3. Ajouter `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans Netlify, puis redéployer.
4. Le propriétaire ouvre `/admin/`, clique sur **Première connexion ou mot de passe oublié ?**, ouvre le lien reçu et choisit son mot de passe.
5. Il ajoute sa sœur dans **Équipe** (rôle *Propriétaire* ou *Éditeur*), puis lui envoie les instructions par WhatsApp en un clic. Elle fait sa première connexion de la même façon.

Il n'y a pas de bouton « Créer un compte » : seules les adresses ajoutées dans Équipe peuvent entrer (contrôle fait dans la base de données). Retirer quelqu'un supprime son compte.

À tester une fois en place :
- faire la première connexion des deux comptes ;
- créer un produit avec une photo, le publier, le voir sur le site, puis le supprimer ;
- retirer puis rajouter un compte de test, et vérifier que l'ancien mot de passe est refusé.

**Ne jamais** mettre la clé `service_role` de Supabase dans Netlify ou dans le code.

## Étape 5 — Référencement (10 min, après la mise en ligne)

Tout est détaillé dans [`docs/REFERENCEMENT.md`](REFERENCEMENT.md). En résumé :
1. Google Search Console : ajouter le site, le vérifier (variable Netlify `GOOGLE_SITE_VERIFICATION`, ou DNS une fois le domaine acheté), puis soumettre `https://<adresse-du-site>/sitemap.xml`.
2. Créer la fiche **Google Business Profile** de l'entreprise.
3. Le jour où le nom de domaine est acheté : le déclarer comme domaine principal dans Netlify, relancer un déploiement, mettre à jour Supabase › URL Configuration. Le reste suit tout seul.

---

## Ce qui a été vérifié avant livraison

| Vérification | Résultat |
|---|---|
| Parcours complets (4 appareils, 2 produits par ligne sur téléphone, menu, catalogue, admin, équipe, WhatsApp, redirections, données structurées) | 22/22 |
| Accessibilité WCAG 2.1 AA (toutes les pages et l'admin, mobile et ordinateur) | aucun problème |
| Sécurité de la base (Row Level Security, équipe, inscription sur invitation, dernier propriétaire, compte supprimé au retrait) | 66/66 |
| Connexion admin (pas d'inscription publique, lien e-mail, personne retirée refusée) | 8/8 |
| Mise à jour d'une base existante (ancienne table des administrateurs) | conversion vérifiée |
| Requêtes envoyées à Supabase (équipe, lien de première connexion, session expirée, configuration) | 13/13 |
| Export / import du mode démo | 6/6 |
| Edge Function SEO (Node et Deno) | OK |
| Essai d'injection de code (noms de produits, catégories, réglages) | rien ne s'exécute |
| Lighthouse mobile (accueil, univers, catégorie, produit, catalogue) | SEO 100, accessibilité 100, bonnes pratiques 100, performance 88–98 |
| Anciennes adresses anglaises redirigées (301) | vérifié |

Non testé faute de projet Supabase : la vraie connexion, l'envoi réel des e-mails de confirmation et l'envoi réel de photos (option B).
