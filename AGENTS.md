# AGENTS.md

Guide for AI agents (and humans) working on Kushon. It describes the app **as it is today**, including what is broken.
Update it in the same change whenever you alter something it describes.

## What this is

Kushon tracks manga / light novel collections. Admins register titles and their volumes; users mark which volumes
they own and can opt in to an email when a title gets a new volume.

- `backend/`: NestJS 12 REST API, Prisma 7, JWT auth, Nodemailer
- `frontend/`: React 19 SPA, React Router 7, Vite 8, plain CSS
- npm workspaces monorepo on **Node 24** (24.9 or later, for Jest) and npm 11. Install from the root only.
- Database: chosen by the `MODE` env var: **`dev` = local SQLite, `prod` = PostgreSQL** (Heroku)

**Language:** all user-facing text (UI, API `message` fields, emails) is Brazilian Portuguese. Identifiers are English.

## Running locally (no Docker)

```bash
npm install                                  # from the repo root
cp backend/.env.example backend/.env         # only if backend/.env does not exist
cd backend
npm run db:local                             # create/update kushon.db and generate both Prisma clients
npm run prisma:seed                          # once, on an empty database (it is not idempotent)
cd ..
npm run start:backend                        # terminal 1: http://localhost:3000/api
npm run start:frontend                       # terminal 2: http://localhost:5173
```

### `MODE`

| `MODE` | Database | `DATABASE_URL` |
| --- | --- | --- |
| `dev` | SQLite, `kushon.db` at the repo root | ignored |
| `prod`, or not set | PostgreSQL | required |

Any other value stops startup. Set it in `backend/.env` (`.env.example` uses `dev`) or per command, e.g.
`MODE=prod npm run start:backend`; the shell wins over `.env`. The app and the seed script follow `MODE`. The Prisma CLI
does not: `db:local` is always SQLite, and every other `prisma:*` / `db:*` script except the seeds uses `DATABASE_URL`.
`MODE` only picks the database; it is unrelated to `NODE_ENV` and to Vite's `import.meta.env.MODE`.

Seeded logins: `admin@kushon.com` / `admin123` and `user@kushon.com` / `user123`.

- Do not use the root `npm start`, `start:db`, `stop:db` or `clean` scripts: they drive a Docker Postgres container.
- The database is `kushon.db` at the repo root (gitignored). To reset it, stop the backend, delete the file, then rerun
  `db:local` and `prisma:seed`.
- Run backend commands from `backend/`: `.env`, the SQLite client and `uploads/` are found via the working directory.
- The backend refuses to start without a `JWT_SECRET` of at least 32 characters, or in `prod` without `DATABASE_URL`
  (`backend/src/config/env.validation.ts`).
- SMTP is optional. Without it, sends fail, are logged, and do not fail the request.
- If `frontend/dist` exists, the backend also serves it as the SPA. That is how production works; locally, a stale
  build on port 3000 can be confusing.
- `npm install` with a newer npm can rewrite `package-lock.json`. Do not commit that churn by accident.

## Checks

| Command (from the root) | State today |
| --- | --- |
| `npm test` | passes: backend (Jest) and frontend (Vitest) |
| `npm run test:new-lines` | coverage of new lines; must be at least 95% (see Testing rules) |
| `npm run test:mutation:new-lines` | mutation testing of new lines (see Testing rules) |
| `cd backend && npx tsc --noEmit` and `npm run build` | pass |
| `cd frontend && npm run build` | passes; it also type-checks |
| `cd backend && npx eslint "{src,test}/**/*.ts"` | **324 problems**, mostly Prettier, mostly in `src/` |
| `cd frontend && npm run lint` | **40 problems** |

There is no CI, so run these yourself, and check UI changes in the running app. Aim for no *new* errors.
`npm run lint` in `backend` runs with `--fix` and reformats most of the codebase; use the `npx eslint` form above unless
a mass reformat is the task.

## Testing rules

These apply to **every change**, by people and agents alike:

1. **New and changed code comes with tests** in the same change, covering the failure cases and not only the happy path.
2. **Coverage of new lines: aim for 100%.** If that is not possible, **95% is the minimum**, and you must say which lines
   are not covered and why. Check with `npm run test:new-lines`, which fails below 95%.
