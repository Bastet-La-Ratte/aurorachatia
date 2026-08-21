# Réparer la génération d'images

## Ce qui se passe

Le bouton "Image" du chat appelle bien le serveur, mais la requête envoyée au service d'images IA est mal formée, donc elle est rejetée avant même de produire une image. Deux problèmes dans le même appel :

1. La clé IA est envoyée dans un en-tête non reconnu (`Lovable-API-Key`) au lieu de l'en-tête d'autorisation standard → réponse 401.
2. Le corps de la requête utilise le format `prompt`, alors que le modèle choisi (Gemini image) attend un format `messages` + `modalities`. Avec `prompt`, la réponse ne contient aucune image.

Un quota consommé n'est pas la cause : le quota est décompté avant l'appel, ce qui veut dire qu'un échec technique brûle quand même une image du quota quotidien.

## Correctifs

1. **Authentification** : envoyer la clé via `Authorization: Bearer …` (dans `images.server.ts`, et vérifier aussi `ai-gateway.server.ts` pour le chat).
2. **Format de requête** : construire le corps attendu par le modèle Gemini image (`messages` + `modalities: ["image","text"]`), et lire l'image dans `data[0].b64_json`.
3. **Quota juste** : ne décompter l'image qu'après une génération réussie, ou re-créditer en cas d'échec, pour ne pas pénaliser l'utilisateur.
4. **Messages d'erreur clairs** : remonter le message réel du service (crédits épuisés, prompt refusé par la modération, limite de débit) au lieu d'un « La génération d'image a échoué » générique.
5. **Vérification** : après correction, lancer une vraie génération depuis le chat connecté et confirmer que l'image s'affiche et se sauvegarde dans l'historique.

## Détails techniques

- `src/lib/images.server.ts` : en-tête `Authorization`, corps `{ model, messages:[{role:"user",content:prompt}], modalities:["image","text"] }`, parsing `data[0].b64_json` inchangé, upload + URL signée inchangés.
- Ordre : appel IA d'abord, `consumeQuota(userId, "image")` seulement sur succès (le contrôle de dépassement reste avant l'appel, en lecture seule).
- `src/lib/ai-gateway.server.ts` : aligner l'en-tête d'auth du chat sur `Authorization: Bearer`.
- Aucun changement de schéma base de données.
