# Référencement (SEO) et nom de domaine — CV-EMVORA

## 1. Ce qui est déjà en place

| Élément | Détail |
|---|---|
| Adresses en français, avec les noms des marques | `/christine-villa/`, `/emvora-agrifoods/`, `/produit/<nom>`, `/catalogue/`, `/a-propos/`, `/contact/`, `/confidentialite/` |
| Anciennes adresses (première version en anglais) | redirigées définitivement (301) vers les nouvelles : un lien déjà partagé continue de marcher |
| Titre et description propres à chaque page | y compris chaque produit et chaque catégorie, préparés côté serveur (Edge Function Netlify) pour Google, WhatsApp et Facebook |
| Aperçu des liens partagés | image, titre et description sur WhatsApp, Facebook, etc. |
| Données structurées (schema.org) | nom du site et organisation (logo, slogan, deux marques) ; produits (nom, photos, marque, prix seulement s'il est renseigné) ; fil d'Ariane sur les catégories et les produits. Les coordonnées enregistrées dans **Admin › Réglages** (réseaux sociaux, téléphone, e-mail, ville) y sont ajoutées automatiquement |
| `sitemap.xml` | toutes les pages, catégories et produits publiés, avec leurs photos ; régénéré à chaque déploiement |
| `robots.txt` | l'administration est exclue ; les déploiements de prévisualisation Netlify ne sont jamais indexés |
| Adresse canonique | chaque page indique son adresse officielle, donc pas de doublon entre `netlify.app` et le futur nom de domaine |
| Mobile et vitesse | Lighthouse (mobile) : **SEO 100**, **accessibilité 100**, **bonnes pratiques 100**, performance 88 à 98, aucun décalage de mise en page avec l'Edge Function |
| Icône et manifeste | icône du site sur l'écran d'accueil des téléphones (`site.webmanifest`) |

Aucune information n'est inventée : prix, adresse, téléphone et réseaux sociaux n'apparaissent pour Google que s'ils ont été renseignés dans l'admin.

---

## 2. Brancher le nom de domaine (le jour où il est acheté)

Tout le site suit **une seule adresse** : celle que Netlify déclare comme domaine principal. Il n'y a rien à modifier dans le code.

1. **Acheter le domaine** : directement dans Netlify (**Domain management › Add a domain › Buy**), le plus simple, ou chez un registraire (OVH, Namecheap, Gandi…).
2. **Netlify › Domain management › Add a domain** : saisir le domaine (ex. `cv-emvora.com`).
   - Domaine acheté ailleurs : choisir **Netlify DNS** et remplacer, chez le registraire, les serveurs DNS par ceux affichés par Netlify. C'est la méthode la plus fiable.
   - Netlify crée le certificat HTTPS tout seul (quelques minutes à quelques heures).
3. Vérifier que le nouveau domaine est le **Primary domain**. Netlify redirige alors automatiquement `cv-emvora.netlify.app` et `www.` vers lui.
4. **Deploys › Trigger deploy › Deploy site** : le sitemap, `robots.txt`, les adresses canoniques et les aperçus prennent la nouvelle adresse.
5. **Supabase › Authentication › URL Configuration** :
   - *Site URL* : `https://cv-emvora.com` (le nouveau domaine) ;
   - *Redirect URLs* : ajouter `https://cv-emvora.com/admin/` (garder l'ancienne adresse quelques semaines).
6. Mettre la nouvelle adresse partout où le site est cité : bio Instagram / TikTok, page Facebook, profil WhatsApp Business, fiche Google (section 4).

---

## 3. Google Search Console et Bing (gratuit, 15 min)

**Google Search Console** (https://search.google.com/search-console) :
1. **Ajouter une propriété** :
   - de type **Domaine** (recommandé une fois le nom de domaine acheté) : Google donne un enregistrement **TXT** à ajouter dans **Netlify › Domain management › DNS records** ;
   - ou de type **Préfixe d'URL** (possible dès maintenant avec l'adresse `netlify.app`) : choisir la méthode **Balise HTML**, copier la balise, puis dans **Netlify › Site configuration › Environment variables** ajouter `GOOGLE_SITE_VERIFICATION` avec la balise (ou seulement le code), relancer un déploiement et cliquer sur **Valider**.
2. **Sitemaps** : soumettre `https://<adresse-du-site>/sitemap.xml`.
3. **Inspection de l'URL** : demander l'indexation de la page d'accueil et des deux univers.

**Bing Webmaster Tools** (https://www.bing.com/webmasters) : importer le site depuis Google Search Console (un clic). Sinon, la variable `BING_SITE_VERIFICATION` fonctionne comme celle de Google.

Pour vérifier les données structurées d'une page produit : https://search.google.com/test/rich-results

Délai habituel avant d'apparaître dans Google : de quelques jours à quelques semaines.

---

## 4. Ce qui fait le plus pour être trouvé (à faire par le propriétaire)

1. **Fiche Google Business Profile** (https://business.google.com), gratuite : nom, catégorie, zone desservie ou adresse, téléphone / WhatsApp, horaires, photos réelles et lien vers le site. C'est ce qui fait apparaître l'entreprise dans Google Maps et dans les recherches locales (« bougies parfumées + ville »).
2. **Admin › Réglages** : renseigner la ville, l'e-mail et les réseaux sociaux. Ils sont transmis à Google par le site.
3. **Descriptions des produits** : 2 à 4 phrases avec les mots que les clients tapent vraiment (ex. « bougie parfumée personnalisée pour mariage », « tomates fraîches livrées »), la ville si c'est pertinent, et des photos réelles.
4. **Liens vers le site** : bio des réseaux sociaux, statut WhatsApp, partenaires, annuaires locaux. Chaque lien d'un autre site aide Google à faire confiance.
5. **Régularité** : ajouter des produits et des photos au fil du temps. Un site vivant est mieux classé.

Information utile à nous transmettre : **la ville ou la zone desservie**. Nous pourrons alors l'ajouter aux titres des pages principales (ex. « Bougies parfumées à … »), ce qui aide beaucoup pour les recherches locales.