3. **All tests are checked with mutation testing.** Run `npm run test:mutation:new-lines` (add `backend` or `frontend` for
   one side). When routes or DTOs changed, also run `npm run test:mutation:decorators` in `backend/`. For every survivor,
   add the missing test or remove the dead code; report the ones left because they have no visible effect.
4. Do not reach the numbers by excluding files, lowering thresholds, or writing tests that assert nothing.

"New" means different from `origin/main`, including uncommitted files; pass another commit as the last argument to compare
with that. Only `main.ts` (server startup) is exempt from mutation testing. Its few lines still count for coverage.

## Backend tests

Backend tests always use local SQLite, in their own `kushon.test-*.db` files at the repo root (gitignored). They never
open `kushon.db` or `DATABASE_URL`, whatever `.env` or the shell says, and need no setup: the test database is built from
`schema.prisma` on every run. Unit tests are `backend/src/**/*.spec.ts`; `npm test` runs both. API tests are
`backend/test/*.e2e-spec.ts`:

```ts
describe('Feature (e2e)', () => {
  let app: TestApp;
  beforeAll(async () => { app = await TestApp.start(); });
  beforeEach(() => app.reset());        // empty database for every test
  afterAll(() => app?.stop());

  it('does something', async () => {
    const user = await app.fixtures.user();
    const title = await app.fixtures.title({ volumes: 2 });
    const { body } = await app.api(user).get(`/api/user/titles/${title.id}/volumes`);
    expect(body.data).toHaveLength(2);
  });
});
```

In `backend/test/support/`:

- `TestApp`: the real app plus a `TestDatabase`. `api(user?)` is a supertest client, logged in when given a user;
  `db.prisma` inspects the data; `sendEmail` is the mock that replaces real email.
- `TestDatabase`: `create()` (fresh migrated database), `reset()` (delete all rows), `close()`. Use it alone for tests
  that need the database but not HTTP.
- `Fixtures`: `user`, `admin`, `publisher`, `title`, `ownedVolume`, `emailPreference`. Add new builders here.

Rules:

- A new Prisma model must be added to `TestDatabase.reset()`, children before parents. Tests fail with a message if not.
- Send catalog writes as `app.fixtures.admin()`.
- Uploads in tests go to a temporary folder (`UPLOADS_DIR`). List them with `app.uploads()`.
- Jest does not type-check; `npx tsc --noEmit` does. Keep `maxWorkers` low: more ran a 4 GB machine out of memory.
- SQLite is not PostgreSQL: the migrations in `prisma/migrations/` are not covered by these tests.

- Jest loads Nest's ES modules only with `NODE_OPTIONS=--experimental-vm-modules`. The npm scripts set it; a bare
  `npx jest` fails.

## Frontend tests

Vitest and Testing Library, next to the code as `*.test.ts(x)`. In `frontend/src/test/`:

- `mockApi(replies)`: replaces `fetch`, e.g. `{ 'GET /titles': ok([]), 'DELETE /titles/7': refused('...') }`. Also accepts
  `'offline'` and `{ status, body }`. Returns the `requests` that were sent.
- `renderPage(<Page />, { path, url })`: renders a page with routing and toasts.

## Mutation testing

```bash
npm run test:mutation:new-lines                # from the root: only new lines
cd backend && npm run test:mutation            # the files listed in stryker.config.mjs
cd backend && npm run test:mutation:decorators # removes decorators one by one; optionally pass files
```

- Reports are in `reports/mutation/mutation.html` of each workspace. A first full backend run takes about 25 minutes or
  more; later ones only redo what changed. Add `-- --force` to redo everything, e.g. after upgrading packages.
- Stryker never removes decorators such as `@AdminOnly()` or `@Min(1)`; the decorators script does. Every removal should
  be noticed. Add new controllers and DTOs to `DEFAULT_FILES` in `backend/scripts/mutate-decorators.js`, and new areas to
  `mutate` in `stryker.config.mjs`.
- A survivor means a missing test, dead code, or a change with no visible effect (log text). Do not write tests for the last kind.
- In code Stryker mutates, do not give decorated parameters a default value (`@UploadedFiles() files = []`): its output
  loses the decorator and the baseline fails.
