# CV-EMVORA — site web

> **Mise en ligne :** suivre [`docs/LIVRAISON.md`](docs/LIVRAISON.md). **Guide de l'administration :** [`docs/GUIDE-ADMIN.md`](docs/GUIDE-ADMIN.md).

Site public **en français** de **CV-EMVORA** (*Ensemble pour une vie meilleure*), qui réunit deux maisons :
- **Villa Christine** (univers `lifestyle`, adresses `/villa-christine/…`) : bougies parfumées, créations en résine, décoration, mode, produits ménagers et cosmétiques ;
- **EMVORA Agrifoods** (univers `agriculture`, adresses `/emvora-agrifoods/…`) : produits frais, production et services agricoles, transformation agroalimentaire.

Le site propose un catalogue dynamique, un espace administrateur sécurisé (`/admin/`) avec **plusieurs administrateurs**, et des commandes par **WhatsApp** (pas de paiement en ligne).

Les noms techniques `lifestyle` et `agriculture` restent dans la base et les adresses ; seuls les libellés affichés changent.

---

## 1. Stack

| Élément | Choix |
|---|---|
| Frontend | HTML multi-pages + JavaScript (modules ES), build **Vite** |
| Données, auth, images | **Supabase** : PostgreSQL, Auth, Storage, Row Level Security |
| Hébergement | **Netlify** : redirections, en-têtes de sécurité, Edge Function SEO |
| Commandes | Liens `wa.me` préremplis (nom du produit + prix s'il existe) |

Chaque page publique est un vrai fichier HTML, ce qui est meilleur pour le SEO et léger sur mobile. Le JavaScript charge ensuite les produits.

Les polices (Fraunces et Manrope) sont hébergées sur le site (paquets `@fontsource-variable`) : aucune requête vers Google, et la CSP n'autorise que les polices du site.

### Mode démo / mode live
- **Tant que Supabase n'est pas configuré** (pas de variables `VITE_SUPABASE_*`), le site affiche le catalogue de départ (`public/data/seed.json`). L'admin fonctionne alors en **mode démo** : les modifications restent **dans le navigateur uniquement** et ne sont pas visibles des visiteurs.
- **Dès que les variables Supabase sont définies**, tout passe par la base de données : connexion réelle, écritures autorisées par la RLS, images envoyées dans Supabase Storage.

### Travailler dans l'admin avant la mise en service de Supabase
En mode démo, un bandeau jaune rappelle que les modifications restent dans le navigateur. Pour ne rien perdre :
1. **Admin › Réglages › Données du mode démo › Exporter mes modifications** télécharge un fichier `cv-emvora-catalogue-AAAA-MM-JJ.json` (produits, photos, catégories, réglages : WhatsApp, e-mail, ville, réseaux sociaux…).
2. Le même écran permet d'**importer** ce fichier dans un autre navigateur pour continuer, ou de revenir au catalogue de départ.
3. Pour publier ces modifications sur le site :
   ```bash
   npm run import:export -- chemin/vers/cv-emvora-catalogue-AAAA-MM-JJ.json
   npm run build          # vérification
   git add -A && git commit -m "Catalogue update" && git push
   ```
   Le script vérifie le fichier avec les mêmes règles que la base de données, enregistre les photos ajoutées dans `public/assets/images/uploads/`, remplace `public/data/seed.json` et régénère `supabase/seed.sql`. Le site publié affiche alors ce catalogue, et le même contenu sera chargé dans Supabase lors de sa mise en service (étape 2 ci-dessous). Les réglages ne sont appliqués dans Supabase que s'ils n'y ont jamais été remplis.

---

## 2. Arborescence

```
victorien-shop/
├── index.html, villa-christine/, emvora-agrifoods/, catalogue/, a-propos/, contact/, confidentialite/, 404.html   pages publiques
├── category/index.html     modèle des pages /villa-christine/<slug> et /emvora-agrifoods/<slug>
├── produit/index.html      modèle des pages /produit/<slug>
│                           (toutes les adresses publiques : src/lib/paths.js ; anciennes adresses anglaises redirigées en 301)
├── admin/index.html        espace administrateur (/admin)
├── src/
│   ├── styles/             design system (tokens, base, composants, pages, admin)
│   ├── partials/           en-tête, pied de page, <head> communs (inclus au build)
│   ├── lib/                config, utilitaires, WhatsApp, couche de données (store/)
│   ├── components/         carte produit, catalogue filtrable, tuiles catégories
│   ├── pages/              script de chaque page publique
│   └── admin/              routeur et vues de l'admin
├── public/
│   ├── assets/images/      photos optimisées, rangées par univers et catégorie ; brand/ : logo et emblème
│   └── data/seed.json      catalogue de départ (source unique pour le seed SQL)
├── assets-src/             photos originales (non publiées), pour refaire les recadrages
├── supabase/               schema.sql, seed.sql, make-owner.sql, update-cv-emvora.sql, tests RLS
├── netlify/edge-functions/seo.js
├── scripts/                images, SEO (sitemap/robots), seed SQL, tests RLS
└── tests/                  tests end-to-end Playwright et test de l'Edge Function
```

---

## 3. Développement local

```bash
cd victorien-shop
npm install
npm run dev          # http://localhost:5173
npm run build        # génère sitemap.xml + robots.txt puis dist/
npm run preview      # http://localhost:4173 (version de production)
```

Copier `.env.example` en `.env` pour se connecter à Supabase en local.

---

## 4. Mise en service de Supabase (une seule fois)

1. Créer un projet sur [supabase.com](https://supabase.com).
2. **SQL Editor** : exécuter `supabase/schema.sql`, puis `supabase/seed.sql`. Les deux scripts peuvent être relancés sans risque.
3. **SQL Editor** : ouvrir `supabase/make-owner.sql`, remplacer l'e-mail par celui du premier propriétaire, puis exécuter.
4. **Authentication › Sign In / Providers › Email** : laisser *Allow new users to sign up* **activé** et **désactiver *Confirm email***.
   Le site n'envoie **aucun e-mail** : la personne tape son adresse, puis crée son mot de passe (première fois) ou le tape (fois suivantes). Il n'y a pas d'inscription publique : un déclencheur en base (`only_invited_signups`) refuse toute adresse qui n'a pas été ajoutée dans l'équipe, même par l'API. Aucun service d'envoi d'e-mails (SMTP) n'est nécessaire.
5. **Authentication › URL Configuration** : *Site URL* = l'adresse du site, ex. `https://cv-emvora.netlify.app` (aucun lien n'est envoyé, mais Supabase l'utilise par défaut).
6. **Project Settings › API** : copier l'URL du projet et la clé `anon public`.
7. **Netlify › Site configuration › Environment variables** : ajouter
   `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`, puis relancer un déploiement.
8. Le propriétaire ouvre `/admin/`, tape son adresse, **Continuer**, choisit son mot de passe, puis renseigne **Réglages** (numéro WhatsApp, e-mail, ville, réseaux sociaux).
9. Les autres administrateurs (par exemple la sœur) sont ajoutés depuis l'admin : **Équipe › Ajouter un administrateur**. Chacun fait ensuite sa première connexion de la même façon. À faire sans attendre après l'ajout : tant que la personne n'a pas créé son mot de passe, quelqu'un qui connaît l'adresse pourrait le faire à sa place (la page Équipe montre alors « Compte actif » ; **Réinitialiser le mot de passe** règle le problème).
10. **Mot de passe oublié** : un propriétaire clique sur **Réinitialiser le mot de passe** dans Équipe ; la personne en crée un nouveau à sa prochaine visite. Chacun change le sien dans **Mon compte**.
11. **Retirer** quelqu'un dans Équipe supprime aussi son compte : son mot de passe ne fonctionne plus.
12. Un propriétaire qui a oublié son mot de passe et qui est le seul propriétaire : dans Supabase › **Authentication › Users**, supprimer son utilisateur (il reste dans l'équipe), puis refaire la première connexion. Liste des administrateurs et de leur état, et commande « mot de passe oublié » toute prête : `supabase/equipe-et-mot-de-passe.sql` (**SQL Editor**).

Rôles : **Propriétaire** (`owner`) gère tout, y compris l'équipe ; **Éditeur** (`editor`) gère seulement les produits. Il reste toujours au moins un propriétaire (contrôlé en base).

Après une mise à jour du site qui touche `supabase/schema.sql`, relancer ce fichier dans **SQL Editor** (sans risque, les données sont conservées).

**Mise à jour d'un projet installé avec la première version (VICTORIEN)** :
1. relancer le **nouveau** `supabase/schema.sql` : l'ancienne table `admin_users` (par identifiant) est convertie en liste d'adresses e-mail, les droits existants sont conservés ;
2. exécuter `supabase/update-cv-emvora.sql` : les catégories et produits de départ passent en français (CV-EMVORA), les deux nouvelles catégories sont ajoutées et le nom VICTORIEN devient CV-EMVORA. Ce qui a déjà été modifié dans l'admin n'est pas touché.

Vérifié sur PostgreSQL : une base de la première version mise à jour ainsi est identique à une installation neuve.

Sans Supabase, le numéro WhatsApp peut être défini dans Netlify avec la variable `VITE_DEFAULT_WHATSAPP` (puis redéployer).

**Sécurité**
- La clé `anon` est publique par conception. Toutes les écritures sont contrôlées dans la base par la RLS (`schema.sql`).
- **Ne jamais** mettre la clé `service_role` dans Netlify, dans `.env` ou dans le code.
- Les visiteurs ne lisent que les produits `published`.
- Un administrateur est reconnu par son **adresse e-mail confirmée** inscrite dans `admin_users`. Un compte non confirmé, ou retiré de l'équipe, n'a aucun droit, immédiatement.
- Seuls les propriétaires peuvent ajouter, modifier ou retirer un administrateur (RLS). Aucune clé secrète n'est nécessaire pour gérer l'équipe.
- Une catégorie qui contient des produits ne peut pas être supprimée (contrainte en base).

---

## 5. Déploiement Netlify

Le site est relié au dépôt GitHub.
- `netlify.toml` à la racine du dépôt désigne `victorien-shop` comme **base directory**.
- `victorien-shop/netlify.toml` définit le build (`npm run build` → `dist`), les URLs propres, les en-têtes de sécurité (CSP, HSTS…) et le cache.
- L'Edge Function `netlify/edge-functions/seo.js` remplit le titre, la description et l'image des pages produit et catégorie pour Google et les aperçus WhatsApp, et répond 404 pour un produit inexistant. Sur les pages catégorie, elle écrit aussi le titre `h1`, le fil d'Ariane et l'image de couverture dans le HTML : la page ne bouge pas au chargement.

La résolution de configuration a été vérifiée avec l'outil officiel `@netlify/config` : que le *Base directory* de Netlify soit vide ou égal à `victorien-shop`, c'est bien `victorien-shop/netlify.toml` qui est utilisé (build, 4 redirections, 5 règles d'en-têtes, Edge Function). Les réglages de l'interface Netlify sont remplacés par ce fichier.

Vérifié aussi avec `netlify build` (CLI officielle) sur une copie propre du dépôt : installation, build Vite, en-têtes et redirections passent. L'Edge Function fonctionne sous **Deno** (le moteur des Edge Functions Netlify) avec le même test que sous Node :
```bash
deno run --allow-net=localhost:4173 --allow-env=BASE_URL tests/edge-seo.test.mjs
```

Le `sitemap.xml` est régénéré à chaque déploiement. Après avoir ajouté beaucoup de produits, relancer un déploiement (ou créer un *build hook*).

### Google Search Console
1. Ajouter la propriété avec l'URL du site, puis vérifier le domaine (enregistrement DNS ou balise HTML).
2. Soumettre `https://<domaine>/sitemap.xml`.
Le référencement prépare l'indexation mais ne garantit ni délai ni position.

---

Référencement et nom de domaine : voir [`docs/REFERENCEMENT.md`](docs/REFERENCEMENT.md) (domaine principal, Search Console, variables optionnelles `GOOGLE_SITE_VERIFICATION` et `BING_SITE_VERIFICATION`).

## 6. Images

- Les photos fournies ont été recadrées (filigranes Xender et bandes noires de captures d'écran) **sans aucun filtre de couleur**, puis exportées en WebP 480/960 px et en JPEG pour les aperçus de partage : `python3 scripts/process_images.py`.
- Les images ajoutées dans l'admin sont redimensionnées **dans le navigateur** avant l'envoi, en deux tailles (960 et 480 px, WebP) : les vignettes et les téléphones reçoivent la petite. Les photos envoyées avant cette version restent en une seule taille : les renvoyer depuis l'admin les allège.

### Données mobiles
- Les pages publiques lisent le catalogue avec un petit lecteur (`src/lib/store/public-rest.js`, moins de 1 Ko) : la bibliothèque Supabase (58 Ko compressés) ne se charge que dans l'admin.
- Le catalogue est gardé 5 minutes dans le navigateur du visiteur : passer d'une page à l'autre ne le retélécharge pas, et une copie plus ancienne sert de secours si le réseau coupe. Toute modification enregistrée dans l'admin efface cette copie dans le navigateur de l'administrateur ; un visiteur voit le changement au plus 5 minutes après.
- Photos en WebP qualité 72 (couleurs inchangées), police italique retirée (82 Ko), connexion à Supabase ouverte dès le début du chargement.

| Photo | Rangement |
|---|---|
| Récolte de gombo | EMVORA Agrifoods › Produits frais |
| Panier de tomates | EMVORA Agrifoods › Produits frais |
| Champ de tomates (rangs, tuteurage) | EMVORA Agrifoods › Production agricole |
| Bougie bulle rose | Villa Christine › Bougies parfumées |
| Carnets, porte-clés, cadre cœur, horloge, plaque de diplôme | Villa Christine › Créations en résine |
| Vases bois/blanc, vases anneaux | Villa Christine › Décoration intérieure |
| Logo CV-EMVORA | `assets-src/cv-emvora-logo.jpg` → `public/assets/images/brand/` (logo, emblème « VM » recadré, favicons, image de partage) |

---

## 7. Tests

```bash
npm run test:unit                         # requêtes envoyées à Supabase (sans serveur), équipe, connexion sans e-mail (statut de l'adresse, premier mot de passe, réinitialisation), lecteur léger des pages publiques, session expirée : 13 vérifications
npm run build && npm run preview &        # serveur sur :4173
npm run test:e2e                          # Playwright : 4 appareils, 2 produits par ligne sur téléphone, menu, catalogue, admin, équipe, WhatsApp, redirections 301, données structurées (22)
npm run test:auth                         # pages publiques légères + connexion admin avec Supabase simulé, sans e-mail : adresse refusée, premier mot de passe, mot de passe, Mon compte, réinitialisation, personne retirée (10)
npm run test:edge                         # Edge Function SEO (serveur :4173 requis)
npm run test:a11y                         # accessibilité axe-core (WCAG 2.1 AA), toutes les pages et l'admin, mobile et ordinateur
npm run test:export                       # mode démo : export, publication par le script, import dans l'admin (6)
PGHOST=… PGPORT=… PGUSER=postgres npm run test:rls   # 77 tests RLS sur PostgreSQL local (dont équipe, inscription sur invitation, compte supprimé au retrait)
```

Audit Lighthouse (mobile, réseau lent simulé), avec l'Edge Function appliquée comme sur Netlify : performance 89 à 99 selon les pages (page d'accueil : 655 Ko au lieu de 1 Mo), accessibilité, bonnes pratiques et SEO à 100, aucun décalage de mise en page (CLS 0).

Non couvert par les tests automatiques : la connexion réelle (Supabase Auth, e-mails de confirmation) et l'envoi réel d'images (Storage). À vérifier une fois le projet Supabase créé : créer le compte du propriétaire sur `/admin/`, ajouter un second administrateur dans Équipe et créer son compte, créer un produit avec une photo, le publier, puis le voir sur le site.

---

## 8. Informations à obtenir avant la mise en production

Rien n'a été inventé. Ces éléments sont vides ou provisoires et se modifient dans l'admin :
- numéro **WhatsApp**, e-mail, téléphone, ville et zones desservies, réseaux sociaux ;
- **prix** ou règle d'affichage (sans prix, le site affiche *Prix sur demande*) ;
- disponibilité réelle de chaque produit (valeurs de départ : *Disponible*, ou *Sur commande* pour les créations personnalisées) ;
- photos des **babouches, bijoux et accessoires** (catégorie *Mode & accessoires* vide pour l'instant) ;
- produits **ménagers et cosmétiques** et produits **transformés** (catégories créées d'après le logo, vides pour l'instant) ;
- description des **services agricoles** réellement proposés (catégorie vide, avec un bouton *Demander des informations*) ;
- validation de la page **Confidentialité** (`/confidentialite/`) : elle décrit le fonctionnement réel du site, mais les engagements « nous utilisons vos coordonnées seulement pour vous répondre » et « vous pouvez demander la suppression d'une conversation » doivent être confirmés par le propriétaire ; une relecture juridique selon le pays est conseillée ;
- les adresses e-mail des administrateurs (propriétaire, sœur…) ;
- confirmation de la répartition des activités : *Villa Christine* pour la boutique et *EMVORA Agrifoods* pour l'agriculture, déduite du logo ;
- confirmation pour la photo du cadre cœur, qui porte le filigrane **« KIM DECO »** et montre une cliente, et pour la plaque de diplôme, qui porte un nom réel.
