# Déploiement de SecureTask

## 1. Prérequis

| Usage | Outils |
|---|---|
| Développement local | Node.js ≥ 22.5 (Node 24 recommandé, module `node:sqlite`), npm |
| Conteneurs | Docker Engine 24+, Docker Compose v2 |
| Production | Reverse proxy TLS (pfSense + HAProxy/Squid ou nginx), pare-feu pfSense |

## 2. Démarrage local (sans Docker)

```bash
# Terminal 1 — API
cd backend
npm install
npm run seed        # crée admin@securetask.local / Admin@12345! et demo@securetask.local / Demo@12345!
npm run dev         # http://localhost:4000

# Terminal 2 — Interface
cd frontend
npm install
npm run dev         # http://localhost:5173 (proxy /api vers 4000)
```

Comptes de démonstration (à modifier avant toute exposition) :

| Rôle | E-mail | Mot de passe |
|---|---|---|
| Administrateur | `admin@securetask.local` | `Admin@12345!` |
| Utilisateur | `demo@securetask.local` | `Demo@12345!` |

Tests et compilation :

```bash
cd backend && npm test
cd frontend && npm run build
```

## 3. Démarrage avec Docker Compose

```bash
cp .env.example .env
# Générer un secret fort et le placer dans JWT_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# puis éditer .env

docker compose up -d --build
docker compose ps
curl http://localhost:8080/healthz
curl http://localhost:8080/api/health

# Créer les comptes de démonstration (une seule fois)
docker compose exec backend npm run seed
```

L'application est disponible sur <http://localhost:8080>. Seul le port de
nginx est publié ; l'API n'est joignable que sur le réseau Docker interne
`backend_net` (déclaré `internal: true`, sans route vers Internet).

### Arrêt et sauvegarde

```bash
docker compose logs -f --tail=100
docker compose down                  # arrête et conserve le volume
docker compose down -v               # ⚠️ supprime la base SQLite
docker run --rm -v securetask_securetask_data:/data -v "$PWD":/backup alpine \
  tar czf /backup/securetask-backup-$(date +%F).tar.gz -C /data .
```

## 4. Mise en production derrière TLS

1. **Nom de domaine interne** : `securetask.lab.local` → IP de l'interface
   DMZ de pfSense.
2. **Certificat** : ACME (Let's Encrypt) ou autorité interne ; TLS 1.2/1.3
   uniquement. Le reverse proxy TLS (HAProxy sur pfSense ou nginx dédié)
   termine HTTPS et relaie vers `http://<docker-host>:8080`.
3. **Variables d'environnement** :
   - `JWT_SECRET` : 64 caractères aléatoires minimum ;
   - `COOKIE_SECURE=true` ;
   - `ALLOWED_ORIGINS=https://securetask.lab.local` ;
   - `ADMIN_PASSWORD` / `DEMO_PASSWORD` : mots de passe forts ou comptes de
     démonstration supprimés après validation ;
   - `BCRYPT_ROUNDS=12`.
4. **En-têtes** : HSTS ajouté par le reverse proxy TLS (`max-age=31536000;
   includeSubDomains`). Attention : `Strict-Transport-Security` n'est
   volontairement pas envoyé par nginx en HTTP simple, car il n'a d'effet
   qu'en HTTPS.
5. **Durcissement hôte** : mises à jour automatiques, pare-feu Docker
   limité à 8080 depuis le reverse proxy uniquement, sauvegardes chiffrées
   du volume, supervision des journaux.
6. **Rotation des secrets** : changer `JWT_SECRET` invalide toutes les
   sessions existantes ; prévoir une fenêtre de maintenance.

## 5. Intégration au laboratoire

```text
Internet / Poste admin
        │  HTTPS 443
        ▼
┌──────────────────── pfSense ────────────────────┐
│ WAN : IP publique / NAT                              │
│ DMZ (10.10.20.0/24) : reverse proxy, SecureTask      │
│ LAN (10.10.10.0/24) : administration, Wazuh           │
└─────────────────────────────────────────────────────┘
```

- Règles pfSense détaillées : [`pfsense/README.md`](pfsense/README.md).
- Journalisation : envoyer les journaux pfSense et, optionnellement, les
  événements applicatifs vers le SIEM Wazuh du projet `wazuh-siem-lab`.

## 6. Dépannage

| Symptôme | Piste |
|---|---|
| `JWT_SECRET est obligatoire en production` | Variable absente ou < 32 caractères dans `.env` |
| `403 ForbiddenOrigin` | Ajouter l'origine exacte (schéma + hôte + port) à `ALLOWED_ORIGINS` |
| `401` après connexion en HTTPS | `COOKIE_SECURE=true` mais accès en HTTP, ou cookie bloqué par le navigateur |
| `404` sur `/api/...` | Vérifier que l'URL passe par nginx (port 8080), pas directement par le frontend statique |
| Base non initialisée | `docker compose exec backend npm run seed` |
| `ERR_UNKNOWN_BUILTIN_MODULE node:sqlite` | Node < 22.5 ; utiliser Node 24 ou l'image Docker fournie |