- If the machine runs out of memory, a killed process can be counted as a timeout. Look for `SIGKILL` in the output.

## Changing the database schema

`backend/prisma/schema.prisma` (PostgreSQL) is the only schema you edit. `db:local` derives the gitignored
`schema.sqlite.prisma` from it, because Prisma fixes the provider when it generates a client. Connection settings for the
Prisma CLI are in `prisma.config.mjs` (PostgreSQL) and `prisma.sqlite.config.mjs` (local). There are therefore two
clients: PostgreSQL in `@prisma/client` and SQLite in `backend/generated/prisma-sqlite` (gitignored).
`infra/database/prisma-client.ts` picks one from `MODE`.

1. Edit `schema.prisma`.
2. Run `npm run db:local` in `backend/`, then restart the backend.
3. Add a PostgreSQL migration for production. No Postgres server is needed to write one:

   ```bash
   cd backend
   git show HEAD:backend/prisma/schema.prisma > /tmp/old.prisma
   mkdir prisma/migrations/<YYYYMMDDHHMMSS>_<name>
   npx prisma migrate diff --from-schema /tmp/old.prisma \
     --to-schema prisma/schema.prisma --script \
     > prisma/migrations/<YYYYMMDDHHMMSS>_<name>/migration.sql
   ```

   Review the SQL: it has only been generated, not run against Postgres.

Rules:

- Do not run `prisma:migrate`, `prisma:reset` or `db:deploy` for local work: they act on the PostgreSQL `DATABASE_URL`
  even when `MODE=dev`.
- Never call `new PrismaClient()` from `@prisma/client`: it ignores `MODE`. Inject `PrismaService`, or use
  `getPrismaClientClass()` in scripts. Importing types and enums from `@prisma/client` is fine.
- `infra/database/postgres-options.ts` decides on SSL: remote databases are encrypted without checking the certificate, which
  Heroku needs; `?sslmode=disable` and `?sslmode=verify-full` in `DATABASE_URL` change that.
- The SQLite driver must keep `timestampFormat: 'unixepoch-ms'`, or dates in existing databases become unreadable.
- `prisma` and `@prisma/*` must have the same version. `prisma@latest` may be a release candidate; check before upgrading.
- Detect Prisma errors by `error.code` (e.g. `'P2002'`), not `instanceof`: each client has its own error classes.
- Keep to features both databases support: no scalar lists, `@db.*` types, or `mode: 'insensitive'`. Enums are fine.

### Data model

```
Publisher 1─* Title 1─* Volume 1─* UserVolume *─1 User 1─* UserRole (ADMIN | USER)
                    1─* NotificationPreference *─1 User
```

- IDs are UUID strings; tables are snake_case via `@@map`, columns camelCase.
- Unique: `Publisher.name`, `User.email`, `Title(publisherId, name)`, `Title(publisherId, slug)`,
  `Volume(titleId, number)`, `UserVolume(userId, volumeId)`.
- Deleting a title cascades to volumes and preferences, but `UserVolume -> Volume` is `Restrict`.
- `Volume.releaseAt` and `UserVolume.notified` exist in the schema, but no feature writes them.

## Backend

Folders follow Clean Architecture names; the dependencies do not strictly follow it.

```
backend/src/
  main.ts                 bootstrap: env check, CORS, /uploads, SPA fallback
  config/                 MODE, env check, and configure-app.ts (ValidationPipe, /api prefix; shared with tests)
  app.module.ts           module registration, HTTP logger
  presentation/           controllers, modules, guards, pipes, interceptors, middleware
  application/            services, DTOs, JWT strategy
  infra/                  PrismaService and the concrete repositories that are actually used
  domain/                 entities and enums; domain/repositories/ interfaces are unused
```

How it really works:

- Titles and publishers: controller -> concrete repository, with no service in between.
- Auth: controller -> `AuthService` -> `UserRepository`.
- User progress and notifications: controller -> service -> `PrismaService` directly.
- `TitleRepository.update` sends the new-volume emails itself, one at a time, inside the request.
- `DatabaseModule` is global and provides the single `PrismaService`. Do not list `PrismaService` in other modules.
- `AuthModule` reads `process.env.JWT_SECRET` at import time, before `ConfigModule` loads `.env`. It works because
  `config/app-mode.ts` loads `.env` when imported, so `app.module.ts` must keep importing `PrismaService` first.

### API

All routes are under `/api`.

| Route | Access |
| --- | --- |
| `POST /auth/register`, `POST /auth/login` | public |
| `GET /auth/me` | JWT |
| `GET /titles`, `GET /titles/:id`, `GET /titles/:id/volumes` | public |
| `POST /titles`, `PUT /titles/:id`, `DELETE /titles/:id` | admin |
| `GET /publishers` | public |
| `POST /publishers` | admin |
| `GET`, `PUT /user/titles/:titleId/volumes` | JWT |
| `GET`, `PUT /user/titles/:titleId/notifications` | JWT |

- **Envelope:** `{ success, data?, message? }`. Most controllers catch errors and return `success: false` with
  **HTTP 200/201**, even for a wrong password or a missing title. Clients must check `success`, not just the status.
  Real 4xx/5xx codes come only from the guards (401 no valid token, 403 not an admin), input and upload validation
  (400, or 413 for a file that is too big), and uncaught errors.
- `GET /titles` and `GET /titles/:id` do **not** include volumes; call `/titles/:id/volumes`.
- JWTs last 24h with no refresh. `req.user` is `{ id, name, email, roles }`, reloaded from the database per request.
- **Title writes:** `POST /titles` and `PUT /titles/:id` accept plain JSON, or multipart with the JSON as a string in
  `data` plus images in `mainCover` and `volume_<n>`. `JsonDataPipe` validates both forms against the DTO. Declare such
  parameters as `JsonData<SomeDto>`, not `SomeDto`, or the global pipe rejects multipart bodies.
