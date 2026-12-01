BOXIBY MADAGASCAR — Application web (client · gestion · livreur)       version 4
PHP 8 + MySQL + HTML/CSS/JS (Leaflet). Android / iOS non inclus.

INSTALLATION NEUVE (XAMPP / WAMP / hébergement PHP 8)
1. Copiez le dossier "boxiby" dans htdocs. Vérifiez DB_USER / DB_PASS dans config.php.
2. Ouvrez  http://localhost/boxiby/install.php?reset=1&demo=1
   (reset = repart de zéro ; demo = 2 livreurs + 3 partenaires d'exemple, optionnel)
3. Supprimez install.php et changez les mots de passe.

MISE À JOUR D'UNE BASE DÉJÀ INSTALLÉE (sans perdre les données)
   phpMyAdmin > base "boxiby" > onglet SQL > coller puis exécuter, dans l'ordre :
     - depuis la v1 : migration_v2.sql, puis migration_v3.sql, puis migration_v4.sql
     - depuis la v2 : migration_v3.sql, puis migration_v4.sql
     - depuis la v3 : migration_v4.sql seulement           (fichiers dans le dossier database/)
   (ou plus simple en phase de test : install.php?reset=1&demo=1 efface tout et repart propre)
   Note v3 -> v4 : l'ancienne « barquette » devient l'option « Barquette » (même prix). Si certains articles avaient un prix de
   barquette différent du prix du restaurant, ils prennent le prix de l'option : à ajuster dans « Catalogue ».

AJOUTS RÉCENTS (admin + téléphone) — aucune migration de base de données nécessaire
- CARTE DE CHAQUE PARTENAIRE : un seul bouton « Gérer » ouvre le panneau de gestion : Modifier · Ajouter / gérer le catalogue ·
  Désactiver (ou Activer) · Retirer. Le CATALOGUE s'affiche toujours EN BAS de la carte du partenaire (photos, noms, prix, option
  barquette / sachet) avec « Voir tout le catalogue » quand il y a plus de 12 articles. Une pharmacie n'a pas de catalogue.
- APERÇU IMMÉDIAT DES PHOTOS : dès que l'admin choisit une photo, elle s'affiche tout de suite (photo du partenaire, photo d'une
  option barquette / sachet, photo d'un article, sélection de plusieurs photos en masse, « Changer la photo »).
- AFFICHAGE TÉLÉPHONE : les cartes (partenaires, demandes, livreurs, clients) passent en une colonne, le texte garde toute sa
  largeur et les boutons se placent sur leur propre ligne ; onglets défilants, fenêtres plein écran, formulaires et catalogue en
  une colonne.

NOUVEAUTÉS DE LA VERSION 4 — OPTIONS AVEC PHOTO + PRIX, NOUVEAU TYPE DANS L'AJOUT DE PARTENAIRE, ORDONNANCE OBLIGATOIRE
1. NOUVEAU TYPE DIRECTEMENT DANS « AJOUTER UN PARTENAIRE » : liste « Type » > « + Nouveau type… ». L'admin donne le nom du type et
   coche « Ce type a besoin d'un catalogue (photos + prix) » (sinon : pas de photos). Le type est créé avec le partenaire et
   apparaît tout de suite chez les clients, même sans compte.
2. OPTIONS FACULTATIVES AVEC PHOTO ET PRIX (case « Options facultatives » du type) : l'admin ajoute autant d'options qu'il veut
   (nom + prix + photo) : « Barquette » pour un restaurant, « Sachet » pour une grande surface, « Boîte cadeau »…
   Elles se créent dans le formulaire du partenaire, puis se modifient dans « Catalogue ».
   Pour chaque article (un par un, en masse, ou en modification) : case « Option applicable » -> la liste des options apparaît.
   L'option choisie est AJOUTÉE AUTOMATIQUEMENT au total du client, une fois par article commandé.
3. PHOTOS PARTOUT : les photos des articles ET des options s'affichent chez le client (catalogue, panier, suivi), chez l'admin
   (demandes) et chez le livreur (articles à acheter / livrer). Elles sont figées dans la commande : même si l'admin supprime
   ensuite l'article, la commande garde ses photos.
4. PHARMACIE : le formulaire (médicaments à livrer) ET la photo de l'ordonnance sont OBLIGATOIRES (contrôlés côté client et côté
   serveur). Toujours aucun catalogue de médicaments ni photos pour la pharmacie.

RAPPEL VERSION 3 — PARTENAIRES, CATALOGUES, PHARMACIE (la « barquette » est désormais une option, voir v4)
A. TYPES DE PARTENAIRES (admin > Partenaires > « + Ajouter un type »)
   L'admin crée ses propres types (Boulangerie, Boucherie, Fleuriste…). Chaque type ajouté apparaît AUTOMATIQUEMENT dans la
   liste « Catégorie d'achat » du client. Types par défaut : Pharmacie (verrouillée), Restaurant, Magasin.
   Pour chaque type : « Catalogue avec photos » (oui/non) et « Utilise des barquettes » (oui/non).
B. PHARMACIE (type par défaut, non modifiable, non supprimable) : JAMAIS de catalogue de médicaments, JAMAIS de photos
   (le serveur le refuse aussi). Le client remplit un formulaire (médicaments souhaités, quantités) et joint son ordonnance :
   fichier / scan (JPG, PNG, WEBP, PDF) ou photo prise avec le téléphone. Le livreur voit l'ordonnance sur son écran
   pour la présenter à la pharmacie, puis livre les médicaments. BOXIBY envoie un devis que le client valide.
