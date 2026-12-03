# Passation Gaspalli — 3 décembre 2026

À lire en entier au début de la nouvelle conversation. Elle reprend le travail là où on s'est arrêtés.

## 1. Le projet en bref

- **Gaspalli** : appli anti-gaspillage (inventaire du frigo, scan code-barres et ticket de caisse, courses,
  recettes, défis/badges, bilan du mois). Utilisée par Quentin et sa copine (même foyer, 2 téléphones Android).
- **Stack** : Expo SDK 58, React Native 0.88, TypeScript strict, Expo Router (routes typées), SQLite + Drizzle
  (hors ligne d'abord) synchronisé avec Supabase, react-native-reanimated, react-native-gesture-handler,
  react-native-svg, react-native-android-widget.
- **Langue** : interface et messages au user **en français, avec tutoiement**. Commentaires du code en français.
- **Mascotte** : Pépin (src/components/brand).

## 2. Façon de travailler (à respecter)

1. Implémenter la demande, puis vérifier : `npx tsc --noEmit` et `npx jest` (370 tests au vert aujourd'hui).
   Logique métier pure dans `src/domain/*.ts` avec tests dans `__tests__/`.
2. Pour voir un écran : `EXPO_OFFLINE=1 CI=1 npx expo start --web --port 8081` puis capture Playwright
   (Chromium déjà installé ; mettre `localStorage['gaspalli.settings'] = {"onboardingDone":true,"notificationPromptDone":true}`).
   Lancer le serveur web régénère aussi les routes typées après ajout d'un écran.
3. Commit + push sur la branche **`ccr-36eb524a-4a8l0c`** (jamais d'autre branche, pas de PR sauf demande).
   Fin de message de commit :
   ```
   Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
   Claude-Session: <lien de la session en cours>
   ```
4. Chaque push lance un **build de test** (workflow `android-release.yml`, un push plus récent annule le précédent).
   Suivre : `gh api "repos/SAD3S/Gaspali/actions/runs?per_page=2" --jq '.workflow_runs[]|[.id,.status,.conclusion,.head_sha[0:7]]|@tsv'`
5. **Demander au user avant de publier une version.** Quand il dit oui :
   ```
   gh api -X POST repos/SAD3S/Gaspali/actions/workflows/android-release.yml/dispatches \
     -f ref=ccr-36eb524a-4a8l0c -f inputs[version]=X.Y.Z
   ```
   puis, une fois le run terminé, donner le **lien direct** :
   `https://github.com/SAD3S/Gaspali/releases/download/vX.Y.Z/gaspalli-X.Y.Z.apk`
6. GitHub : seulement `gh api` (REST). Les commandes `gh pr`, `gh release list`… et les outils MCP GitHub ne marchent pas.
7. L'environnement cloud **« Gaspali »** autorise Open Food Facts (world., search., images., prices.openfoodfacts.org)
   pour tester les vraies réponses. Supabase : clé dans l'environnement « Default » (api.supabase.com).

## 3. Repères dans le code

| Sujet | Fichiers |
|---|---|
| Base locale | `src/db/schema.ts`, `src/db/migrations.ts` (PRAGMA user_version, **v9**), `src/db/*Repo.ts` |
| Sync Supabase | `SYNCED_TABLES`, `supabase/migrations/*.sql`, `supabase/setup.sql` régénéré par `UPDATE_SETUP=1 npx jest __tests__/supabaseSetup.test.ts` |
| Réglages appareil | `src/features/settings/settings.ts` (`useSettings`, `updateSettings`), écran `app/reglages.tsx` (composant `Row` avec interrupteur) |
| Inventaire | `app/(tabs)/inventaire.tsx`, carte glissable `src/features/inventory/SwipeableItem.tsx` |
| Fiche produit | `app/produit/[id].tsx` (consommer en partie, congeler, photo, renommer…) |
| Règles inventaire | `src/domain/inventory.ts` (`consumePartially`, `freezerExtension`…), `src/domain/quantity.ts` (`changeUnit`, `roundForUnit`) |
| Scan code-barres | `app/scan.tsx`, `src/features/scan/*` (ConfirmSheet, FinishSheet…), `src/services/openFoodFacts.ts` |
| Scan de ticket | `app/ticket.tsx`, `src/domain/receipt.ts` (`splitPack`, `parseReceipt`), `src/domain/receiptMatch.ts` (abréviations, marques, `expandLabel`, `matchReceiptLabel`), `src/domain/receiptReview.ts` (`buildReview`) |
| Photos | `src/components/ui/ProductAvatar.tsx`, `src/domain/productImage.ts` (`chooseImage`, `pickImage`, `isOffImage`), `src/services/productImages.ts` (recherche par nom, cache) |
| Notifications | `src/services/notifications.ts`, `src/domain/notifications.ts` (`planNotifications`), `src/features/notifications/NotificationManager.tsx` |
| Dialogues / snackbar | `src/components/ui/Dialog.tsx` (`showDialog`), `useSnackbar()` (avec « Annuler ») |
| Notes de version | `docs/release-notes.md` (corps des releases GitHub) |

## 4. Où on en est

Dernières versions publiées : **v0.9.4** (unités, noms du ticket, glissement moins sensible) et **v0.9.5**.

Poussé depuis, **pas encore publié** (le user doit dire oui pour la **v0.9.6**) :
- Photos par nom réparées : l'ancienne recherche Open Food Facts (`cgi/search.pl`) exige maintenant une
  connexion ; on utilise `search.openfoodfacts.org/search?q=<nom> countries:"en:france"`, le produit dont le nom
  **commence** par le mot principal, le plus scanné. URL de la photo construite depuis `images.selected.front`.
- Réglage **« Photos Open Food Facts »** (`offPhotos`, activé par défaut). La photo prise soi-même passe
  toujours avant ; elle reste sur le téléphone (non synchronisée).
- Noms du ticket : sigles de 2 lettres inconnus retirés, « Riz cantonais », « Barista avoine », légumes en cl → bocal
  au placard, fromages (cantal…), « Sauce tomate », accents, rayon donné par le 1er mot (jus → boissons).

À faire aussi : mettre à jour `docs/release-notes.md` (« Nouveautés à tester ») pour 0.9.4 → 0.9.6 avant la
prochaine publication.

## 5. Prochaine tâche : les points 1, 2, 3 et 4 validés par le user

Faire un commit par point, tester (jest/tsc + capture web quand c'est visuel), pousser, puis proposer la publication.

### 1. Vibration au seuil du glissement
- Dans `SwipeableItem.tsx` (ReanimatedSwipeable, `leftThreshold/rightThreshold = 110`, `friction 1.8`,
  `dragOffsetFromLeft 32`) : déclencher `Haptics.impactAsync(Light)` (expo-haptics, déjà installé) **au moment où la
  traduction franchit le seuil**, et une petite vibration quand on revient en dessous. Utiliser
  `useAnimatedReaction` sur la traduction + `runOnJS`. Bonus : le panneau d'action (icône/texte) grossit ou se colore
  plus franchement une fois le seuil passé, pour que ce soit visible aussi.

### 2. Boutons dans les notifications
- Notifications locales expo-notifications. Créer une catégorie avec
  `Notifications.setNotificationCategoryAsync('produit', [Consommé, Jeté, +2 jours])` (actions sans ouvrir l'appli
  si possible : `opensAppToForeground: false`), mettre `categoryIdentifier` + `data.itemId` sur les notifications
  d'un produit dans `planNotifications`/`notifications.ts`.
- Gérer la réponse dans `NotificationManager.tsx` (`addNotificationResponseReceivedListener`) : `setStatus(id,
  'consomme'|'jete')` ou repousser la date de 2 jours (`updateItem`), puis replanifier les notifications.
- Les notifications regroupées (plusieurs produits) n'ont pas de boutons : seulement celles d'un seul produit.
- Attention : l'action en arrière-plan sur Android nécessite que la base SQLite soit ouvrable sans l'UI ;
  vérifier, sinon ouvrir l'appli (`opensAppToForeground: true`) et faire l'action au démarrage.

### 3. Scanner plusieurs codes-barres d'affilée
- Dans `app/scan.tsx` : un mode « Plusieurs produits » (bascule visible). Chaque code scanné est ajouté à une liste
  en bas de l'écran (nom, photo, quantité, date estimée modifiable), avec vibration et anti-doublon (même code
  scanné 2 fois = quantité +1). Un bouton « Tout ajouter (n) » enregistre tout d'un coup, avec « Annuler » dans la
  snackbar. Réutiliser la logique de `ConfirmSheet` (recherche OFF, dernier prix payé, date estimée, « Déjà au frigo »).

### 4. Consommer en un geste
- Sur la carte d'inventaire (`ProductCard` / `SwipeableItem`), pour les unités au compte (pièce, pot, tranche,
  filet…) : petit bouton « −1 » (cible tactile ≥ 44 px, `MIN_TOUCH`). À 1 → marque consommé (avec Annuler).
- Appui long sur la carte → feuille « J'en ai pris un peu » (réutiliser la feuille de consommation partielle de
  la fiche produit, `consumePartially` + `roundForUnit`).
- Ne pas gêner le glissement ni le toucher qui ouvre la fiche (Pressable de gesture-handler dans ProductCard).

## 6. Pièges déjà rencontrés

- jest : `jest.setup.js` mocke `ThreadBackground` et `useProductImage` (pas de réseau dans les tests).
- Les Pressable imbriqués (bouton dans bouton) cassent sur le web : utiliser un `View` quand ce n'est pas cliquable.
- Les codes EAN des tests doivent avoir une clé de contrôle valide.
- Ordre des catégories par mots-clés dans `receiptMatch.ts` : les conserves avant le frais, le frais avant les boissons.
- Sur le web, l'API Open Food Facts n'est pas joignable sans l'environnement « Gaspali ».
