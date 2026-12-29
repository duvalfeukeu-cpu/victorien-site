# Guide de l'administration — CV-EMVORA

L'administration permet de gérer le site sans toucher au code.
Adresse : **`https://<adresse-du-site>/admin/`**

---

## 1. Se connecter

- **Se connecter** : saisir son adresse e-mail, **Continuer**, puis son mot de passe et **Se connecter**. Aucun e-mail n'est envoyé.
- Une adresse qui n'a pas été ajoutée par le propriétaire voit : « Vous n'avez pas accès à l'administration ».
- **Déconnexion** (en haut à droite) : à faire surtout sur un ordinateur partagé.
- **Changer son mot de passe** : **Tableau de bord › Mon compte › Changer mon mot de passe**.
- **Mot de passe oublié** : demander à un propriétaire de cliquer sur **Réinitialiser le mot de passe** dans **Équipe**, puis revenir sur la page de connexion pour en créer un nouveau.
- L'œil dans le champ mot de passe affiche ou masque ce qui est tapé.
- Si un bandeau jaune **Mode démo** s'affiche, le site n'est pas encore relié à sa base de données. Vos modifications restent alors dans ce navigateur (voir la section 7).

### Première connexion d'une personne ajoutée à l'équipe
Il n'y a pas de bouton « Créer un compte » : c'est le propriétaire qui ajoute d'abord l'adresse dans **Équipe**.
1. Ouvrir `https://<adresse-du-site>/admin/`.
2. Saisir **la même adresse e-mail** que celle ajoutée par le propriétaire, puis **Continuer**.
3. Choisir son mot de passe (8 caractères minimum), le taper une deuxième fois, puis **Créer mon mot de passe et entrer**.
4. Les fois suivantes : la même adresse, **Continuer**, puis ce mot de passe.

Une adresse qui n'a pas été ajoutée dans **Équipe** ne peut pas entrer. Conseil : faire cette première connexion juste après l'ajout dans Équipe.

### Retirer quelqu'un
Dans **Équipe**, **Retirer** : la personne perd l'accès tout de suite et son compte est supprimé. Même avec le bon mot de passe, elle ne peut plus se connecter. Si on l'ajoute de nouveau plus tard, elle refait la « première connexion ».

### Mot de passe oublié
Dans **Équipe**, **Réinitialiser le mot de passe** : l'ancien mot de passe ne marche plus, la personne reste dans l'équipe et en choisit un nouveau à sa prochaine visite (comme une première connexion).

## 2. Tableau de bord

- **Les chiffres** : produits au total, publiés, brouillons, indisponibles, Villa Christine, EMVORA Agrifoods. Cliquer sur un chiffre ouvre la liste correspondante.
- **Catégories** : nombre de produits par catégorie.
- **Informations publiques à compléter** : ce qui manque encore (numéro WhatsApp, e-mail, ville, réseaux sociaux, photos).

## 3. Produits

### Ajouter un produit
1. **Produits › Ajouter un produit**.
2. **Nom du produit** : le nom affiché (ex. « Coffret bougies lavande »). L'adresse de la page (*slug*) se crée toute seule.
3. **Univers** : *Villa Christine* ou *EMVORA Agrifoods*, puis **Catégorie**.
4. **Description** : laisser une ligne vide pour commencer un nouveau paragraphe.
5. **Prix (facultatif)** : laisser vide si le prix dépend de la personnalisation ou de la saison. Le site affiche alors *Prix sur demande*. Sinon, saisir le nombre sans espace ni devise (ex. `7500`).
6. **Disponibilité** :
   - *Disponible* ;
   - *Sur commande* : fabriqué à la demande ;
   - *Selon la saison* ;
   - *Momentanément indisponible* : le produit reste visible, mais le bouton devient *Demander des informations*.
7. **Photos** : glisser les photos, ou toucher la zone pour les choisir (JPG, PNG ou WebP, 15 Mo maximum).
   - Elles sont réduites automatiquement, **sans modifier les couleurs**.
   - **Principale** choisit la photo de la carte produit.
   - **Retirer** enlève une photo.
8. **Statut de publication** : *Brouillon* (invisible) ou *Publié* (visible sur le site).
9. **En vedette** : met le produit en avant sur la page d'accueil. Les bougies parfumées passent toujours en premier.
10. **Enregistrer le produit**. L'aperçu montre la carte produit telle qu'elle apparaîtra.

