# Bússola — Personal Routine & Goals Tracker

## Mobile App (artifacts/mobile)

Expo mobile app built in Portuguese (Brazilian). Replaces the previous "Rotina" app.

### App: Bússola
- **4 tabs**: Check-in, Histórico, Metas, Mentor IA
- **Stack**: React Native + Expo Router, Supabase, OpenAI GPT-4o (planned), expo-notifications
- **Language**: Portuguese (Brazil)
- **Color palette**: Navy blue (#2563EB) primary, amber accent

### Supabase tables (user-managed schema)
- `checkins` — daily check-in fields (treinou, dormiu_7h, alimentação, energia_trabalho, etc.)
- `metas` — goals (area, titulo, tipo_resposta, frequencia, valor_alvo, valor_atual, unidade)
- `milestones` — linked to metas (titulo, prazo, concluido)
- `reflexoes` — AI feedback + reflections (tipo, data, respostas jsonb)

### Env vars
- `EXPO_PUBLIC_SUPABASE_URL` — Supabase project URL (stored as secret)
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` — Supabase anon key

### Env vars (needed)
- `EXPO_PUBLIC_OPENAI_API_KEY` — OpenAI key to enable Mentor IA (add when ready)

### Build status
- Tab 1 (Check-in): Complete — TWO fully separated sections: "Check-in do dia" (daily, always visible) and "Check-in do mês" (monthly, always visible, distinct background). Each has its own Save button. Monthly section saves to a separate checkins row keyed to YYYY-MM-01. qual_projeto only visible when trabalhou_projeto=true. Notifications scheduled (daily 8am, monthly 5th at 8am).
- Tab 2 (Histórico): Complete — Quantitativo (period selector + 6 metric cards from checkins), Qualitativo (diary feed of AI feedback + avanco_dia + qual_projeto)
- Tab 3 (Metas): Complete — 4 sub-tabs: Grandes Objetivos (14 hardcoded life goals with binary toggle → Supabase upsert, status badges), Fitness (7-day stats from checkins), Trabalho (energy avg + milestone checkboxes), Outras (financeiro/inglês/LinkedIn 3x/week/saúde)
- Tab 4 (Mentor IA): Complete — GPT-4o chat interface, loads past reflexoes on mount, saves replies to reflexoes table, degrades gracefully without API key

### Key files
- `app/(tabs)/index.tsx` — Check-in screen
- `app/(tabs)/historico.tsx` — Histórico screen
- `app/(tabs)/metas.tsx` — Metas screen
- `app/(tabs)/mentor.tsx` — Mentor IA screen
- `context/CheckinContext.tsx` — checkin form state + Supabase save
- `lib/ai.ts` — OpenAI client, chatWithMentor, generateCheckinFeedback
- `lib/supabase.ts` — Supabase client + TypeScript types
- `constants/colors.ts` — navy blue palette

---

# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   └── api-server/         # Express API server
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts (single workspace package)
│   └── src/                # Individual .ts scripts, run via `pnpm --filter @workspace/scripts run <script>`
├── pnpm-workspace.yaml     # pnpm workspace (artifacts/*, lib/*, lib/integrations/*, scripts)
├── tsconfig.base.json      # Shared TS options (composite, bundler resolution, es2022)
├── tsconfig.json           # Root TS project references
└── package.json            # Root package with hoisted devDeps
```

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all packages as project references. This means:

- **Always typecheck from the root** — run `pnpm run typecheck` (which runs `tsc --build --emitDeclarationOnly`). This builds the full dependency graph so that cross-package imports resolve correctly. Running `tsc` inside a single package will fail if its dependencies haven't been built yet.
- **`emitDeclarationOnly`** — we only emit `.d.ts` files during typecheck; actual JS bundling is handled by esbuild/tsx/vite...etc, not `tsc`.
- **Project references** — when package A depends on package B, A's `tsconfig.json` must list B in its `references` array. `tsc --build` uses this to determine build order and skip up-to-date packages.

## Root Scripts

- `pnpm run build` — runs `typecheck` first, then recursively runs `build` in all packages that define it
- `pnpm run typecheck` — runs `tsc --build --emitDeclarationOnly` using project references

## Packages

### `artifacts/api-server` (`@workspace/api-server`)

Express 5 API server. Routes live in `src/routes/` and use `@workspace/api-zod` for request and response validation and `@workspace/db` for persistence.

- Entry: `src/index.ts` — reads `PORT`, starts Express
- App setup: `src/app.ts` — mounts CORS, JSON/urlencoded parsing, routes at `/api`
- Routes: `src/routes/index.ts` mounts sub-routers; `src/routes/health.ts` exposes `GET /health` (full path: `/api/health`)
- Depends on: `@workspace/db`, `@workspace/api-zod`
- `pnpm --filter @workspace/api-server run dev` — run the dev server
- `pnpm --filter @workspace/api-server run build` — production esbuild bundle (`dist/index.cjs`)
- Build bundles an allowlist of deps (express, cors, pg, drizzle-orm, zod, etc.) and externalizes the rest

### `lib/db` (`@workspace/db`)

Database layer using Drizzle ORM with PostgreSQL. Exports a Drizzle client instance and schema models.

- `src/index.ts` — creates a `Pool` + Drizzle instance, exports schema
- `src/schema/index.ts` — barrel re-export of all models
- `src/schema/<modelname>.ts` — table definitions with `drizzle-zod` insert schemas (no models definitions exist right now)
- `drizzle.config.ts` — Drizzle Kit config (requires `DATABASE_URL`, automatically provided by Replit)
- Exports: `.` (pool, db, schema), `./schema` (schema only)

Production migrations are handled by Replit when publishing. In development, we just use `pnpm --filter @workspace/db run push`, and we fallback to `pnpm --filter @workspace/db run push-force`.

### `lib/api-spec` (`@workspace/api-spec`)

Owns the OpenAPI 3.1 spec (`openapi.yaml`) and the Orval config (`orval.config.ts`). Running codegen produces output into two sibling packages:

1. `lib/api-client-react/src/generated/` — React Query hooks + fetch client
2. `lib/api-zod/src/generated/` — Zod schemas

Run codegen: `pnpm --filter @workspace/api-spec run codegen`

### `lib/api-zod` (`@workspace/api-zod`)

Generated Zod schemas from the OpenAPI spec (e.g. `HealthCheckResponse`). Used by `api-server` for response validation.

### `lib/api-client-react` (`@workspace/api-client-react`)

Generated React Query hooks and fetch client from the OpenAPI spec (e.g. `useHealthCheck`, `healthCheck`).

### `scripts` (`@workspace/scripts`)

Utility scripts package. Each script is a `.ts` file in `src/` with a corresponding npm script in `package.json`. Run scripts via `pnpm --filter @workspace/scripts run <script>`. Scripts can import any workspace package (e.g., `@workspace/db`) by adding it as a dependency in `scripts/package.json`.
