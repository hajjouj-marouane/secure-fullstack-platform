# Architecture de SecureTask

## 1. Vue d'ensemble

```mermaid
flowchart TB
    U["Navigateur (HTTPS)<br/>Utilisateur / Administrateur"] --> PF["pfSense<br/>Pare-feu · NAT · règles · journalisation"]
    PF --> NP["nginx (conteneur frontend)<br/>TLS terminé en amont · en-têtes de sécurité<br/>fichiers statiques + reverse proxy /api"]
    NP -->|"/api/*"| API["API Express (conteneur backend)<br/>JWT · RBAC · zod · rate limit · audit"]
    API --> DB[("SQLite (volume Docker)<br/>users · tasks · audit_logs")]
    API --> LOG["Journaux d'audit<br/>(consultation admin)"]
    API -. "syslog / Wazuh agent (option)" .-> SIEM["Wazuh SIEM<br/>(projet wazuh-siem-lab)"]
```

- **Frontend** : React 19 + TypeScript + Vite + Tailwind CSS, servi par nginx.
- **Backend** : Node.js 24, Express 4, `node:sqlite` (module natif, aucune
  compilation native), `bcryptjs`, `jsonwebtoken`, `zod`, `helmet`,
  `express-rate-limit`, `cookie-parser`.
- **Base de données** : SQLite persistée dans le volume `securetask_data`
  (`/app/data/securetask.db`), modes WAL et clés étrangères activés.
- **Réseau Docker** : `frontend_net` (pont, accès publié) et `backend_net`
  (interne, sans accès Internet sortant). Seul nginx est exposé sur l'hôte.

## 2. Modèle de données

```mermaid
erDiagram
    USERS ||--o{ TASKS : "possède"
    USERS ||--o{ AUDIT_LOGS : "génère"

    USERS {
        INTEGER id PK
        TEXT name
        TEXT email UK "COLLATE NOCASE"
        TEXT password_hash "bcrypt"
        TEXT role "admin | user"
        INTEGER is_active "0 | 1"
        TEXT created_at
        TEXT last_login_at
    }
    TASKS {
        INTEGER id PK
        TEXT title
        TEXT description
        TEXT status "todo | in_progress | done"
        TEXT priority "low | medium | high"
        TEXT due_date "AAAA-MM-JJ ou NULL"
        INTEGER owner_id FK
        TEXT created_at
        TEXT updated_at
    }
    AUDIT_LOGS {
        INTEGER id PK
        INTEGER user_id FK "SET NULL"
        TEXT actor_email
        TEXT action "auth.login, task.create, user.update…"
        TEXT resource "auth | task | user"
        TEXT resource_id
        TEXT details "JSON sérialisé"
        TEXT ip_address
        TEXT created_at
    }
```

Contraintes importantes :

- `email` est unique et insensible à la casse (`COLLATE NOCASE`).
- `role`, `is_active`, `status` et `priority` sont contraints par `CHECK`.
- `ON DELETE CASCADE` sur `tasks.owner_id` : la suppression d'un compte
  supprime ses tâches personnelles.
- `ON DELETE SET NULL` sur `audit_logs.user_id` : l'historique d'audit
  survit à la suppression d'un compte (l'e-mail de l'acteur est conservé).

## 3. Organisation du backend

```text
backend/src/
├── server.js              # point d'entrée HTTP + arrêt propre
├── app.js                 # assemblage Express (Helmet, limites, routes)
├── config.js              # configuration validée depuis l'environnement
├── db.js                  # ouverture SQLite + schéma
├── validation.js          # schémas zod
├── seed.js                # comptes et tâches de démonstration (idempotent)
├── middleware/
│   ├── auth.js            # signature/vérification JWT, cookie, RBAC
│   ├── origin.js          # vérification de l'origine (anti-CSRF)
│   ├── validate.js        # validation du corps de requête
│   └── error.js           # gestionnaire d'erreurs sans fuite d'information
├── routes/
│   ├── auth.js            # /api/auth
│   ├── tasks.js           # /api/tasks
│   ├── users.js           # /api/users (admin)
│   └── audit.js           # /api/audit-logs (admin)
├── services/audit.js      # écriture/lecture du journal d'audit
└── utils/                 #helpers HTTP, mots de passe, sérialisation
```

L'application est construite par `createApp({ db, config })` : les tests
d'intégration injectent une base `:memory:` et une configuration dédiée,
sans effet de bord sur les fichiers locaux.

## 4. Organisation du frontend

```text
frontend/src/
├── main.tsx               # point d'entrée React
├── App.tsx                # routage par hash + garde de rôle
├── api.ts                 # client fetch typé, credentials: 'include'
├── types.ts               # types partagés
├── index.css              # Tailwind + composants CSS
├── context/AuthContext.tsx
├── lib/ui.ts              # libellés, formats, styles de badges
├── components/
│   ├── AuthPage.tsx       # connexion / inscription
│   ├── Layout.tsx         # sidebar, en-tête, drawer mobile
│   ├── TaskModal.tsx      # création / édition de tâche
│   └── ConfirmDialog.tsx  # confirmation destructive
└── pages/
    ├── Dashboard.tsx      # tâches, filtres, statistiques, progression
    ├── UsersPage.tsx      # administration des comptes (admin)
    └── AuditPage.tsx      # journal d'audit (admin)
```

## 5. Flux d'authentification

```mermaid
sequenceDiagram
    participant B as Navigateur
    participant N as nginx
    participant A as API Express
    participant D as SQLite

    B->>N: POST /api/auth/login {email, password}
    N->>A: proxy /api/auth/login
    A->>D: SELECT user WHERE email = ?
    A->>A: bcrypt.compare(password, hash)
    alt Identifiants valides
        A->>D: UPDATE last_login_at + INSERT audit auth.login
        A-->>B: 200 {user} + Set-Cookie: securetask_session (HttpOnly, SameSite=Strict)
    else Échec
        A->>D: INSERT audit auth.login_failed
        A-->>B: 401 {error: InvalidCredentials}
    end
    B->>N: GET /api/tasks (cookie automatique)
    N->>A: proxy avec Cookie
    A->>A: jwt.verify + relecture utilisateur actif
    A-->>B: 200 {tasks, stats}
```

## 6. Déploiement

Voir [`deploiement.md`](deploiement.md) et
[`pfsense/README.md`](pfsense/README.md) pour le rôle du pare-feu pfSense
(segmentation LAN / DMZ / administration, NAT, filtrage, journalisation).
