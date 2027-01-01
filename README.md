# Notre semaine

Appli familiale pour smartphone : catalogue de recettes, menu de la semaine, liste de courses partagée en direct et défis sport avec étoiles.

C'est une PWA : une appli web qu'on installe sur l'écran d'accueil d'Android depuis Chrome ou Samsung Internet, sans passer par le Play Store. Les données sont dans Firebase (Firestore), avec la connexion par compte Google. Le forfait gratuit Spark suffit largement pour une famille : 50 000 lectures et 20 000 écritures par jour, sans carte bancaire.

## Ce que fait la V1

- **Recettes** : tuiles colorées, avec photo si on en ajoute une (appareil photo ou galerie, réduite à environ 40 Ko). Chaque recette a une fréquence (Favori, Récurrent ou Occasionnel), qui la range dans l'une des trois sections, et autant d'étiquettes libres que l'on veut (Four, Hiver, Enfants…). Deux rangées de filtres combinables, fréquence et étiquettes, sont en haut de l'onglet. Un appui long sur une tuile permet de la glisser à une autre place, ou dans une autre section. Les boutons « Avant » et « Après » de la fiche font la même chose. Un appui ajoute la recette au menu de la semaine choisie, et ses ingrédients partent dans les courses. Un bouton « Annuler » rattrape un appui par erreur. On crée une recette en texte libre (« 400 g pâtes », « 2 boîtes de pois chiches », « ½ citron »). L'appli reconnaît les quantités et devine le rayon. Le nombre de personnes est réglable et les quantités suivent.
- **Idées de recettes** : un catalogue de recettes prêtes à ajouter en un geste (Miam composé, galette de sarrasin, phở au saté, tartiflette, raclette, yakisoba, pâtes de Papa Lapin…). Celles que la famille a déjà ne sont pas reproposées.
- **Miam composé** : une recette « à composer ». Quand on l'ajoute au menu, on coche ce qu'on veut dans quatre listes (féculents, légumes, protéines, sauces). Seuls les choix cochés partent dans les courses. Les listes se modifient dans la recette, et n'importe quelle recette peut devenir « à composer ».
- **Semaine** : 7 jours × matin, midi, après-midi, soir, visibles d'un coup sur un téléphone. L'en-tête des créneaux reste affiché au défilement. Le menu de la semaine s'affiche en bandeau, avec les recettes encore à placer en pointillés. Dans chaque créneau, on place un repas ou une activité : sport, étirements, date, balade, activité famille, batch cooking ou tâche. Chaque activité peut avoir un petit commentaire, modifiable ensuite, et concerner une personne ou tout le monde.
- **Courses** : la liste est partagée en temps réel et rangée par rayon. Par défaut, sans quantités : juste l'article et la ou les recettes qui l'ont ajouté. Le bouton « Quantités » les affiche, additionnées (« Riz · 600 g »), réglage propre à chaque téléphone. Un même produit demandé par plusieurs recettes n'apparaît qu'une fois. Pendant la saisie, l'appli propose des articles, en s'appuyant sur environ 280 produits courants et sur l'historique de la famille, partagé entre les téléphones. Un appui ajoute l'article. Champ vide, elle propose les articles « souvent achetés ». Les articles cochés descendent dans « Dans le panier », le dernier coché en premier. On peut aussi ajouter un article à la main. Retirer une recette du menu retire ses ingrédients pas encore achetés. Tout marche **hors connexion** et se resynchronise au retour du réseau.
- **Activités** : les objectifs de la semaine de chacun (sport, étirements, date ❤️, balade), avec une étoile par séance faite, et un graphique des étoiles sur 3 ou 6 mois. Des **badges** à gagner (première étoile, semaine parfaite, 3 semaines parfaites d'affilée, 10 séances de sport, 5 dates…, et des badges de famille) : ceux obtenus, puis les deux prochains avec leur progression. Quand quelqu'un atteint tous ses objectifs de la semaine ou gagne un badge, c'est la **fête** sur tous les téléphones : message, confettis et son du thème. Un date ou une balade « pour tout le monde » compte pour chacun. « Gérer les activités » permet de choisir une activité dans une liste déroulante pour la renommer, changer sa couleur ou la supprimer, y compris les activités de base. On peut aussi en créer de nouvelles, ici ou directement depuis un créneau.
- **Sorties de l'année** (onglet Activités) : ballet ou spectacle, zoo, parc d'attractions, vacances avec toute la famille (une fois par an) et voir la mer (5 fois) ; le nombre de fois se règle dans « Gérer les activités ». Compteur à part (« 3 / 9 »), avec une étoile par sortie faite : il ne change pas les étoiles de la semaine. On note une sortie passée ou on la prévoit à une date ; elle apparaît aussi dans la semaine. La case « Sortie de l'année » permet d'en créer d'autres. Le compteur repart à zéro le 1er janvier ; le bilan de l'année les rappelle.
- **Synchronisation** : sous chaque titre, « À jour · 14:32 », « Envoi… » ou « Hors ligne ». En le touchant, on voit le détail : dernier échange avec le serveur, et qui a modifié la liste de courses en dernier. On y trouve aussi les défis sport : chaque personne a un objectif hebdomadaire, par défaut 2 séances de sport et 1 d'étirements. Une étoile par séance marquée « faite », dans la limite de l'objectif. Un score famille s'affiche dans l'en-tête.
- **Accueil « Aujourd'hui »** : à chaque lancement, l'appli ouvre sur la journée : repas placés, activités à cocher directement, nombre d'articles à acheter, étoiles de la semaine. « Je pars faire les courses » passe en mode magasin et affiche chez l'autre un bandeau « Florian fait les courses depuis 10 min » pour ajouter ses oublis. Le lundi, une carte « Semaine dernière » (étoiles de chacun, repas placés, activités faites) ; du 15 décembre au 15 janvier, « Votre année en chiffres » (étoiles, repas, semaines parfaites, recettes préférées).
- **Préparer la semaine** : depuis l'accueil (la semaine prochaine du vendredi au dimanche) ou l'onglet Semaine, trois étapes : choisir les recettes (les courses se remplissent, placard à part), placer les repas (créneaux libres proposés d'office, les soirs d'abord), cocher les jours des séances de chacun (objectif rappelé). Un récapitulatif mène à la semaine ou aux courses.
- **Espace enfants** : pour un profil sans compte, un objectif de « petites tâches » par semaine (Réglages) qui rapporte des étoiles comme le sport ; les tâches se confient dans un créneau (Tâche, pour l'enfant). Depuis l'accueil, « Ouvrir l'espace de Lina » montre à l'enfant, en grand : ses étoiles, ce qu'il a à faire aujourd'hui avec un bouton « J'ai fini ! », la suite de la semaine et ses badges (dont « 10 petites tâches »).
- **Ergonomie** : dans Courses, le « Mode magasin » garde l'écran allumé, replie le panier, affiche une barre de progression et range le champ d'ajout derrière un bouton « + » (retenu 3 heures). La liste est compacte : 12 articles visibles sur un S21, rayons compris. On glisse un article vers la droite pour le cocher, vers la gauche pour le retirer. Quand on coche, un message gris « Coché : Lait » reste 10 secondes en bas de l'écran, avec « Annuler » (mauvaise ligne) et une croix pour le fermer. Les suppressions se font en un appui, avec « Annuler » dans le message ; la confirmation reste pour ce qui est irréversible (code d'invitation, accès, retrait d'un membre). Petites vibrations à la coche et à l'étoile (Réglages › Apparence). Réglages rangés en rubriques. Appui long sur l'icône de l'appli installée : « Ajouter aux courses », « Ma semaine ». Vérifié avec un texte agrandi à 130 %.
- **Placard** : sel, poivre, huile, épices… sont « toujours à la maison ». Ils ne partent pas dans les courses quand une recette est ajoutée au menu : un rappel « Placard à vérifier : huile, curry » s'affiche à la place, et la fiche de la recette les marque « placard ». La liste, commune à la famille, se règle dans Famille et réglages. « Huile » couvre aussi « Huile d'olive ». On peut toujours les ajouter à la main.
- **Famille** : invitation par code à 6 caractères, liste des adresses Google autorisées, profils enfants sans compte, objectifs, couleurs et installation sur le téléphone. On peut retirer de la famille une personne qui a un compte : elle perd l'accès aussitôt.
- **Sauvegarde Obsidian** : chaque recette et chaque semaine deviennent une note Markdown envoyée dans un dossier Dropbox de votre choix, par exemple dans votre coffre Obsidian. Il y a aussi une note d'accueil qui relie tout et un JSON complet pour une restauration future. La sauvegarde est automatique une fois par jour à l'ouverture de l'appli sur le téléphone connecté, ou manuelle. Seuls les fichiers modifiés sont renvoyés. Une copie .zip est aussi téléchargeable.
- **Restauration** : « Restaurer depuis Dropbox » ou « Restaurer depuis un fichier » (la copie .zip ou le fichier `sauvegarde.json`) montre d'abord ce que contient la sauvegarde (date, recettes absentes, semaines). Deux choix : ajouter seulement les recettes manquantes, ou tout restaurer (recettes, menus, agenda, profils enfants, activités). Rien n'est supprimé, la liste de courses n'est pas touchée. « Importer des recettes Obsidian (.md) » crée une recette par note, qu'elle vienne de la sauvegarde ou soit écrite à la main (un titre, une section « Ingrédients », une section « Étapes » ou « Préparation »).

### Look

Style « Doux et chaleureux » : fond crème, accent terracotta, tuiles pastel, police ronde (Nunito), grands arrondis et ombres légères.
- **Mode nuit :** il suit le réglage du téléphone, ou se force dans Famille > Apparence. Ce réglage est propre à chaque téléphone.
- **Animations discrètes :** l'écran glisse en fondu au changement d'onglet, les fenêtres montent avec un léger rebond, la coche se dessine dans les courses, et les étoiles s'allument. Elles sont coupées si le téléphone demande moins d'animations.
- **Thèmes de saison :** Famille > Apparence > Thème, choix manuel propre à chaque téléphone, en clair comme en sombre. Hiver (flocons suspendus, congère, sapins enneigés, bonhomme de neige), Printemps (guirlande de fleurs, herbe, cerisier, tulipes, pétales), Pâques (fanions, œufs dans l'herbe, lapin, poussin, confettis), Été (vagues, palmier, parasol, reflets de soleil et lucioles la nuit), Halloween (lampions citrouilles, arbre nu, chauve-souris, feuilles), Noël (guirlande et branches de sapin, figurines de bois rouges, sapins, neige). Options : « Décor animé », « Petits sons » (coche, étoile gagnée, propres à chaque thème) et « Aussi un son léger à chaque bouton ». Tout est dessiné et synthétisé par le téléphone, sauf les grelots de Noël : un court enregistrement (1 s, 18 Ko, `src/ui/grelots.mp3`), gardé hors ligne avec l'appli.

## Mise en route (environ 20 minutes, une seule fois)

### 1. Créer le projet Firebase (gratuit)

1. Aller sur <https://console.firebase.google.com>, puis **Créer un projet**, par exemple `notre-semaine`. Google Analytics n'est pas nécessaire.
2. **Authentication** : cliquer sur **Commencer**, choisir **Google** comme méthode de connexion, l'activer, renseigner l'e-mail d'assistance, puis **Enregistrer**.
3. **Firestore Database** : cliquer sur **Créer une base de données**, choisir l'édition Standard et un emplacement européen (par exemple `europe-west9`, Paris), puis le **mode production**.
4. **Liste d'accès** (seules ces adresses Google pourront utiliser l'appli) : dans Firestore, onglet **Données**, **Commencer une collection**. ID de collection : `config`, puis **Suivant**. ID du document : `acces`. Ajouter un champ nommé `emails`, de type **array**, avec une valeur de type **string** par adresse Google de la famille, en minuscules. **Enregistrer**. Les adresses suivantes s'ajoutent ensuite depuis l'appli (Réglages, carte « Accès à l'appli »). Cette liste reste dans votre base : elle n'apparaît pas sur GitHub.
5. Dans Firestore, onglet **Règles** : remplacer le contenu par celui du fichier [`firestore.rules`](firestore.rules), puis **Publier**. Sans cette étape, l'appli est refusée partout. C'est normal : la base est fermée par défaut. Sans le document `config/acces` de l'étape 4, personne n'entre non plus.
6. Ouvrir **Paramètres du projet** (roue dentée), section **Vos applications**, cliquer sur l'icône **Web `</>`**, donner un nom, puis **Enregistrer l'application**. Garder sous la main les valeurs `apiKey`, `authDomain`, `projectId`, `appId` et `messagingSenderId`. Elles ne sont pas secrètes : ce sont les règles Firestore qui protègent les données.

### 2. Publier l'appli : option A, sans rien installer (GitHub Pages)

1. Créer un dépôt GitHub, par exemple `notre-semaine`, et y mettre ce code. Le dépôt doit être public pour que GitHub Pages soit gratuit.
2. Dans le dépôt, ouvrir **Settings > Pages**, puis choisir **Source : GitHub Actions**.
3. Ouvrir **Settings > Secrets and variables > Actions**, onglet **Variables**, et créer les 5 variables `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID` et `VITE_FIREBASE_MESSAGING_SENDER_ID` avec les valeurs de l'étape 1.5.
4. Dans Firebase, ouvrir **Authentication > Paramètres > Domaines autorisés** et ajouter `votre-pseudo.github.io`.
5. Relancer le workflow (onglet **Actions**, puis **Déploiement GitHub Pages** et **Run workflow**). L'appli est en ligne sur `https://votre-pseudo.github.io/notre-semaine/`.

### 2 bis. Publier l'appli : option B, depuis un ordinateur (Firebase Hosting)

Prérequis : [Node.js](https://nodejs.org) 24 ou plus.

```bash
npm install
cp .env.example .env.local   # puis coller les valeurs de l'étape 1.5
npm install -g firebase-tools
firebase login
firebase use --add            # choisir le projet créé à l'étape 1
npm run deploy                # publie l'appli ET les règles Firestore
```

L'appli est en ligne sur `https://<id-du-projet>.web.app`. Ce domaine est autorisé d'office pour la connexion Google.

### 2 ter. Sauvegarde Dropbox (optionnelle, gratuite, environ 5 minutes)

1. Aller sur <https://www.dropbox.com/developers/apps> et cliquer sur **Create app**.
2. Choisir **Scoped access**, puis **Full Dropbox** pour pouvoir écrire dans votre coffre Obsidian. Donner un nom unique, par exemple `notre-semaine-famille-dupont`.
3. Onglet **Permissions** : cocher `files.content.write` et `files.content.read` (lecture, pour « Restaurer depuis Dropbox »), puis **Submit**. Si Dropbox était déjà connecté avant d'ajouter la lecture : « Déconnecter Dropbox » puis « Connecter Dropbox » sur le téléphone.
4. Onglet **Settings** :
   - dans **OAuth 2 > Redirect URIs**, ajouter l'adresse exacte de l'appli **avec le `/` final**, par exemple `https://votre-pseudo.github.io/notre-semaine/` ou `https://<id-du-projet>.web.app/` ;
   - laisser **Allow public clients (Implicit Grant & PKCE)** sur *Allow* ;
   - copier l'**App key**. Elle n'est pas secrète. Ne pas utiliser l'*App secret*.
5. Renseigner la clé : variable GitHub `VITE_DROPBOX_APP_KEY` (option A) ou ligne `VITE_DROPBOX_APP_KEY=` de `.env.local` (option B), puis republier.
6. Dans l'appli, menu Famille, carte **Sauvegarde Obsidian (Dropbox)** : indiquer le dossier, par exemple `/Obsidian/Mon coffre/Notre semaine`, puis **Connecter Dropbox**. La première sauvegarde part aussitôt.

Contenu du dossier : `Notre semaine.md` (accueil), `Recettes/*.md`, `Semaines/2026-S51.md`… et `.notre-semaine/sauvegarde.json`. La sauvegarde va de l'appli vers Dropbox : une note modifiée dans Obsidian est réécrite à la sauvegarde suivante. Les autres fichiers du dossier ne sont jamais touchés. La connexion Dropbox reste sur le téléphone qui l'a faite. Le jeton ne quitte pas l'appareil.

### 3. Installer sur les téléphones

1. Sur le premier téléphone, ouvrir l'adresse dans Chrome, se connecter avec Google, puis **Créer notre famille**.
2. Installer l'appli depuis le menu Famille (icône en haut à droite) avec **Installer l'appli**. Sinon, dans Chrome : menu ⋮, puis **Ajouter à l'écran d'accueil**.
3. Dans le menu Famille, **Partager** ou **Copier** l'invitation. Le lien contient le code.
4. Sur le second téléphone, ouvrir le lien, se connecter, puis **Rejoindre**. Le code est déjà rempli.

## Développement

```bash
npm install
npm run dev          # avec un vrai projet Firebase (.env.local)
```

Pour travailler sans toucher aux vraies données, il faut utiliser les émulateurs Firebase. Ils demandent Java 11 ou plus et `firebase-tools`.

```bash
npm run emulators                         # terminal 1
VITE_USE_EMULATORS=true npm run dev       # terminal 2 : un bouton « Connexion de test » apparaît
```

Tests :

```bash
npm test             # unités : lecture des ingrédients, rayons, semaines, étoiles
npm run test:rules   # règles de sécurité (émulateurs lancés)
npm run test:e2e     # deux téléphones simulés, Papa et Maman (émulateurs + dev lancés, Playwright installé)
npm run test:e2e-backup   # sauvegarde Dropbox simulée (dev lancé avec VITE_DROPBOX_APP_KEY=test-key)
npm run test:e2e-v12      # fréquences, glisser-déposer au doigt, photo, activités, semaine compacte
npm run test:e2e-lot1     # courses sans quantités, filtres, activités personnalisées, graphique des étoiles
npm run test:e2e-lot2     # catalogue d'idées de recettes, Miam composé, courses regroupées
npm run test:e2e-lot5     # autocomplétion des courses et historique partagé (deux téléphones)
npm run test:e2e-lot6     # accès sur invitation (liste d'adresses) et changement du code d'invitation
npm run test:e2e-lot7a    # thèmes Noël et Hiver : palette, guirlande, neige, sons, animations réduites
npm run test:e2e-lot7b    # thèmes Printemps, Pâques, Été, Halloween : décors, sons par thème, son de bouton
npm run test:e2e-lot8     # placard, quantités dans les courses, retrait d'un membre, aide « Accès réservé »
npm run test:e2e-lot9     # fêtes et badges (deux téléphones), restauration (fichier, Dropbox simulé), import de notes Obsidian
npm run test:e2e-lot11    # « Quoi de neuf », rappel de sauvegarde, journal d'erreurs, version
npm run test:e2e-lot12    # glisser, « Annuler », mode magasin, vibrations, rubriques, raccourcis, texte à 130 %
npm run test:e2e-lot13    # Aujourd'hui, « Je pars faire les courses » (deux téléphones), bilans de la semaine et de l'année
npm run test:e2e-lot14    # « Préparer la semaine » : menu, placement proposé des repas, séances
npm run test:e2e-lot15    # espace enfants : petites tâches, « J'ai fini ! », étoiles, badges, accessibilité
npm run test:e2e-lot16    # courses compactes (nombre de lignes à l'écran), sorties de l'année, soirée sans écran
npm run test:e2e-messages  # petit message au-dessus des fenêtres ouvertes (S21 et A37, texte à 130 %)
npm run test:a11y         # contrôle d'accessibilité automatique (axe-core, WCAG 2.1 AA) : chaque écran, chaque thème, clair et sombre
```

### Fiabilité

- **Tests avant chaque publication** : sur GitHub, chaque envoi sur `main` lance les tests unitaires, les tests des règles de sécurité et tous les scénarios ci-dessus (trois groupes en parallèle, environ 5 minutes). L'appli n'est publiée que si tout est vert. Une demande de modification (pull request) est seulement testée.
- **Dependabot** propose une fois par mois les mises à jour des dépendances, regroupées. On fusionne la demande quand ses tests sont verts.
- **Journal d'erreurs** : une erreur sur un téléphone de la famille est notée dans Firestore (`families/{id}/erreurs`, 10 au plus par ouverture) et visible dans Réglages, avec la personne, le modèle de téléphone et la version. Un écran « Oups » remplace l'écran blanc.
- **Rappel de sauvegarde** quand la dernière sauvegarde Dropbox a plus de 7 jours.
- **« Quoi de neuf »** après chaque mise à jour (`src/lib/changelog.ts` : ajouter une entrée en tête à chaque lot).
- **Offre gratuite Spark de Firebase** : à garder, sans carte bancaire. En cas de dépassement des quotas (50 000 lectures et 20 000 écritures par jour), l'appli est bloquée jusqu'au lendemain, mais aucune facture n'est possible. Le graphique et les badges se lisent dans un résumé (`meta/badges`) pour ménager ce quota.

## Organisation du code

```
src/
  lib/          logique pure et testée : ingrédients (lecture, unités, rayons), semaines ISO, étoiles, notes Markdown, recettes d'exemple
  data/         Firebase : écritures (actions.ts), abonnements temps réel (store.tsx) ; Dropbox (dropbox.ts) et sauvegarde (backup.ts)
  screens/      les écrans : Recettes, Semaine, Courses, Sport, Famille, Accueil
  ui/           composants communs : feuilles, messages, icônes, installation, thèmes (theme.ts), décor animé (Ambiance.tsx), dessins (Decor.tsx), sons (sounds.ts)
firestore.rules règles de sécurité (adresses autorisées seulement ; seuls les membres d'une famille accèdent à ses données)
```

Modèle de données Firestore :

```
users/{uid}                          → famille de l'utilisateur
invites/{code}                       → code d'invitation → famille
families/{id}                        → nom, membres (objectifs, couleurs), code, rayons appris, placard
families/{id}/recipes/{id}           → nom, catégorie, durée, personnes, ingrédients, étapes
families/{id}/menu/{id}              → recette au menu d'une semaine + ce qu'elle a ajouté aux courses
families/{id}/agenda/{id}            → élément placé dans un créneau (repas, sport, étirements, tâche)
families/{id}/shopping/{article}     → un document par article : les quantités s'additionnent de façon atomique
families/{id}/meta/backup            → date, auteur et nombre de notes de la dernière sauvegarde Dropbox
families/{id}/meta/historique        → articles ajoutés à la main (nombre de fois, dernière fois), pour les suggestions
families/{id}/meta/badges            → compteurs des semaines terminées (séances, semaines parfaites, séries), étoiles par semaine et badges obtenus
families/{id}/erreurs/{id}           → journal d'erreurs des téléphones (lisible dans Réglages)
families/{id}/meta/courses           → qui fait les courses en ce moment (bandeau chez les autres)
config/acces                         → adresses Google autorisées (créé dans la console, puis géré depuis l'appli)
```

## Pistes mises de côté

Décidées avec la famille, à reprendre plus tard si besoin :

- **Notifications** (« il te manque une séance ») : possibles gratuitement avec Firebase Cloud Messaging, mais il faut installer l'appli sur le téléphone. Mises de côté.
- **Thème automatique selon la date** (Noël en décembre, Pâques calculé chaque année…) : plus tard. Le choix manuel reste.
- **Test au lecteur d'écran** (TalkBack) : plus tard. Le contrôle automatique d'accessibilité est fait.
- **Pistes de fonctionnement** (proposées en décembre 2026, pas retenues pour l'instant) : reprendre la semaine précédente en un geste, proposer un menu (favoris et réguliers pas mangés depuis 2 à 3 semaines), liste d'articles habituels, import d'une recette depuis un site (relais gratuit nécessaire), avis 👍/👎 sur les recettes, bouton « Ajouter à Google Agenda ».
- **Import de recettes depuis un tableur** : annulé.
- **Application Android (APK)**, quand l'appli bougera moins : possible sans passer par le Play Store. Le plus simple est une enveloppe (TWA, avec PWABuilder ou Bubblewrap) qui affiche l'appli en ligne : les mises à jour continuent d'arriver toutes seules. Une version entièrement embarquée (Capacitor) demanderait de réinstaller un APK sur chaque téléphone à chaque évolution, et de refaire la connexion Google. À vérifier le moment venu : les règles d'Android pour installer un APK hors Play Store.
- **Play Store et ouverture à d'autres familles** : seulement en cas d'industrialisation. Il faudrait alors une conformité RGPD (consentement, suppression de compte) et surveiller le quota gratuit Firebase. Emballage en TWA, 25 $ une seule fois.
