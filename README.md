# Nexora LMS

Full-stack Learning Management System monorepo built with Hono, PostgreSQL (Drizzle ORM), React + Tailwind CSS, and Capacitor Android.

## Quick Server Deployment (Docker)

Bring up PostgreSQL, the Node API server (with FFmpeg HLS video transcoding), and the Nginx web frontend in one command:

```bash
cp .env.example .env
# Update JWT_SECRET, POSTGRES_PASSWORD, APP_URL, and optional Google OAuth / R2 settings in .env
docker compose up -d --build
```

Services started by `docker compose`:

- `db`: PostgreSQL 16 (`postgres:16-alpine`) with persistent volume `nexora_pgdata`
- `api`: `@lms/server` (`ghcr.io/hrithik450/nexora-api:latest`) on port `3001` with FFmpeg, automatic `drizzle-kit push` (`DB_AUTO_PUSH=true`), and idempotent initial seed (`DB_AUTO_SEED=true`)
- `web`: Nginx serving `@lms/web` (`ghcr.io/hrithik450/nexora-web:latest`) on port `${WEB_PORT:-8080}` and reverse-proxying `/api` and `/health` to `api`
- `watchtower`: Automatically pulls updated `nexora-api` and `nexora-web` images from GHCR when `main` changes

Check service status and health:

```bash
docker compose ps
curl http://localhost:${WEB_PORT:-8080}/health
```

## Local Development

```bash
pnpm install
pnpm db:push
pnpm db:seed
pnpm dev
```

Default seeded accounts (`packages/db/src/seed.ts`):

- Admin: `admin@lms.local` / `Admin@12345`
- Instructor: `teacher@lms.local` / `Teacher@12345`
- Student: `student@lms.local` / `Student@12345`

## Typecheck & Build

```bash
pnpm typecheck
pnpm build
```
