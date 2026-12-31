# pfSense — Segmentation, filtrage et publication de SecureTask

Ce dossier documente la configuration **pfSense** utilisée comme pare-feu
périmétrique du projet : segmentation LAN / DMZ / administration, alias,
règles de filtrage, NAT, journalisation vers le SIEM et durcissement de
l'interface d'administration.

> Les tableaux ci-dessous décrivent la configuration cible. Les identifiants
> d'interface (`igc0`, `igc1`, `igc2`) et les sous-réseaux sont à adapter à
> votre hyperviseur / matériel. Les captures et exports XML peuvent être
> ajoutés dans `docs/pfsense/exports/` (penser à supprimer les secrets).

## 1. Plan d'adressage et zones

| Interface | Rôle | Réseau | Passerelle | VLAN |
|---|---|---|---|---|
| `WAN` | Accès extérieur (labo : NAT de l'hyperviseur) | DHCP / public | FAI | — |
| `LAN` | Administration & postes internes | `10.10.10.0/24` | `10.10.10.1` | 10 |
| `DMZ` | Reverse proxy TLS + SecureTask (Docker) | `10.10.20.0/24` | `10.10.20.1` | 20 |
| `SIEM` (optionnel) | Wazuh manager / indexer | `10.10.30.0/24` | `10.10.30.1` | 30 |

Principes :

- **Deny by default** : toute interface termine par une règle de blocage
  journalisée (la règle implicite « block all » de pfSense journalise déjà,
  mais une règle explicite facilite les revues et le SIEM).
- **Moindre privilège** : seuls les flux strictement nécessaires sont ouverts.
- **Traversée inter-zones** : uniquement via des règles explicites sur
  l'interface d'entrée (pas de règle « any »).
- **Isolation** : la DMZ ne peut initier aucune connexion vers le LAN ; le
  LAN peut administrer la DMZ uniquement via le reverse proxy (443) et, pour
  les besoins d'exploitation, SSH depuis un alias d'administration.

## 2. Alias (Firewall → Aliases)

| Alias | Type | Contenu | Usage |
|---|---|---|---|
| `ADMINS_LAN` | Host(s) | `10.10.10.50` (poste admin), `10.10.10.51` (bastion) | Administration et SSH |
| `SECURETASK_DMZ` | Host(s) | `10.10.20.10` (hôte Docker / reverse proxy) | Destination des flux publiés |
| `WEB_PORTS` | Port(s) | `443`, `8443` | Publication HTTPS |
| `ADMIN_PORTS` | Port(s) | `22`, `80`, `8080`, `4000` | Exploitation interne uniquement |
| `WAZUH_PORTS` | Port(s) | `1514`, `1515`, `55000` | Agents / API Wazuh |
| `DNS_NTP` | Port(s) | `53`, `123` | Résolution et horodatage |
| `RFC1918` | Network(s) | `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16` | Anti-spoofing / exclusions |
| `LAB_NETWORKS` | Network(s) | `10.10.10.0/24`, `10.10.20.0/24`, `10.10.30.0/24` | Réseaux internes |

## 3. Règles de filtrage (Firewall → Rules)

### 3.1 Interface WAN

| # | Action | Protocole | Source | Destination | Port dest. | Description |
|---|---|---|---|---|---|---|
| 1 | Block | any | `RFC1918` | any | any | Anti-spoofing (bogons + réseaux privés) — journaliser |
| 2 | Block | any | any | any | any | Blocage explicite journalisé (deny by default) |
| — | *NAT port forward* | TCP | any | `SECURETASK_DMZ` | 443 | Redirige vers le reverse proxy TLS (voir §4) |

> Aucune règle « allow » sur WAN en dehors du flux publié depuis le NAT.
> L'accès à l'interface web pfSense depuis le WAN est désactivé.

### 3.2 Interface LAN

| # | Action | Protocole | Source | Destination | Port dest. | Description |
|---|---|---|---|---|---|---|
| 1 | Pass | TCP/UDP | `LAN net` | `10.10.10.1` | `53`, `123` | DNS résolveur + NTP |
| 2 | Pass | TCP | `ADMINS_LAN` | `10.10.10.1` | `443` | Administration pfSense (HTTPS uniquement) |
| 3 | Pass | TCP | `LAN net` | `SECURETASK_DMZ` | `443` | Accès applicatif via le reverse proxy |
| 4 | Pass | TCP | `ADMINS_LAN` | `SECURETASK_DMZ` | `22` | Exploitation SSH (bastion uniquement) |
| 5 | Pass | TCP/UDP | `LAN net` | `10.10.30.10` | `1514`, `55000` | Agents Wazuh → manager / API |
| 6 | Pass | TCP | `LAN net` | any | `80`, `443` | Mises à jour (idéalement via proxy sortant) |
| 7 | Block | any | `LAN net` | `SECURETASK_DMZ` | `8080`, `4000` | Interdit l'accès direct à nginx/API sans TLS |
| 8 | Block | any | `LAN net` | any | any | Blocage journalisé (deny by default) |

> `8080/4000` ne sont ouverts que sur l'hôte Docker lui-même ; la règle 7
> documente l'intention de ne jamais exposer l'API en clair sur le réseau.

### 3.3 Interface DMZ

| # | Action | Protocole | Source | Destination | Port dest. | Description |
|---|---|---|---|---|---|---|
| 1 | Pass | TCP/UDP | `SECURETASK_DMZ` | `10.10.10.1` | `53`, `123` | DNS + NTP (horodatage correct des logs) |
| 2 | Pass | TCP | `SECURETASK_DMZ` | `10.10.30.10` | `1514` | Envoi des journaux vers Wazuh |
| 3 | Pass | TCP | `SECURETASK_DMZ` | any | `80`, `443` | Mises à jour système / ACME uniquement |
| 4 | Block | any | `DMZ net` | `LAN net` | any | **Isolation : la DMZ n'atteint jamais le LAN** — journaliser |
| 5 | Block | any | `DMZ net` | `10.10.30.0/24` | any | Accès SIEM limité au port 1514 (règle 2) |
| 6 | Block | any | `DMZ net` | any | any | Blocage journalisé |

### 3.4 Interface SIEM (optionnelle)

| # | Action | Protocole | Source | Destination | Port dest. | Description |
|---|---|---|---|---|---|---|
| 1 | Pass | TCP | `10.10.30.10` | `SECURETASK_DMZ` | `443`, `22` | Supervision / collecte (bastion) |
| 2 | Pass | TCP | `10.10.30.10` | `10.10.10.1` | `443` | Administration pfSense pour revue des logs |
| 3 | Block | any | `SIEM net` | any | any | Blocage journalisé |

## 4. NAT et publication HTTPS

**Firewall → NAT → Port Forward :**

| Interface | Proto | Source | Dest. | Port dest. | NAT IP | Port NAT | Description |
|---|---|---|---|---|---|---|---|
| WAN | TCP | any | WAN address | `443` | `10.10.20.10` | `443` | Publication HTTPS SecureTask |
| WAN | TCP | any | WAN address | `80` | `10.10.20.10` | `80` | Redirection ACME / redirection vers HTTPS |

- Activer **NAT reflection** si les postes du LAN doivent utiliser le nom
  public.
- **Ne jamais publier** les ports `4000` (API), `8080` (nginx interne),
  `1514`/`55000` (Wazuh) ou `8000`/`9200`/`5601` (SIEM).
- Le reverse proxy TLS (HAProxy sur pfSense ou nginx dédié) termine TLS 1.2/1.3
  puis relaie vers l'hôte Docker sur le port 8080, uniquement depuis la DMZ.
- Synchroniser l'horloge (NTP) : sans heure fiable, les journaux et le JWT
  deviennent inexploitables.

## 5. Journalisation et supervision

- **Status → System Logs → Settings** : activer le journal distant
  (syslog) vers `10.10.30.10:514` ou l'agent Wazuh.
- Activer la journalisation sur les règles de blocage (case *Log*), en
  particulier l'isolation DMZ → LAN et le deny by default.
- **Status → Monitoring** : surveiller CPU, états, latence WAN.
- **Diagnostics → Packet Capture** pour vérifier un flux avant d'ouvrir une règle.
- Option **pfBlockerNG** : géo-blocage et listes de réputation sur WAN
  (à valider en laboratoire pour ne pas bloquer les mises à jour).
- Corréler les événements pfSense avec les règles Wazuh du projet
  `wazuh-siem-lab` (détections SSH force brute, accès web suspects).

## 6. Durcissement de pfSense

- [ ] Changer le mot de passe par défaut (`admin`), créer un compte
      d'administration nominatif et supprimer `admin`.
- [ ] Interface web sur **HTTPS uniquement**, certificat valide, redirection
      HTTP → HTTPS désactivée côté WAN.
- [ ] Désactiver l'accès WAN à l'interface web (System → Advanced → Admin Access).
- [ ] Authentification à deux facteurs (TOTP) pour les comptes admin.
- [ ] Timeout de session court, journalisation des connexions admin.
- [ ] SSH : clés uniquement, port non standard, accès limité à `ADMINS_LAN`.
- [ ] Désactiver les services inutilisés (UPnP, DNS Forwarder si résolveur
      utilisé, IPv6 si non maîtrisé).
- [ ] Sauvegardes chiffrées de la configuration (`Diagnostics → Backup`).
- [ ] Mises à jour pfSense et paquets suivies (abonnement Netgate ou veille).
- [ ] Activer **bogons** et **private networks** dans les options WAN.

## 7. Matrice de flux (synthèse)

| Source | Destination | Port | Autorisé | Journalisé |
|---|---|---|---|---|
| WAN | Reverse proxy DMZ | 443/tcp | ✅ (NAT) | ✅ |
| LAN | Reverse proxy DMZ | 443/tcp | ✅ | ✅ |
| LAN | Hôte Docker | 22/tcp | ✅ (`ADMINS_LAN`) | ✅ |
| LAN | Hôte Docker | 8080, 4000 | ❌ | ✅ |
| LAN | pfSense | 443/tcp | ✅ (`ADMINS_LAN`) | ✅ |
| LAN | Internet | 80, 443 | ✅ | ✅ |
| LAN | Internet | autres | ❌ | ✅ |
| DMZ | LAN | any | ❌ | ✅ |
| DMZ | SIEM | 1514/tcp | ✅ | ✅ |
| DMZ | Internet | 80, 443 | ✅ (MAJ) | ✅ |
| DMZ | Internet | autres | ❌ | ✅ |
| SIEM | pfSense / DMZ | 443, 22 | ✅ (supervision) | ✅ |
| SIEM | autres | any | ❌ | ✅ |

## 8. Validation de la configuration

```text
# Depuis le LAN, doit réussir
curl -I https://securetask.lab.local           → 200 + en-têtes de sécurité
# Doit échouer (timeout)
curl -m 5 http://10.10.20.10:4000/api/health   → bloqué
# Depuis la DMZ, doit échouer
ping 10.10.10.50                               → bloqué et journalisé
# Depuis WAN (NAT)
curl -I https://<ip-publique>                  → 200 uniquement sur 443
```

Documenter chaque test dans un tableau de validation (date, commande,
résultat attendu, résultat observé, capture) et joindre les extraits
`Status → System Logs → Firewall` correspondants.