### Modifier, masquer, supprimer
- Dans la liste, **Modifier** ouvre le produit.
- Les autres boutons de la liste :
  - **Publier / Dépublier** : mettre le produit sur le site ou l'en retirer ;
  - **Mettre en vedette / Retirer de la vedette** ;
  - **Supprimer**, avec une confirmation.
- La recherche et les filtres en haut de la liste aident à retrouver un produit.
- Pour retirer un produit temporairement, le passer en *Brouillon* plutôt que de le supprimer.

### Bonnes pratiques
- N'utiliser que de **vraies photos** du produit vendu.
- Un prix affiché doit être le prix réel. En cas de doute, laisser vide.
- Les commandes arrivent sur WhatsApp avec le nom du produit déjà écrit, et le prix s'il est renseigné.

## 4. Catégories (propriétaires uniquement)

- **Ajouter une catégorie** : nom, univers, ordre d'affichage, description et image de couverture (**Envoyer une image**).
- **Catégorie de prestations** (ex. *Services agricoles*) : le bouton devient *Demander des informations* et le message WhatsApp est adapté.
- Une catégorie qui contient encore des produits **ne peut pas être supprimée**. Déplacez ou supprimez d'abord ses produits.
- Deux catégories sont prêtes mais encore vides : *Produits ménagers & cosmétiques* (Villa Christine) et *Transformation agroalimentaire* (EMVORA Agrifoods). Elles affichent « bientôt » tant qu'aucun produit n'est publié.

## 5. Équipe (propriétaires uniquement)

C'est ici que l'on ajoute d'autres administrateurs, par exemple une sœur ou un associé.

1. **Équipe › Ajouter un administrateur** : saisir son adresse e-mail et choisir le rôle.
   - **Propriétaire** : gère tout (produits, catégories, réglages et équipe).
   - **Éditeur** : gère seulement les produits.
2. Cliquer sur **Ajouter à l'équipe**.
3. Lui envoyer les instructions avec **Envoyer les instructions sur WhatsApp** ou **Copier le message**. La personne suit ensuite la section 1, « Première connexion ».

Dans la liste des membres :
- l'état indique *Pas encore de compte*, *E-mail à confirmer* ou *Compte actif* ;
- le menu déroulant change le rôle ;
- **Retirer** supprime l'accès **immédiatement** ;
- il reste toujours au moins un propriétaire : le dernier ne peut être ni retiré, ni rétrogradé ;
- vous ne pouvez pas modifier votre propre rôle (demandez à un autre propriétaire).

## 6. Réglages (propriétaires uniquement)

| Champ | Usage |
|---|---|
| Nom de l'entreprise | Utilisé dans les messages WhatsApp (CV-EMVORA par défaut) |
| Numéro WhatsApp | Numéro qui reçoit **toutes** les commandes, avec l'indicatif (ex. `+237 6XX XXX XXX`). Le bouton **Tester le lien WhatsApp** vérifie le numéro. |
| E-mail, Téléphone public, Ville ou zone | Affichés sur la page Contact et dans le pied de page |
| Devise par défaut | Devise des nouveaux produits (XAF par défaut) |
| Liens Facebook / Instagram / TikTok | Liens complets commençant par `https://` |
| Informations de contact publiques | Horaires, zones de livraison… |

Penser à cliquer sur **Enregistrer les réglages**.

## 7. Mode démo (tant que la base de données n'est pas reliée)

- Tout fonctionne, mais les modifications sont **enregistrées seulement dans ce navigateur** : les visiteurs ne les voient pas encore.
- La page Équipe fonctionne aussi pour essayer, mais les vrais comptes n'existent qu'une fois Supabase relié.
- **Réglages › Données du mode démo** :
  - **Exporter mes modifications** : télécharge un fichier avec tous les produits, photos, catégories et réglages. **Envoyez-le au développeur** pour qu'il le publie.
  - **Importer un fichier** : reprend ce fichier sur un autre ordinateur ou navigateur.
  - **Revenir au catalogue de départ** : efface vos modifications. Exportez avant !
- Ne videz pas les données du navigateur avant d'avoir exporté.
