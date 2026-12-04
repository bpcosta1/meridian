# Contributing to Meridian

Thanks for contributing. Keep changes focused, preserve strict OpenAPI typing and trip-level authorization checks, and include integration tests for behavior changes.

## Prerequisites

- [Bun](https://bun.sh) 1.2+
- Docker (optional, for verifying container builds)

## Workspace Scripts

Run all commands from the repository root:

| Script           | Command                  | Purpose                                                            |
| ---------------- | ------------------------ | ------------------------------------------------------------------ |
| `dev`            | `bun run dev`            | Start `@meridian/api` in watch mode                                |
| `lint`           | `bun run lint`           | Run Biome formatter and lint checks across the repo                |
| `typecheck`      | `bun run typecheck`      | Run `tsc --noEmit` on `@meridian/api`                              |
| `test`           | `bun test`               | Run all integration and unit tests                                 |
| `db:generate`    | `bun run db:generate`    | Generate Drizzle SQLite migrations from `schema.ts`                |
| `openapi:export` | `bun run openapi:export` | Export `packages/contracts/openapi.json` and regenerate `api.d.ts` |

## Coding Standards

1. **Explicit OpenAPI schemas** - Import `z` and `createRoute` from `@hono/zod-openapi`. Define explicit request and response schemas for every route; do not use `z.any()`.
2. **Trip authorization** - Pass `security: authSecurity` on authenticated routes and pair `middleware: [requireAuth, requireTripRole(...)]` on all trip-scoped endpoints.
3. **Injectable dependencies** - Use `deps.fetchFn` instead of global `fetch`, and instantiate `AbortSignal.timeout(...)` inside request handlers rather than at module top level.
4. **Contracts freshness** - Whenever API routes or schemas change, run `bun run openapi:export` and commit updated files in `packages/contracts/`.
5. **Formatting** - Run `bun run format` or `bun run lint` before pushing.

## Pull Requests

- Target `main` with focused, well-scoped commits.
- Complete the verification checklist in [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md).
- Document new environment variables in `.env.example` and `docs/self-hosting.md`.
