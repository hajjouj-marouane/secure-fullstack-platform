.PHONY: help test build install seed dev-backend dev-frontend up down logs seed-docker clean

help:
	@echo "Commandes disponibles :"
	@echo "  make install       Installe les dépendances backend et frontend"
	@echo "  make test          Exécute les tests d'intégration de l'API"
	@echo "  make build         Compile le frontend (TypeScript + Vite)"
	@echo "  make seed          Initialise la base locale (comptes de démonstration)"
	@echo "  make dev-backend   Lance l'API sur http://localhost:4000"
	@echo "  make dev-frontend  Lance l'interface Vite sur http://localhost:5173"
	@echo "  make up            Démarre la stack Docker Compose"
	@echo "  make down          Arrête la stack Docker Compose"
	@echo "  make seed-docker   Crée les comptes de démonstration dans le conteneur"
	@echo "  make clean         Supprime les artefacts de build et la base locale"

install:
	cd backend && npm install
	cd frontend && npm install

test:
	cd backend && npm test

build:
	cd frontend && npm run build

seed:
	cd backend && npm run seed

dev-backend:
	cd backend && npm run dev

dev-frontend:
	cd frontend && npm run dev

up:
	docker compose up -d --build

down:
	docker compose down

logs:
	docker compose logs -f --tail=100

seed-docker:
	docker compose exec backend npm run seed

clean:
	rm -rf frontend/dist backend/data
