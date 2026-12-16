# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

CarteraCobro: internal collections-portfolio ("cartera de cobro") app for reviewing **recibos** (payment receipts with image attachments) and approving/rejecting **solicitudes** (credit requests). UI text, DB columns and error messages are in Spanish — keep new code consistent.

## Commands

```bash
npm install            # .npmrc sets legacy-peer-deps=true (originally for react-date-range, since replaced by react-datepicker; kept to avoid React 19 peer conflicts)
npm run dev            # astro dev server (http://localhost:4321)
npm run build          # astro check (type-check) + astro build -> dist/
npm run preview        # serve the build
npm run seed           # create admin user admin@email.com / admin123 (reads .env)
npx astro check        # type-check only
docker compose up -d --build   # prod container, host port 8190 -> 4321
```

There is no test suite or linter configured; `astro check` (run by `npm run build`) is the only static check.

## Architecture

- **Astro 6, `output: 'server'`, Node standalone adapter.** Pages in `src/pages/*.astro` are thin shells that mount a single React component with `client:load` (e.g. `cartera/recibos.astro` → `components/RecibosTable.tsx`). All data fetching happens client-side from the React components against `src/pages/api/**` JSON endpoints.
- `security.checkOrigin` is disabled in `astro.config.mjs` on purpose: it was turned off to fix "Cross-site POST form submissions are forbidden" errors in the deployed container. Don't turn it back on without checking the deployment.

### Two databases
- **MySQL** (`src/lib/db.ts`, `query()` for SELECTs / `execute()` for writes, pooled via `mysql2`) — primary store. App-owned tables: `sessions`, `users_cartera`, `descuentos` (effective-dated, append-only discount history — `contado` global with cod_cliente NULL, `cancelacion` per client, closed list `OPCIONES_CANCELACION` = 5 or 10%, always effective from today — the API rejects other values and ignores any date; the rate for a date is the row with the latest `vigente_desde` <= that date, see `lib/descuentos.ts` `porcentajeEn()`; changes can't be backdated, only future ones can be deleted; auto-created by `initDatabase()`), `descuentos_excepciones` (clients exempt from the overdue-invoice rule: their cancelación discount also applies to already overdue invoices; a row = the exception; Admin toggles it in the Cliente modal via `PUT`/`DELETE api/clientes/[codigo]/excepcion`; the rule itself is applied by the system that bills, which must read this table; also auto-created by `initDatabase()` on the first request in `middleware.ts`; also in `schema.sql`). Domain tables `tbl_order_recibo` (`status` 3 = deleted by the vendedor, always excluded like SAC; 4 = anulación), `tbl_order_recibo_adjuntos`, `solicitudes` belong to an existing shared database and are **not** created by the app (see `seed-*.sql` / `migrate-resolucion.sql` for their shape).
- **SQL Server** (`src/lib/db-mssql.ts`, `mssql`) — read-only, used for the vendedor (sales rep) catalog: `PRODUCCION.dbo.vtVS2_Vendedor` in `api/vendedores.ts`. A record's `ruta` column matches `VENDEDOR`. The Clientes section (`lib/clientes.ts`) reads active clients from `Softland.umk.CLIENTE` (+ `umk.CONDICION_PAGO`), caches them 5 min in memory and filters/sorts/paginates in Node, joining MySQL `solicitudes` (incrementos) and `descuentos` by client code.

### Auth & authorization
- `src/middleware.ts` validates the `session` cookie against the MySQL `sessions` table (DB-backed, 24h TTL, user JSON stored in `data`) and sets `Astro.locals.user` (`SessionUser` in `lib/session.ts`, typed in `src/env.d.ts`). Unauthenticated requests get 401 on `/api/*` or a redirect to `/login?redirect=…`. Only `/login`, `/api/auth/login` and `/_astro/*` are public.
- Roles: `Admin` | `Cartera`. Role checks are done **inside each API route** (`locals.user.role !== 'Admin'` → 403) — mutations (`PUT recibos/[id]` comment, `PUT solicitudes/[id]` estado/resolucion, `POST descuentos` / `DELETE descuentos/[id]`, user CRUD) are Admin-only. Sidebar links per role live in `components/Sidebar.tsx`.

### API conventions
- List endpoints (`api/recibos.ts`, `api/solicitudes.ts`) build a parameterized `WHERE` from query params (`page`, `fecha_desde`, `fecha_hasta`, `vendedor`, `buscar`/`estado`), page size 20, and with `?export=csv` return an **xlsx** file (SheetJS) of up to 10000 rows instead of JSON.
- `api/solicitudes.ts` JSON pages add a clean client name and `ruc` per row via `lib/clientes.ts` `mapaNombreRuc()` / `nombreYRuc()` (Softland cache, falling back to parsing the stored text if SQL Server is down).
- `api/*/check.ts` return `{ maxId, total }`; the table components poll these on an interval to detect new rows and refetch.
- Attachments: `api/imagenes.ts` looks up filenames in `tbl_order_recibo_adjuntos` and returns MinIO presigned GET URLs (`lib/s3.ts`, objects under the `Adjuntos-Recibos/` prefix, overridable with `AWS_RECIBOS_PREFIX`; the old `Recibos/` folder only holds a few test files; 24h expiry). Attachments are keyed by recibo number only, and recibo numbers repeat across rutas, so a recibo can show another ruta's attachment.
- Push notifications: `PUT solicitudes/[id]` calls `lib/ntfy.ts` `notificarSolicitud()` (fire-and-forget, 5 s timeout, never throws) when the estado actually changes, only for vendedor rutas (`F` + digits, `esRutaVendedor()`; SAC, SUP, OTC, "Ruta Norte", ADMIN get no notification). It publishes to the ntfy topic `NTFY_TOPIC_PREFIX` + the solicitud's `ruta` lowercased (`gmv-f13`) with one write token (`NTFY_TOKEN`). Vendedores subscribe with their own ntfy tokens (stored in `db_preventa_umk.tbl_admin.token_notification`, not used by this app). Disabled when `NTFY_URL`/`NTFY_TOKEN` are unset.
- PDF printing of recibos is done client-side with jsPDF (`ReciboPrintModal.tsx`); toasts via `Toast.tsx`, confirmations via SweetAlert2.

## Environment

`.env` is loaded by `src/lib/env.ts` (dotenv, imported by every lib module). `.env.example` is incomplete — the full set of variables is in `docker-compose.yml`: `DB_*` (MySQL), `DB_SQLSRV_*` (SQL Server), `AWS_ENDPOINT` / `AWS_BUCKET` / `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` / `AWS_RECIBOS_PREFIX` (MinIO, default `Adjuntos-Recibos`), `SESSION_SECRET`, and optionally `NTFY_URL` / `NTFY_TOKEN` / `NTFY_TOPIC_PREFIX` (default `gmv-`).
