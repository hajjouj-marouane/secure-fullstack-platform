# 🔐 SecureTask — Plateforme Web Full-Stack & Sécurité

[![CI](https://github.com/hajjouj-marouane/secure-fullstack-platform/actions/workflows/ci.yml/badge.svg)](https://github.com/hajjouj-marouane/secure-fullstack-platform/actions/workflows/ci.yml)
![Node.js](https://img.shields.io/badge/Node.js-24-339933?logo=node.js&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)
![pfSense](https://img.shields.io/badge/pfSense-Pare-feu-D0492C)
![Licence](https://img.shields.io/badge/Licence-MIT-green)

Application web **full-stack sécurisée** de gestion de tâches : authentification
JWT en cookie `HttpOnly`, contrôle d'accès par rôles (RBAC), validation stricte
des entrées, journal d'audit, limitation de débit, en-têtes de sécurité,
déploiement conteneurisé (Docker Compose + nginx) et intégration pare-feu
**pfSense** documentée (segmentation, règles, NAT, durcissement).

> 🎓 Projet académique — Génie informatique, option cybersécurité.
> Le dépôt est immédiatement exécutable en local (`npm test`, `npm run dev`)
> ou avec Docker (`docker compose up --build`).

---

## ✨ Fonctionnalités

### Sécurité applicative

- **Authentification** : mot de passe haché en **bcrypt** (coût 12 en production),
  JWT HS256 signé avec `iss`/`aud`, expirant en 1 h, stocké dans un cookie
  `HttpOnly; SameSite=Strict` (`Secure` en production) — jamais exposé au JavaScript.
- **RBAC** : rôles `admin` / `user`. Les comptes actifs sont relus en base à
  chaque requête : une désactivation ou rétrogradation est immédiate.
- **Isolation des données** : chaque utilisateur ne voit et ne modifie que ses
  propres tâches (`404` sur celles d'autrui, aucune fuite d'existence).
- **Validation stricte** des corps de requête avec **zod** (longueurs, enums,
  format de date, politique de mot de passe) et limite de corps à 16 Ko.
- **Anti-CSRF** : `SameSite=Strict` + vérification de l'en-tête `Origin` sur
  toute requête mutante.
- **En-têtes de sécurité** : Helmet côté API, CSP / `X-Frame-Options` /
  `X-Content-Type-Options` / `Referrer-Policy` / `Permissions-Policy` /
  `server_tokens off` côté nginx.
- **Limitation de débit** : 300 requêtes/min en global, 10 tentatives de
  connexion ou d'inscription par 15 min et par IP.
- **Journal d'audit** : connexions, échecs, création/modification/suppression
  de tâches, administration des comptes — avec acteur, IP, horodatage et
  détails, jamais de mot de passe ni de jeton.
- **Protections administratives** : impossibilité de se supprimer, de se
  rétrograder, de se désactiver ou de supprimer le dernier administrateur actif.
- **Requêtes SQL paramétrées** et gestionnaire d'erreurs sans fuite technique.

### Application

- **Tableau de bord** : statistiques (total, à faire, en cours, terminées),
  barre de progression, recherche différée, filtres statut/priorité, échéances
  en retard, changement de statut en un clic, création/édition/suppression.
- **Administration** : liste des comptes avec recherche, promotion /
  rétrogradation, activation / désactivation, suppression protégée.
- **Journal d'audit** : consultation filtrable par préfixe d'action.
- **Interface** : React 19 + TypeScript + Tailwind, responsive, thème sombre,
  retours d'erreur accessibles (`role="alert"`), navigation clavier.

### Infrastructure & déploiement

- **Docker Compose** : backend Node 24 non-root, `read_only`, `cap_drop: ALL`,
  réseau `backend_net` `internal: true`, healthcheck ; frontend nginx
  multi-étapes ; volume nommé pour SQLite.
- **pfSense** : plan d'adressage LAN/DMZ/SIEM, alias, règles de filtrage,
  NAT, isolation de la DMZ et durcissement de l'administration
  ([`docs/pfsense/README.md`](docs/pfsense/README.md)).
- **CI GitHub Actions** : tests backend, compilation TypeScript/Vite,
  validation et build de la composition Docker.

---

## 🏗️ Architecture

```mermaid
flowchart LR
    B["Navigateur"] -->|HTTPS 443| PF["pfSense<br/>pare-feu · NAT"]
    PF --> NG["nginx<br/>statique + /api"]
    NG --> API["Express<br/>JWT · RBAC · zod"]
    API --> DB[("SQLite<br/>users · tasks · audit_logs")]
    PF -. "syslog" .-> W["Wazuh SIEM"]
```

```text
secure-fullstack-platform/
├── .github/workflows/ci.yml     # CI : tests API, build frontend, Docker
├── backend/
│   ├── src/
│   │   ├── app.js · server.js   # application Express et point d'entrée
│   │   ├── config.js · db.js    # configuration validée, schéma SQLite
│   │   ├── validation.js        # schémas zod
│   │   ├── seed.js              # comptes et tâches de démonstration
│   │   ├── middleware/          # JWT/cookie, RBAC, origine, erreurs
│   │   ├── routes/              # auth, tasks, users, audit
│   │   ├── services/audit.js    # journal d'audit
│   │   └── utils/
│   ├── tests/api.test.js        # 8 tests d'intégration (node:test + supertest)
│   ├── Dockerfile
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── App.tsx · api.ts     # routage par hash, client typé
│   │   ├── context/AuthContext.tsx
│   │   ├── components/          # AuthPage, Layout, TaskModal, ConfirmDialog
│   │   └── pages/               # Dashboard, UsersPage, AuditPage
│   ├── Dockerfile · nginx.conf
│   └── package.json
├── docs/
│   ├── architecture.md          # diagrammes, modèle de données, flux auth
│   ├── securite.md              # mesures, OWASP Top 10, limites assumées
│   ├── api.md                   # référence complète des endpoints
│   ├── deploiement.md           # local, Docker, production TLS
│   └── pfsense/README.md        # segmentation, règles, NAT, durcissement
├── docker-compose.yml
├── .env.example
├── Makefile
└── LICENSE
```

---

## 🚀 Démarrage rapide

### Option A — Docker Compose (recommandé)

```bash
git clone https://github.com/hajjouj-marouane/secure-fullstack-platform.git
cd secure-fullstack-platform

cp .env.example .env
# Remplacer JWT_SECRET par une valeur aléatoire de 64 caractères hex :
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

docker compose up -d --build
docker compose exec backend npm run seed
```

Ouvrir <http://localhost:8080>.

### Option B — Développement local

Prérequis : **Node.js ≥ 22.5** (Node 24 recommandé, pour le module natif
`node:sqlite`).

```bash
# API (terminal 1)
cd backend && npm install && npm run seed && npm run dev   # http://localhost:4000

# Interface (terminal 2)
cd frontend && npm install && npm run dev                  # http://localhost:5173
```

### Comptes de démonstration

| Rôle | E-mail | Mot de passe | Accès |
|---|---|---|---|
| Administrateur | `admin@securetask.local` | `Admin@12345!` | Tâches, utilisateurs, audit |
| Utilisateur | `demo@securetask.local` | `Demo@12345!` | Tâches personnelles |

> ⚠️ Comptes de démonstration uniquement : modifier `ADMIN_PASSWORD` et
> `DEMO_PASSWORD` (ou supprimer le compte démo) avant tout déploiement réel.

---

## 🧪 Tests et qualité

```bash
# Tests d'intégration de l'API (base SQLite en mémoire)
cd backend && npm test

# Vérification TypeScript + build de production
cd frontend && npm run build
```

Les 8 tests couvrent : en-têtes de sécurité, validation d'inscription, cycle
authentification complet (cookie `HttpOnly`/`SameSite=Strict`, logout, login,
doublon d'e-mail), CRUD des tâches avec statistiques/filtres/isolation entre
utilisateurs, RBAC et audit sans fuite de secret, CSRF par origine, JSON
invalide, charge utile trop lourde, limitation de débit et route inconnue.

---

## 🔌 API REST (aperçu)

| Méthode | Route | Accès | Rôle |
|---|---|---|---|
| `GET` | `/api/health` | Public | Santé du service |
| `POST` | `/api/auth/register` | Public | Créer un compte (`user`) |
| `POST` | `/api/auth/login` | Public | Session + cookie `HttpOnly` |
| `POST` | `/api/auth/logout` | Session | Effacer le cookie |
| `GET` | `/api/auth/me` | Session | Profil courant |
| `GET` | `/api/tasks` | Session | Tâches + statistiques (`status`, `priority`, `search`) |
| `POST` | `/api/tasks` | Session | Créer une tâche |
| `PATCH` | `/api/tasks/:id` | Propriétaire | Modifier une tâche |
| `DELETE` | `/api/tasks/:id` | Propriétaire | Supprimer une tâche |
| `GET` | `/api/users` | Admin | Lister / rechercher les comptes |
| `PATCH` | `/api/users/:id` | Admin | Rôle et activation |
| `DELETE` | `/api/users/:id` | Admin | Supprimer un compte |
| `GET` | `/api/audit-logs` | Admin | Journal d'audit filtrable |

Documentation complète (schémas, erreurs, exemples `curl`) :
[`docs/api.md`](docs/api.md).

---

## 🛡️ Sécurité

| Menace | Contre-mesure |
|---|---|
| Vol de mot de passe en base | bcrypt coût 12, mots de passe jamais journalisés |
| XSS → vol de session | cookie `HttpOnly` + `SameSite=Strict` + CSP sans `unsafe-eval` |
| CSRF | `SameSite=Strict` + contrôle de l'origine |
| Force brute | rate limiting 10 tentatives / 15 min / IP sur `/api/auth` |
| Élévation de privilèges | rôle forcé à `user` à l'inscription, contrôle admin côté serveur |
| Accès horizontal (IDOR) | chaque requête tâche filtre sur `owner_id` |
| Injection SQL | requêtes préparées paramétrées uniquement |
| Fuite d'informations | erreurs génériques, `server_tokens off`, `X-Powered-By` désactivé |
| Déni de service simple | limite de corps 16 Ko, timeouts nginx, rate limiting |
| Compromission de conteneur | non-root, `read_only`, `cap_drop: ALL`, réseau backend isolé |

Détail complet, correspondance OWASP Top 10 2021 et **limites connues**
(pas de révocation JWT immédiate, pas de MFA, SQLite mono-nœud…) :
[`docs/securite.md`](docs/securite.md).

---

## 🔥 pfSense

La documentation [`docs/pfsense/README.md`](docs/pfsense/README.md) fournit :

- le plan d'adressage **WAN / LAN / DMZ / SIEM** et les VLAN associés ;
- les **alias** (`ADMINS_LAN`, `SECURETASK_DMZ`, `WEB_PORTS`, etc.) ;
- les **règles de filtrage** interface par interface avec deny by default ;
- la table de **NAT / port forwarding** (443 uniquement, jamais 4000/8080/9200) ;
- l'**isolation DMZ → LAN** et la journalisation vers Wazuh ;
- la checklist de **durcissement** de pfSense et les tests de validation.

---

## 📚 Documentation

- [Architecture et modèle de données](docs/architecture.md)
- [Sécurité, OWASP Top 10 et limites](docs/securite.md)
- [Référence API REST](docs/api.md)
- [Déploiement local, Docker et production TLS](docs/deploiement.md)
- [Configuration pfSense](docs/pfsense/README.md)

Projets complémentaires du portfolio :

- [`wazuh-siem-lab`](https://github.com/hajjouj-marouane/wazuh-siem-lab) —
  SIEM Wazuh : collecte, détection (SSH brute force, attaques web, FIM, sudo) et
  supervision des journaux pfSense / SecureTask.
- [`virtual-lab-security-audit`](https://github.com/hajjouj-marouane/virtual-lab-security-audit) —
  audit Nmap / OpenVAS du laboratoire, plan de remédiation et revalidation.

---

## 🧰 Technologies

**Frontend** : React 19, TypeScript, Vite 7, Tailwind CSS 3, lucide-react  
**Backend** : Node.js 24, Express 4, `node:sqlite`, zod, bcryptjs, jsonwebtoken,
helmet, express-rate-limit, cookie-parser  
**Tests & CI** : `node:test`, supertest, GitHub Actions  
**Infrastructure** : Docker, Docker Compose, nginx, pfSense

---

## 👤 Auteur

**Marouane Hajjouj** — Étudiant en génie informatique, option cybersécurité
(Universiapolis Agadir).  
Portfolio : [marouane-hajjouj-portfolio.vercel.app](https://marouane-hajjouj-portfolio.vercel.app) ·
GitHub : [@hajjouj-marouane](https://github.com/hajjouj-marouane)

## 📄 Licence

Distribué sous licence [MIT](LICENSE).
