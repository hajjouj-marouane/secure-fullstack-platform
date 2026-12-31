# Sécurité de SecureTask

Ce document décrit les mesures de sécurité implémentées, les menaces
couvertes et les limites connues. Il s'appuie sur l'**OWASP Top 10 (2021)**,
l'**OWASP ASVS** et les guides de l'**ANSSI**.

## 1. Synthèse des mesures

| Domaine | Mesure implémentée | Emplacement |
|---|---|---|
| Mots de passe | Hachage bcrypt (coût 12 en production, 10 en dev), politique de 10+ caractères avec 4 classes | `backend/src/utils/password.js`, `backend/src/validation.js` |
| Session | JWT HS256 signé, `iss`/`aud` vérifiés, expiration 1 h, cookie `HttpOnly`, `SameSite=Strict`, `Secure` en production | `backend/src/middleware/auth.js` |
| Révocation | Utilisateur relu en base à chaque requête : désactivation ou rétrogradation effective immédiatement | `middleware/auth.js` |
| RBAC | Rôle `admin` requis pour `/api/users` et `/api/audit-logs` ; garde côté interface | `routes/users.js`, `routes/audit.js`, `App.tsx` |
| Anti-CSRF | Cookie `SameSite=Strict` + vérification de l'en-tête `Origin` sur POST/PUT/PATCH/DELETE | `middleware/origin.js` |
| Validation | Schémas zod stricts (types, longueurs, motifs, enums), corps limité à 16 Ko | `validation.js`, `app.js` |
| Injection SQL | Requêtes paramétrées (`?`) uniquement, aucune concaténation de valeurs | `routes/*.js`, `services/audit.js` |
| XSS | React échappe par défaut ; aucune utilisation de `dangerouslySetInnerHTML` ; CSP sans `unsafe-eval` | `frontend/src`, `frontend/nginx.conf` |
| En-têtes HTTP | Helmet (API) + nginx : CSP, HSTS en amont TLS, `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `server_tokens off` | `app.js`, `nginx.conf` |
| Force brute | Limitation de débit globale (300/min) et renforcée sur `/api/auth` (10 / 15 min / IP) | `app.js` |
| Énumération de comptes | Message d'erreur identique pour compte inconnu, mauvais mot de passe ou compte désactivé ; `404` pour les tâches d'autrui | `routes/auth.js`, `routes/tasks.js` |
| Journal d'audit | Événements horodatés (acteur, action, ressource, IP, détails) sans secret | `services/audit.js` |
| Erreurs | Gestionnaire central : pas de trace d'exécution ni de détail SQL renvoyé au client | `middleware/error.js` |
| Conteneurs | Images multi-étapes, utilisateur non root, `read_only`, `cap_drop: ALL`, `no-new-privileges`, réseau backend `internal` | `Dockerfile`, `docker-compose.yml` |
| Configuration | `JWT_SECRET` obligatoire en production (≥ 32 caractères), secrets par variables d'environnement | `config.js`, `.env.example` |
| Tests | 8 tests d'intégration couvrant auth, RBAC, isolation, CSRF, validation, débit, erreurs | `backend/tests/api.test.js` |

## 2. Correspondance OWASP Top 10 (2021)

| Risque | Couverture | Commentaire |
|---|---|---|
| A01 — Contrôles d'accès défaillants | ✅ | RBAC serveur, filtrage par `owner_id`, contrôles anti-auto-verrouillage, `404` sur ressources d'autrui |
| A02 — Défaillances cryptographiques | ✅ | bcrypt, JWT signé, TLS terminé par le reverse proxy / pfSense ; `COOKIE_SECURE=true` en HTTPS |
| A03 — Injection | ✅ | Requêtes paramétrées, validation zod, React échappe le JSX |
| A04 — Conception non sécurisée | ⚠️ | Mesures raisonnables pour un projet académique ; pas de MFA ni de récupération de mot de passe |
| A05 — Mauvaise configuration | ✅ | Helmet, CSP, `server_tokens off`, conteneurs durcis, `.env` ignoré par Git |
| A06 — Composants vulnérables | ⚠️ | Versions épinglées et `npm audit` à exécuter périodiquement ; pas de Dependabot configuré |
| A07 — Identification/authentification | ✅ | Politique de mot de passe, limitation de débit, cookie sécurisé, audit des échecs |
| A08 — Intégrité des données | ⚠️ | Pas de signature des artefacts ; images Docker à reconstruire depuis des tags de confiance |
| A09 — Journalisation et supervision | ✅ | Journal d'audit consultable, export possible vers Wazuh (voir `pfsense/README.md`) |
| A10 — SSRF | ✅ | L'application n'effectue aucun appel sortant déclenché par l'utilisateur |

## 3. Contrôles détaillés

### 3.1 Authentification et session

- **Inscription** : création systématique avec `role='user'` (aucun moyen de
  s'attribuer le rôle admin via l'API).
- **Connexion** : `bcrypt.compare` ; en cas d'échec, un seul message
  générique, mais un audit `auth.login_failed` avec la raison interne.
- **Cookie** : `HttpOnly` (inaccessible au JavaScript), `SameSite=Strict`
  (pas envoyé en requête cross-site), `Secure` si `COOKIE_SECURE=true`,
  `Path=/`, durée 1 h alignée sur le JWT.
- **Déconnexion** : efface le cookie. Le JWT n'a pas de liste de révocation :
  un jeton volé reste valide jusqu'à son expiration (1 h), sauf si le compte
  est désactivé ou supprimé. C'est une limite assumée, documentée ci-dessous.

### 3.2 Autorisations

- Un utilisateur ne peut lister, modifier ou supprimer que ses propres tâches
  (`WHERE owner_id = ?` dans chaque requête).
- Les routes d'administration appliquent `authenticate` puis `requireAdmin`.
- Côté interface, la navigation et les pages `users`/`audit` sont masquées
  aux non-admins et l'accès par URL directe (`#/users`) est redirigé —
  mais la véritable barrière reste le serveur.

