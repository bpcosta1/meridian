# `@meridian/contracts`

Shared OpenAPI 3.1 schema (`openapi.json`) and generated TypeScript definitions (`src/api.d.ts`) for Meridian clients.

## Regenerating Contracts

Run from the repository root after modifying any route or schema in `apps/api`:

```sh
bun run openapi:export
```

This exports the OpenAPI 3.1 document from `@meridian/api` and runs `openapi-typescript` to update `src/api.d.ts`.

## Usage

```ts
import type { components, paths } from "@meridian/contracts";

type GeoPlace = components["schemas"]["GeoPlace"];
type IngestResponse = components["schemas"]["IngestResponse"];
```
