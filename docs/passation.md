# Passation Gaspalli — 31 décembre 2026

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

1. Implémenter la demande, puis vérifier : `npx tsc --noEmit` et `npx jest` (459 tests au vert aujourd'hui).
   Logique métier pure dans `src/domain/*.ts` avec tests dans `__tests__/`.
2. Pour voir un écran : `EXPO_OFFLINE=1 CI=1 npx expo start --web --port 8081` puis capture Playwright
   (Chromium déjà installé ; mettre `localStorage['gaspalli.settings'] = {"onboardingDone":true,"notificationPromptDone":true}`).
   Lancer le serveur web régénère aussi les routes typées après ajout d'un écran.
3. Commit + push sur la branche **`claude/adoring-babbage-tup5sd`** (jamais d'autre branche, pas de PR sauf demande).
   Fin de message de commit :
   ```
   Co-Authored-By: <attribution de la session en cours>
   Claude-Session: <lien de la session en cours>
   ```
4. Chaque push lance un **build de test** (workflow `android-release.yml`, un push plus récent annule le précédent).
   Suivre : `gh api "repos/SAD3S/Gaspali/actions/runs?per_page=2" --jq '.workflow_runs[]|[.id,.status,.conclusion,.head_sha[0:7]]|@tsv'`
5. **Demander au user avant de publier une version.** Quand il dit oui :
   ```
   gh api -X POST repos/SAD3S/Gaspali/actions/workflows/android-release.yml/dispatches \
     -f ref=claude/adoring-babbage-tup5sd -f inputs[version]=X.Y.Z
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
| Photos | `src/components/ui/ProductAvatar.tsx`, `src/domain/productImage.ts` (`chooseImage`, `isOffImage`) |
| Notifications | `src/services/notifications.ts`, `src/domain/notifications.ts` (`planNotifications`), `src/features/notifications/NotificationManager.tsx` |
| Dialogues / snackbar | `src/components/ui/Dialog.tsx` (`showDialog`), `useSnackbar()` (avec « Annuler ») |
| Notes de version | `docs/release-notes.md` (corps des releases GitHub) |

## 4. Où on en est

Dernière version publiée : **v0.9.7** (audit en 7 lots, nouveau design). Depuis, sur la branche
`claude/adoring-babbage-tup5sd` : ajout en une phrase, point du frigo, choix du repas à deux, widgets actifs. **Pas
encore publié** : demander au user. `docs/release-notes.md` est prêt pour la 0.9.8.

Principes à garder :
- `src/domain/freshness.ts` (`assess`, `isUnsafe`, `needsDate`) est la **seule** règle d'urgence. Ne jamais inciter à
  manger un produit dont la date limite est passée.
- Pas de nouvelle colonne synchronisée sans nécessité : l'état partagé léger est dans `events.detail` (JSON) :
  faits d'une action (`progress.ts`), prise en charge (`claims.ts`), boîte (`boxes.ts`).
- Aucun chiffre sans source : le CO₂ a été retiré pour cette raison.
- `useLiveQuery` vient de `@/db/useLiveQuery` (données dès le premier affichage), pas de drizzle.

| Nouveautés | Fichiers |
|---|---|
| Couleurs des deux thèmes, teintes de rayon | `src/theme/tokens.ts` (contrastes vérifiés par `__tests__/theme.test.ts`) |
| Dessins (papier découpé, sans contour, deux tons, lumière en haut à gauche) | `src/art/*.ts` (formes pures), affichées par `src/components/ui/Art.tsx` ; `artSvg` pour les widgets |
| Pommier du mois | `src/domain/tree.ts`, `src/features/progress/{AppleTree,GrowthLine}.tsx` (calculé depuis l'historique, rien de stocké) |
| État du frigo, tri | `src/domain/situation.ts`, `app/tri.tsx`, `src/features/inventory/useFinish.tsx` |
| Ronde des dates, durées apprises | `app/verifier.tsx`, `src/features/scan/useDateReader.ts`, `src/domain/learnedShelf.ts` |
| Progrès, défi, régularité | `src/domain/progress.ts`, `src/domain/achievements.ts`, `app/progres.tsx` |
| Formules de sauvetage | `src/domain/rescueFormulas.ts` |
| Fin de recette | `src/features/recipes/CookedSheet.tsx` |
| Ordre du magasin | `src/domain/aisles.ts`, `src/features/shopping/AislesSheet.tsx` |
| Boîtes à restes | `src/domain/boxes.ts`, `app/boites.tsx`, `app/boite/[n].tsx` |
| Ajout en une phrase | `src/domain/phraseInput.ts` (découpage, quantités, dates, rayons), `app/ajout.tsx` |
| Point du frigo | `src/domain/checkup.ts`, `src/features/checkup/`, `app/point.tsx` ; réponse `{seen:true}`, et `late` dans les faits d'un produit noté après coup |
| « On mange quoi ? » | `src/domain/dinner.ts`, `src/db/dinnerRepo.ts`, `src/features/dinner/`, `app/diner.tsx` ; propositions et réponses dans `events.detail` (`{menu}`, `{pick}`), l'id de la proposition est celui du repas |
| Gestes sur le widget | `src/widgets/gestures.ts` (mis de côté app fermée), `applyGestures.ts` (appliqués à l'ouverture, à l'heure du geste) |
| Premier lancement | `app/bienvenue.tsx`, `src/data/starters.ts` |

## 5. À vérifier sur un vrai téléphone

Développé et vérifié par tests et sur le web seulement : lecture continue des dates à la caméra, photo unique du scan,
boutons des widgets, choix du repas entre deux téléphones,
étiquettes QR (impression, scan, ouverture depuis l'appareil photo), rappels, widgets, gestes de glissement,
« Je m'en occupe » entre deux téléphones, thème clair.

## 6. Pièges déjà rencontrés

- jest : `jest.setup.js` mocke `ThreadBackground`. Un composant importé par `src/components/ui/index.ts` ne doit pas utiliser reanimated.
- Les Pressable imbriqués (bouton dans bouton) cassent sur le web : utiliser un `View` quand ce n'est pas cliquable.
- Les codes EAN des tests doivent avoir une clé de contrôle valide.
- Ordre des catégories par mots-clés dans `receiptMatch.ts` : les conserves avant le frais, le frais avant les boissons.
- Sur le web, l'API Open Food Facts n'est pas joignable sans l'environnement « Gaspali ».