### 3.3 Protection CSRF

Le cookie `SameSite=Strict` empêche déjà le navigateur d'envoyer la session
depuis un site tiers. En défense en profondeur, toute requête mutante portant
un en-tête `Origin` doit provenir d'une origine de `ALLOWED_ORIGINS`, sinon
`403 ForbiddenOrigin`. Les clients sans `Origin` (curl, tests) restent
acceptés : ils ne portent pas de cookie de navigateur tiers.

### 3.4 Journal d'audit

Chaque événement contient : identifiant et e-mail de l'acteur, action,
ressource et identifiant, détails JSON (sans mot de passe, hash ni jeton),
adresse IP et horodatage ISO 8601. L'interface admin permet de filtrer par
préfixe (`auth.`, `task.`, `user.`).

## 4. Tests automatisés

`backend/tests/api.test.js` (supertest + base `:memory:`, `node --test`) :

1. `/api/health` public, en-têtes Helmet présents, `X-Powered-By` absent ;
2. inscription : rejet des mots de passe faibles et e-mails invalides ;
3. cycle complet : inscription → cookie `HttpOnly`/`SameSite=Strict` → `me`
   → logout → `401` → login → `lastLoginAt` → doublon e-mail `409` ;
4. tâches : `401` sans session, CRUD, statistiques, filtres, recherche,
   isolation entre deux utilisateurs, validations ;
5. RBAC : liste des comptes sans hash, promotion/désactivation, compte
   désactivé refusé à la connexion, `403` pour un utilisateur simple,
   protection anti-auto-verrouillage, audit sans fuite de secret ;
6. CSRF (origine refusée/acceptée), JSON malformé, corps trop volumineux ;
7. limitation de débit (429 après 2 tentatives configurées) ;
8. route API inconnue en `404` JSON.

## 5. Limites connues et évolutions

| Limite | Impact | Évolution recommandée |
|---|---|---|
| Pas de liste de révocation JWT | Jeton volé utilisable jusqu'à 1 h | Sessions serveur ou jti en base, durée de vie plus courte |
| Pas de MFA | Compte admin protégé par le seul mot de passe | TOTP (RFC 6238) ou WebAuthn |
| SQLite mono-nœud | Pas de réplication, écritures concurrentes limitées | PostgreSQL avec sauvegardes chiffrées |
| Pas de récupération de mot de passe | Blocage en cas d'oubli | Jetons à usage unique par e-mail |
| Pas de chiffrement au repos | Volume Docker en clair sur l'hôte | Chiffrement disque / LUKS, sauvegardes chiffrées |
| Rate limiting en mémoire | Non partagé entre instances | Store Redis, CrowdSec en amont |
| Pas de WAF applicatif | Attaques applicatives complexes | ModSecurity/CRS ou CrowdSec derrière pfSense |

## 6. Signalement d'une vulnérabilité

Projet académique : ouvrir une *issue* privée ou contacter
`Marouane.hajjouj530@gmail.com`. Ne pas publier d'exploit avant correction.