C. CATALOGUE DE TOUS LES AUTRES PARTENAIRES (admin > Partenaires > bouton « Catalogue »)
   - « Ajouter plusieurs photos d'un coup » : sélection multiple, des centaines ou des milliers de photos. Chaque photo est
     réduite sur l'ordinateur de l'admin puis envoyée en file (3 envois en parallèle) avec une barre de progression ;
     elle devient un article (nom tiré du nom du fichier, prix par défaut). Seuls JPG / PNG / WEBP sont acceptés.
   - « Ajouter un article (un par un) » : photo, nom, description, prix.
   - Chaque article se modifie directement dans la liste (nom, description, prix, visible, barquette), recherche + « charger plus ».
D. BARQUETTES (types « avec barquettes », ex. restaurant) : le prix de la barquette par défaut se règle dans la fiche du
   partenaire. Pour chaque article, case « Barquette applicable » : quand on la coche (ajout un par un), le champ
   « Prix de la barquette » s'affiche automatiquement (pré-rempli). La barquette est ajoutée automatiquement au total,
   une fois par article commandé.
E. ACHAT POUR COMPTE (client) : le client choisit la catégorie puis le partenaire ; il voit le catalogue avec photos,
   descriptions et prix, choisit les quantités (panier) et voit le total : course + articles + barquettes. Les prix sont
   toujours recalculés par le serveur. Le point de départ (A) est automatiquement l'adresse du partenaire.
   Le livreur voit la liste des articles, le montant à encaisser, et ne peut livrer qu'après « Achat effectué ».

TROIS ESPACES
- Site client      : /index.php     commande sans compte ; suivi : /suivi.php
- Connexion        : /login.php     page unique "Connexion" (équipe BOXIBY + clients avec compte)
- Espace livreur   : /login.php  (non lié depuis le site client) — identifiant BXB-xxxx + code secret
                                    remis par un admin. Un livreur ne peut PAS se connecter par /login.php.

4 COMPTES ÉQUIPE DÉJÀ INSCRITS (mot de passe : Boxiby@2026)
  0340000001 / admin1@boxiby.mg · 0340000002 / admin2@boxiby.mg
  0340000003 / admin3@boxiby.mg · 0340000004 / admin4@boxiby.mg
  -> Remplacez les noms dans install.php (constante ADMINS) AVANT l'installation.

CE QUI CHANGE EN VERSION 2
1. POSITIONS : une position n'est « en direct » que si elle date de moins de 90 s (POSITION_LIVE_SEC dans config.php).
   Au-delà, la carte l'affiche grisée avec « Dernière position connue il y a X min (pas en direct) » — admin, client, livreur.
2. PARTAGE DE POSITION DU CLIENT : désactivé par défaut. Le client coche la case pour partager ; en la décochant, sa position
   est effacée du serveur.
3. LOCALISATION « MA POSITION » : messages d'erreur précis (refus, GPS éteint, délai, pas de HTTPS), nouvel essai automatique
   en précision réduite, et bouton ◎ « Me localiser » sur toutes les cartes.
   IMPORTANT : la localisation du navigateur ne fonctionne qu'en HTTPS ou sur http://localhost.
   Ouvrir le site par http://192.168.x.x (adresse du réseau) ne marche PAS : utilisez un hébergement HTTPS.
4. LIVRAISON PLANIFIÉE AVEC ACHAT : le client coche « Le livreur doit d'abord acheter un article dans une zone, puis me le livrer »,
   indique la zone d'achat (point A), ce qu'il faut acheter, et l'adresse de livraison (point B). Le livreur voit « Achat à faire »,
   confirme « Achat effectué » (avec le montant dépensé), et SEULEMENT ENSUITE le bouton « Livrer » se débloque (le serveur refuse
   aussi la livraison avant l'achat). Le client suit les deux étapes ; l'admin voit « Achat puis livraison ».
   (L'« Achat pour compte » fonctionne de la même façon.)
5. COMPTE AUTOMATIQUE : toute commande crée un compte client (téléphone + nom + prénom) SANS mot de passe.
   Le client peut ajouter son mot de passe : depuis la page de suivi (encadré « Votre compte »), ou via login.php > « Créer un compte »
   en donnant la référence d'une de ses commandes (preuve qu'il est bien le client). Un compte sans mot de passe ne peut pas se connecter.
   L'admin voit ces clients dans l'onglet Clients (badge « Sans mot de passe »).
6. INSTALLATION DÉMO corrigée (livreurs de démonstration fiables, relançable, fuseau horaire correct).

TEMPS RÉEL (actualisation toutes les 3-4 s)
- Livreur : position envoyée par son téléphone (si « Tracer avec son téléphone ») et/ou par le boîtier GPS de la moto :
    POST api/gps.php  device=<GPS de la moto>&key=<GPS_DEVICE_KEY de config.php>&lat=..&lng=..
- Le navigateur n'envoie la position que si la page reste ouverte et l'écran allumé ; pour un suivi continu, utiliser le boîtier GPS.

RÈGLES DU DOCUMENT « Démarche et fonctionnement » : voir version 1 (statuts, prix, acceptation en 3 min, pause 1 h,
photo + signature, satisfaction par smileys, partenaires sans catalogue de médicaments).
  >>> La grille tarifaire de config.php est un EXEMPLE : remplacez-la par votre grille validée.

NON INCLUS : paiement Mobile Money réel · catalogues/barquettes · supplément d'attente automatique · e-mail de mot de passe · Android/iOS
