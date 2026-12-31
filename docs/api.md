# Référence de l'API REST

Base : `/api`. Toutes les réponses sont en JSON (`application/json`), sauf
`204 No Content`.

## Authentification

Le jeton JWT n'est **jamais** renvoyé dans le corps de la réponse : il est
déposé dans un cookie `HttpOnly; SameSite=Strict; Path=/` (et `Secure` si
`COOKIE_SECURE=true`). Le JWT est signé en HS256 avec :

- `sub` : identifiant de l'utilisateur ;
- `role` : rôle au moment de l'émission (l'API relit toujours le rôle et le
  statut actifs en base à chaque requête) ;
- `iss` : `securetask-api`, `aud` : `securetask-web` ;
- expiration : `JWT_EXPIRES_IN` (1 h par défaut).

Pour les clients non-navigateurs (tests, scripts), l'en-tête
`Authorization: Bearer <jeton>` est également accepté.

### Format d'erreur

```json
{
  "error": "ValidationError",
  "message": "Les données fournies sont invalides.",
  "details": [{ "field": "password", "message": "Le mot de passe doit contenir au moins 10 caractères" }]
}
```

| Statut | Signification |
|---|---|
| 400 | Corps invalide, JSON malformé, identifiant invalide, auto-verrouillage |
| 401 | Non authentifié, session expirée, identifiants incorrects |
| 403 | Rôle insuffisant ou origine non autorisée |
| 404 | Ressource introuvable (ou n'appartenant pas à l'utilisateur) |
| 409 | E-mail déjà utilisé |
| 413 | Corps > 16 Ko |
| 429 | Limitation de débit atteinte |
| 500 | Erreur interne (aucun détail technique renvoyé) |

---

## Santé

### `GET /api/health`

Public. Retourne `{ "status": "ok", "service": "securetask-api", "timestamp": "…" }`.

---

## Authentification — `/api/auth`

Limité à 10 requêtes par fenêtre de 15 minutes et par IP (configurable).

### `POST /api/auth/register`

Public. Crée un compte avec le rôle `user`.

```json
{ "name": "Alice Martin", "email": "alice@example.test", "password": "Str0ng!Passw0rd" }
```

Règles : nom 2–80 caractères, e-mail valide, mot de passe 10–128 caractères
avec minuscule, majuscule, chiffre et caractère spécial.

- `201` : `{ "user": { … } }` + cookie de session.
- `400` : validation ; `409` : e-mail déjà utilisé (insensible à la casse).

### `POST /api/auth/login`

Public.

```json
{ "email": "alice@example.test", "password": "Str0ng!Passw0rd" }
```

- `200` : `{ "user": { … } }` + cookie de session, `lastLoginAt` mis à jour.
- `401` : identifiants invalides ou compte désactivé (message identique,
  raison consignée dans l'audit).

### `POST /api/auth/logout`

- `204` : cookie effacé, événement `auth.logout` consigné si la session était valide.

### `GET /api/auth/me`

Authentifié. Retourne `{ "user": { … } }` ou `401`.

---

## Tâches — `/api/tasks`

Toutes les routes exigent une session valide. Chaque utilisateur ne voit et
ne modifie **que ses propres tâches** ; l'accès à la tâche d'un autre renvoie
`404` (pas de divulgation d'existence).

### `GET /api/tasks`

Paramètres de requête optionnels :

| Paramètre | Valeurs | Effet |
|---|---|---|
| `status` | `todo`, `in_progress`, `done` | Filtre par statut |
| `priority` | `low`, `medium`, `high` | Filtre par priorité |
| `search` | texte (80 car. max) | Recherche `LIKE` sur titre et description |

Réponse :

```json
{
  "tasks": [
    {
      "id": 1,
      "title": "Auditer pfSense",
      "description": "Vérifier les règles de la DMZ",
      "status": "in_progress",
      "priority": "high",
      "dueDate": "2027-01-15",
      "ownerId": 2,
      "createdAt": "2026-12-31T10:00:00.000Z",
      "updatedAt": "2026-12-31T10:00:00.000Z"
    }
  ],
  "stats": { "total": 1, "todo": 0, "inProgress": 1, "done": 0, "highPriorityOpen": 1 }
}
```

### `POST /api/tasks`

```json
{ "title": "Documenter l'API", "description": "…", "status": "todo", "priority": "medium", "dueDate": "2027-02-01" }
```

Seul `title` est obligatoire. `dueDate` accepte `null` ou `AAAA-MM-JJ`.
- `201` : `{ "task": { … } }`, audit `task.create`.

### `PATCH /api/tasks/:id`

Mise à jour partielle : au moins un champ parmi `title`, `description`,
`status`, `priority`, `dueDate`. `dueDate: null` efface l'échéance.
- `200` : `{ "task": { … } }`, audit `task.update`.
- `400` : corps vide/invalide ; `404` : tâche absente ou appartenant à un autre.

### `DELETE /api/tasks/:id`

- `204` : supprimée, audit `task.delete` ; `404` si introuvable ou non possédée.

---

## Administration des utilisateurs — `/api/users`

Réservé au rôle `admin` (`401` sans session, `403` pour un utilisateur simple).

### `GET /api/users?search=&limit=`

Retourne `{ "users": [ … ], "total": n }` (200 maximum). Aucun hash de mot
de passe n'est exposé.

### `PATCH /api/users/:id`

```json
{ "role": "admin", "isActive": false }
```

Au moins un champ est requis. Garde-fous :

- un administrateur ne peut ni se rétrograder ni se désactiver (`400 SelfLockout`) ;
- le dernier administrateur actif ne peut être rétrogradé, désactivé ou supprimé (`400 LastAdmin`) ;
- un compte désactivé ne peut plus se connecter et ses sessions existantes
  sont immédiatement rejetées (l'utilisateur est relu en base à chaque requête) ;
- audit `user.update` avec `changes` (ancienne/nouvelle valeur).

### `DELETE /api/users/:id`

- `204` : compte et tâches supprimés, audit `user.delete` (l'e-mail cible est conservé dans le journal).
- `400 SelfDelete` : impossible de supprimer son propre compte.
- `400 LastAdmin` : impossible de supprimer le dernier administrateur actif.

---

## Journal d'audit — `/api/audit-logs`

Réservé au rôle `admin`.

### `GET /api/audit-logs?action=&limit=`

- `action` : préfixe (`auth.`, `auth.login_failed`, `task.`, `user.`…), filtre `LIKE`.
- `limit` : 1 à 200 (100 par défaut).

Réponse : `{ "logs": [ … ], "total": n }`.

Actions journalisées : `auth.register`, `auth.login`, `auth.login_failed`,
`auth.logout`, `task.create`, `task.update`, `task.delete`, `user.update`,
`user.delete`. Les mots de passe, hashes et jetons ne sont jamais écrits
dans le journal.

---

## Exemple rapide (curl)

```bash
# Connexion et sauvegarde du cookie
curl -c cookies.txt -H "Content-Type: application/json" \
  -d '{"email":"admin@securetask.local","password":"Admin@12345!"}' \
  http://localhost:8080/api/auth/login

# Création d'une tâche
curl -b cookies.txt -H "Content-Type: application/json" \
  -d '{"title":"Tester l’API","priority":"high"}' \
  http://localhost:8080/api/tasks

# Consultation du journal d'audit
curl -b cookies.txt http://localhost:8080/api/audit-logs
```