- **Cover uploads:** use `@CoverUpload()`. It accepts JPG, PNG, GIF and WebP up to 5 MB, picks the saved extension from
  the MIME type (never the client's file name), and deletes the files when the request fails.
- `PUT /titles/:id` only *adds* volumes whose number is new. It never renames or removes existing ones.
- Uploads are written to `backend/uploads/` and stored in the database as `/uploads/<file>`. Replaced files,
  and those of deleted titles, are not removed.

### Error messages

- The API answers in Portuguese, with a text that can be shown to the user as is. Give every DTO decorator a `message`.
  Validation errors come as `message: string[]`, one per field.
- Never send `error.message` of an unexpected error to the client: log it and answer with a general text.
- In the frontend, `apiService` throws an `ApiError` with a user-ready message, also when offline, for an expired session
  and for files that are too big (`utils/errors.ts`). Show it with `getErrorMessage(error, 'Erro ao ...')`, and show
  `response.message` when `success` is `false`.

### Adding a backend feature

1. Schema change, if any (see above).
2. DTO class with `class-validator` decorators in `application/dtos/`. The global pipe rejects unknown fields, but only
   for DTO *classes*; inline body types are not validated.
3. Service in `application/services/`, using `PrismaService` or a repository in `infra/repositories/`.
4. Controller in `presentation/controllers/`, with the envelope above and `@UseGuards(JwtAuthGuard)` for logged-in users or
   `@AdminOnly()` for admins.
5. Module in `presentation/modules/`, registered in `app.module.ts`.
6. API test in `test/`, with any new fixtures. Also add the route to the right list in `test/access-control.e2e-spec.ts`,
   which fails until every route is classified as public, logged-in or admin.

Roles are read from the database on every request, so removing someone's `ADMIN` role takes effect immediately.

## Frontend

```
frontend/src/
  App.tsx          all routes
  pages/           one component + CSS file per screen
  components/      Layout, Header, ProtectedRoute, ImageUpload, VolumeGrid, VolumeUploadGrid, Toast, Skeleton
  contexts/        AuthContext (useAuth), ToastContext (useToast)
  services/api.ts  apiService: HTTP methods and response types
  utils/logger.ts  console logger
  data/mockTitles.ts  only its Volume type is used (by VolumeGrid)
```

| Path | Page | Access |
| --- | --- | --- |
| `/`, `/register` | LoginPage, RegisterPage | public; redirect when logged in |
| `/user`, `/all-titles`, `/my-titles`, `/title/:titleId` | UserPanel, AllTitles, MyTitles, TitleDetail | logged in |
| `/admin`, `/admin/edit/:titleId` | AdminPanel, EditTitle | `ADMIN` |

- **State:** React state plus the two contexts. No data-fetching, form or UI library. Pages fetch in `useEffect`.
- **API calls:** add a typed method to `apiService`. `AuthContext` is the exception and uses `fetch` directly.
  The token is in `localStorage` under `token`.
- **Feedback:** `showToast(message, 'success' | 'error' | 'warning' | 'info')`. Handle both a thrown error and
  `success: false`.
- **Protected pages:** wrap in `<ProtectedRoute>` (optionally `requiredRole="ADMIN"`) and `<Layout>`. This is UX only;
  the API must enforce access itself.
- **Env:** `VITE_API_URL` must include `/api`. Image URLs are built by stripping `/api` from it, in code repeated in
  each page. `frontend/.env` and `.env.production` are committed, so never put secrets in them.
- **CSS is global**, except the Login and Register modules. Classes such as `.title-card`, `.titles-grid`,
  `.back-button` and `.form-group` are defined in several page files and override each other. Use `*.module.css` for new
  screens, and check the other pages when you edit a shared class name.
- Usual colors: `#3498db` primary, `#2c3e50` text, `#7f8c8d` muted, `#27ae60` success, `#e74c3c` error.
  Main breakpoint: 768px.
- TypeScript is `strict` with `noUnusedLocals`, and type-only imports need `import type` / `type`. The backend is not strict.

## Deployment (Heroku)

- `heroku-postbuild` in the root `package.json` generates the PostgreSQL client and builds both apps.
- `Procfile`: the release phase runs `db:deploy` (migrations, then seed); web runs `node dist/src/main`.
- Set `MODE=prod` in the config vars. It is also the default when `MODE` is missing.
- CORS allows localhost and any `*.herokuapp.com`; a custom domain needs a change in `main.ts`.
- `nixpacks.toml` is left over from Railway and targets Node 18, which no longer works.
- Heroku installs from the root `package-lock.json`. The lockfiles inside `backend/` and `frontend/` are not used by it.

## Known issues

Confirmed against the running app unless marked *(from code)*. Do not copy these patterns into new code, and do not fix
them silently inside unrelated work.

**Security**

1. The release phase seeds production with the documented `admin123` admin account. *(from code)*

**Broken behavior**

2. A title cannot be deleted once any user has saved progress on it. The admin gets a message saying so; whether to allow
   it is an open product decision.
3. The admin forms have no publisher field and always send `publishers[0]`, so editing a title can silently move it to
   another publisher. *(from code)*
4. `AllTitles` always shows "0 de 0 volumes", and `AdminPanel` shows 0 volumes after adding or deleting a title, because
   `GET /titles` has no volumes. *(from code)*
5. Slugs drop accented letters ("Ação Não" becomes `ao-no`), so different names can collide.

**Debt**

6. `UserPanel` and `MyTitles` make two sequential requests per title. A "my titles" endpoint would replace them.
7. Uploads live on the local disk, which Heroku wipes on restart. About 90 sample uploads are committed in
    `backend/uploads/`, and new local uploads show up in `git status`; do not commit them.
8. Placeholder covers depend on the external `via.placeholder.com`.
9. Unused code: `AppController` / `AppService`, `domain/repositories/`, `domain/entities/volume.entity.ts`. The startup route log always prints 0 routes.

## Other docs

Where these disagree with this file, trust this file.

- `README.md`: feature overview. Its setup is Docker/Postgres only, it says `SMTP_PASSWORD` (the code reads
  `SMTP_PASS`), its `VITE_API_URL` lacks `/api`.
- `backend/README.md`: describes the intended architecture rather than the actual one.
- `PLANEJAMENTO.md`: original plan (Portuguese), historical.
- `docker-commands.md`, root `.env.example`, `frontend/README.md`: obsolete or template content.
