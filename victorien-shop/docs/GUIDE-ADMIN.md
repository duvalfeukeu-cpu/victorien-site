# Guide de l'administration — VICTORIEN

L'administration permet de gérer le site sans toucher au code.
Adresse : **`https://<adresse-du-site>/admin`** (l'interface est en anglais, comme le site).

---

## 1. Se connecter

- Saisir l'e-mail et le mot de passe du compte administrateur, puis **Sign in**.
- **Sign out** (en haut à droite) pour se déconnecter, surtout sur un ordinateur partagé.
- Si un bandeau jaune **Demo mode** s'affiche : le site n'est pas encore relié à sa base de données. Vos modifications restent dans ce navigateur ; voir la section 6.

## 2. Tableau de bord (*Dashboard*)

- Les chiffres : total des produits, publiés, brouillons, indisponibles, Lifestyle, Agriculture. Cliquer sur un chiffre ouvre la liste correspondante.
- **Category Overview** : nombre de produits par catégorie.
- **Public information checklist** : ce qui manque encore (numéro WhatsApp, e-mail, ville, réseaux sociaux, photos).

## 3. Produits (*Products*)

### Ajouter un produit
1. **Products › Add Product**.
2. **Product Name** : le nom affiché (ex. « Lavender Candle Gift Box »). L'adresse de la page (*slug*) se crée toute seule.
3. **Business Branch** : *Lifestyle & Shop* ou *Agriculture*, puis **Category**.
4. **Description** : laisser une ligne vide pour faire un nouveau paragraphe.
5. **Price (optional)** : laisser vide si le prix dépend de la personnalisation ou de la saison → le site affiche *Contact for Price*. Sinon saisir le nombre, sans espace ni devise (ex. `7500`).
6. **Availability** :
   - *Available* : disponible ;
   - *Made to order* : fabriqué sur commande ;
   - *Seasonal* : selon la saison ;
   - *Currently unavailable* : le produit reste visible, mais le bouton devient *Ask for Information*.
7. **Photos** : glisser les photos ou toucher la zone pour les choisir (JPG, PNG ou WebP, 15 Mo maximum). Elles sont réduites automatiquement, **sans modifier les couleurs**. **Set main** choisit la **photo principale** (celle de la carte produit), **Remove** retire une photo.
8. **Publication Status** : *Draft* (brouillon, invisible) ou *Published* (visible sur le site).
9. **Featured** : met le produit en avant sur la page d'accueil (les bougies passent toujours en premier).
10. **Save Product**. L'aperçu à droite montre la carte produit telle qu'elle apparaîtra.

### Modifier, masquer, supprimer
- Dans la liste, **Edit** ouvre le produit pour le modifier.
- Les boutons de la liste : **Publish / Unpublish** (publier ou retirer du site), **Feature / Unfeature** (mettre en avant ou non), **Delete** (supprimer, avec confirmation).
- La recherche et les filtres en haut de la liste aident à retrouver un produit.
- Pour retirer un produit temporairement, le passer en *Draft* plutôt que de le supprimer.

### Bonnes pratiques
- N'utiliser que de **vraies photos** du produit vendu.
- Un prix affiché doit être le prix réel ; en cas de doute, laisser vide.
- Les commandes arrivent sur WhatsApp avec le nom du produit (et le prix s'il est renseigné) déjà écrits.

## 4. Catégories (*Categories*) — compte propriétaire uniquement

- **Add Category** : nom, univers (*Business Branch*), ordre d'affichage, description, photo de couverture (**Upload**).
- Cocher **Service category** pour une catégorie de prestations (ex. *Agricultural Services*) : le bouton devient *Ask for Information* et le message WhatsApp est adapté.
- Une catégorie qui contient encore des produits **ne peut pas être supprimée** : déplacer ou supprimer ses produits d'abord.

## 5. Réglages (*Settings*) — compte propriétaire uniquement

| Champ | Usage |
|---|---|
| Business Name | Nom affiché dans l'en-tête, le pied de page et les messages WhatsApp |
| WhatsApp Number | Numéro qui reçoit **toutes** les commandes, avec l'indicatif (ex. `+237 6XX XXX XXX`). Le bouton **Test WhatsApp link** vérifie le numéro. |
| Email, Public Phone, Location | Affichés sur la page Contact et dans le pied de page |
| Default Currency | Devise des nouveaux produits (XAF par défaut) |
| Facebook / Instagram / TikTok | Liens complets commençant par `https://` |
| Public Contact Information | Horaires, zones de livraison… |

Penser à **Save Settings**.

## 6. Mode démo (tant que la base de données n'est pas reliée)

- Tout fonctionne, mais les modifications sont **enregistrées seulement dans ce navigateur** : les visiteurs ne les voient pas encore.
- **Settings › Demo data** :
  - **Export my changes** : télécharge un fichier avec tous les produits, photos, catégories et réglages. **L'envoyer au développeur** pour qu'il le publie.
  - **Import a file** : reprendre ce fichier sur un autre ordinateur ou navigateur.
  - **Restore the starter catalogue** : revenir au catalogue de départ (exporter avant !).
- Ne pas vider les données du navigateur avant d'avoir exporté.

## 7. Rôles

- **Owner** (propriétaire) : tout, y compris catégories et réglages.
- **Editor** : produits uniquement. Pour ajouter un compte, demander au développeur (README, section 4).
