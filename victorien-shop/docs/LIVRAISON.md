# Livraison du site VICTORIEN

Ce document est la liste à suivre le jour de la mise en ligne, dans l'ordre.
Le code est terminé et testé sur la branche `claude/fervent-cannon-u42tyu`.

---

## Étape 0 — Ce qu'il faut avoir sous la main (à demander à Victorien)

| Information | Obligatoire pour livrer ? | Où elle va |
|---|---|---|
| **Numéro WhatsApp** (avec indicatif, ex. `+237 6XX XXX XXX`) | **Oui** : sans lui, aucun bouton de commande ne fonctionne | Netlify (étape 2) puis Admin › Settings |
| E-mail, ville, réseaux sociaux | Non (les blocs restent masqués s'ils sont vides) | Admin › Settings |
| Prix | Non (sans prix, le site affiche *Contact for Price*) | Admin › Products |
| Photos babouches, bijoux, services agricoles | Non (les catégories vides affichent un message propre) | Admin › Products |
| Accord pour la photo « KIM DECO » et la plaque avec un nom réel | **Oui, avant de publier** | Sinon : Admin › Products › passer ces 2 produits en *Draft* |
| Relecture de la page `/privacy/` | Recommandé | Code (`privacy/index.html`) |

---

## Étape 1 — Fusionner la branche dans `main` (5 min)

1. Ouvrir https://github.com/duvalfeukeu-cpu/victorien-site/compare/main...claude/fervent-cannon-u42tyu
2. **Create pull request**, puis **Merge pull request**.
3. Netlify déploie automatiquement `main` (2 à 3 minutes). Suivre le déploiement dans Netlify › **Deploys**.

Le fichier `netlify.toml` à la racine indique à Netlify que le site est dans `victorien-shop/` : rien à régler à la main.

## Étape 2 — Mettre le numéro WhatsApp (5 min, sans Supabase)

1. Netlify › **Site configuration › Environment variables › Add a variable**
   - Key : `VITE_DEFAULT_WHATSAPP`
   - Value : le numéro, ex. `+237 6XX XXX XXX`
2. Netlify › **Deploys › Trigger deploy › Deploy site**.

Vérifié : avec cette variable, tous les boutons *Order on WhatsApp* / *Ask for Information* ouvrent WhatsApp sur ce numéro, avec le nom du produit déjà écrit.

## Étape 3 — Recette sur téléphone (15 min)

Sur le site en ligne, avec un vrai téléphone :

- [ ] L'accueil s'affiche, le menu mobile s'ouvre et se ferme.
- [ ] *Lifestyle & Shop* : les bougies sont en tête ; les catégories s'ouvrent.
- [ ] *Agriculture* : gombo, tomates, production de tomates.
- [ ] Une fiche produit : galerie photo, bouton **Order on WhatsApp** → WhatsApp s'ouvre avec le nom du produit.
- [ ] *Catalog* : la recherche « okra » trouve le gombo ; les filtres fonctionnent.
- [ ] *Contact* : le formulaire ouvre WhatsApp avec le message.
- [ ] Une adresse inexistante (`/product/test`) affiche la page « introuvable ».
- [ ] Partager un lien produit dans WhatsApp : l'aperçu montre la photo et le nom.

## Étape 4 — Choisir le mode de l'administration

### Option A — Livrer sans Supabase (le plus rapide)
Le site public fonctionne entièrement. L'admin `/admin` fonctionne en **mode démo** : Victorien peut tout préparer (produits, photos, prix, réglages), puis **Settings › Demo data › Export my changes** et vous envoyer le fichier. Pour le publier :
```bash
cd victorien-shop
npm run import:export -- victorien-catalogue-AAAA-MM-JJ.json
git add -A && git commit -m "Mise à jour du catalogue" && git push
```

### Option B — Admin en direct avec Supabase (environ 30 min, recommandé dès que possible)
Suivre `README.md` › section 4 (création du projet, `schema.sql`, `seed.sql`, compte de Victorien, `make-owner.sql`, variables `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` dans Netlify, redéploiement).
Ensuite, chaque modification faite dans l'admin est visible tout de suite sur le site.
À tester une fois en place : se connecter sur `/admin`, créer un produit avec une photo, le publier, le voir sur le site, puis le supprimer.

**Ne jamais** mettre la clé `service_role` de Supabase dans Netlify ou dans le code.

## Étape 5 — Référencement (10 min, après la mise en ligne)

1. Si un nom de domaine est utilisé, le brancher dans Netlify › **Domain management**, puis relancer un déploiement (le sitemap prend l'adresse du site).
2. Google Search Console : ajouter le site, vérifier, puis soumettre `https://<adresse-du-site>/sitemap.xml`.

---

## Ce qui a été vérifié avant livraison

| Vérification | Résultat |
|---|---|
| Parcours complets (4 appareils, menu, catalogue, admin, WhatsApp) | 18/18 |
| Accessibilité WCAG 2.1 AA (toutes les pages, mobile et ordinateur) | aucun problème |
| Sécurité de la base (Row Level Security) | 42/42 |
| Export / import du mode démo | 6/6 |
| Edge Function SEO (Node et Deno) | OK |
| Build Netlify (CLI officielle, copie propre) | OK |
| Lighthouse mobile | performance 88 à 99, accessibilité / bonnes pratiques / SEO 100 |

Non testé faute de projet Supabase : la vraie connexion et l'envoi réel de photos (option B).
