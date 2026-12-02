# Deploy FLUX: Render Free + Neon PostgreSQL

This is the default deployment configuration in render.yaml. Docker serves both
Laravel and React/Inertia. PostgreSQL lives in Neon; Render has no persistent disk.
Local development defaults to SQLite; compose.yaml uses SQLite. The Neon CLI
setup below switches your private local .env to PostgreSQL.

The old paid SQLite option remains in deploy/render-sqlite.yaml and
[its guide](render-sqlite-deployment.md). Do not delete an existing SQLite disk
until you have exported any data you want to retain. Switching database providers
starts a new database; this setup does not automatically copy SQLite users/orders.

## 1. Create the Neon database

1. Create a Neon account and project at https://neon.com/, or use the existing
   project linked by the CLI below. Choose a region near the Render service.
2. Open **Connect**, choose the branch, database and role, and turn **Connection
   pooling on**. Store that URL in Render's **DATABASE_URL secret**.
3. Turn pooling off and save the direct URL as **DATABASE_URL_UNPOOLED**.
4. Keep `sslmode=require` in both URLs. Do not paste real credentials into Git,
   screenshots, issues, or chat.

Example structure, not working credentials:

```text
postgresql://USER:PASSWORD@YOUR-ENDPOINT.neon.tech/neondb?sslmode=require
```

The Docker image includes pdo_pgsql. The URLs supply the host, username, password,
port and database name. Keep DB_CONNECTION=pgsql and DB_SSLMODE=require from the
Blueprint. Remove old SQLite settings and stale DB_URL / DB_MIGRATION_URL values.
Existing deployments may keep DB_URL (application) and DB_MIGRATION_URL (direct)
instead: these explicit overrides take precedence over Neon's native names.

Normal requests use the pooled connection; startup migrations use the direct
connection. PDO uses unnamed parameter-bound execution for pooling compatibility
across supported PHP/libpq versions, including PHP 8.3 in the Render image.

## Connect this checkout using the Neon CLI

The repository includes `neon.ts` for PostgreSQL only. Laravel keeps its existing
Eloquent models, PDO PostgreSQL driver, authentication, and role permissions.
Database credentials stay on the PHP server; React does not connect to Postgres.

```sh
npm install -g neon@latest
neon login
neon init -y --org-id org-square-block-07079512 --project-id green-forest-11778574 --branch production --services postgres
neon config plan
neon deploy
```

If an agent installer reports an unsupported Node version, use the Node version
it requires. When the Neon agent skills are already installed, rerun the same
`neon init` command with `--no-agent-setup` to finish linking without reinstalling
agent tooling. Do not create another project to work around a login failure.

Finish login in the browser on the same computer. Back up an existing `.env`
before pulling cloud settings. Review the plan before deploying to an existing
branch. The CLI writes the pooled `DATABASE_URL` and direct
`DATABASE_URL_UNPOOLED` into `.env` when it exists (otherwise `.env.local`).
Laravel reads `.env`; if the CLI creates `.env.local`, copy the two private
variables into your Laravel `.env`. Set `DB_CONNECTION=pgsql` and
`DB_SSLMODE=require`. Remove stale `DB_URL` / `DB_MIGRATION_URL` overrides, or
update them to the same branch: those explicit overrides take precedence.

Use a temporary Neon branch to validate new migrations before production. With
the desired branch URLs in your environment, initialize the schema and verify:

```sh
php artisan migrate --database=pgsql_direct --force
php artisan migrate:status --database=pgsql_direct
npm run build
php artisan serve
```

On Windows XAMPP, enable `extension=pdo_pgsql` in the active php.ini first. For
one-off CLI commands, `php -d extension=pdo_pgsql artisan ...` also enables it.
The Render Docker image already includes the driver. Use the direct connection
for migrations and admin commands; normal web requests use the pooled URL.
Do not use `migrate:fresh` on hosted data. Switching providers does not import
your local SQLite accounts, passwords, orders, or uploaded files.

The CLI configures Neon services; it does not deploy the PHP application to
Render. Configure the Render service separately. You can keep the existing
`DB_URL` / `DB_MIGRATION_URL` secret names, or use Neon's native `DATABASE_URL` /
`DATABASE_URL_UNPOOLED` names. If using the native names, remove the corresponding
`DB_URL` / `DB_MIGRATION_URL` entries from the service so stale overrides cannot
win. Keep all four values private; `.env`, `.env.local`, and `.neon` are ignored.

The optional PostgreSQL regression test uses an already migrated, disposable Neon
branch. It rolls back its own fixture data and does not reset the schema:

```powershell
$env:NEON_TEST_DATABASE_URL = '<pooled URL of your migrated test branch>'
php vendor/bin/phpunit tests/Feature/NeonPostgresTest.php
Remove-Item Env:NEON_TEST_DATABASE_URL
```

Without that explicit variable, the integration test is skipped and the regular
suite uses SQLite in memory. The live test covers pooled transactions, roles,
boolean and JSON fields, stock, checkout totals, and clearing the cart.

## 2. Configure Brevo email over HTTPS

Render Free blocks standard SMTP ports (25, 465, 587). The default Blueprint
uses the Brevo HTTPS API through Symfony's official mailer bridge. Resend remains
supported for existing deployments that select MAIL_MAILER=resend.

1. Create a free Brevo account at https://www.brevo.com/.
2. In **Settings > Senders, Domains & IPs > Senders**, add a sender with the
   name FLUX and an email address you control. Complete its email verification.
3. In **Settings > SMTP & API > API Keys & MCP**, generate an API key named
   Flux Render. Use a normal API key with Transactional email Read/write access,
   rather than an SMTP key or MCP key. Copy it privately into Render.
4. In your Render web service's **Environment** tab, configure:

```text
APP_ENV=production
APP_DEBUG=false
MAIL_MAILER=brevo
BREVO_API_KEY=YOUR_PRIVATE_BREVO_API_KEY
MAIL_FROM_ADDRESS=YOUR_VERIFIED_SENDER_EMAIL
MAIL_FROM_NAME=FLUX
QUEUE_CONNECTION=sync
SESSION_SECURE_COOKIE=true
```

Replace the two placeholders. Keep APP_KEY and the database URLs unchanged.
Remove old SMTP settings (MAIL_URL, MAIL_HOST, MAIL_PORT, MAIL_USERNAME,
MAIL_PASSWORD, MAIL_ENCRYPTION). Save and redeploy the latest commit.
Existing manually configured Render services need these environment changes;
updating render.yaml does not automatically change their settings.

Brevo has a free tier with 300 daily emails. Its documented temporary fallback
rewrites unauthenticated sender domains (including Gmail) to a brevosend.com
address. Authenticating a domain you control remains the recommended setup.
Do not use noreply@flux.com unless you control that address/domain.
Account/sender approval and provider rules still apply.

To verify delivery, sign in as an unverified customer, open /verify-email, click
Resend Verification Email, inspect Brevo's transactional logs, then open the
received link in the browser where that customer is signed in. Check spam too.
An accepted API request does not guarantee inbox delivery. API failures are
reported on the verification page and logged server-side. The mailer also serves
password resets and order notifications; no separate SMTP worker is required
with QUEUE_CONNECTION=sync. MAIL_MAILER=log is for local development and cannot
deliver email. Never commit the API key.

Sources: [Brevo API keys](https://help.brevo.com/hc/en-us/articles/40159485019794-Create-and-manage-your-API-keys),
[Brevo sender setup](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email),
[Brevo domain fallback](https://help.brevo.com/hc/en-us/articles/16045394674066-Troubleshooting-Domain-authentication).

## 3. Deploy using the repository Blueprint

1. Push the deployment files to main.
2. In Render choose **New > Blueprint**, connect
   `DEVOOPS-v/flux-commerce-react_inertia_laravel`, and choose main.
3. Use `render.yaml`. It creates a Docker web service named flux-commerce-neon
   with **plan: free**, no disk, and a /up health check.
4. Supply the requested secrets:

| Secret | What to provide |
| --- | --- |
| APP_KEY | Full output of `php artisan key:generate --show` |
| DATABASE_URL | Neon pooled connection URL, including sslmode=require |
| DATABASE_URL_UNPOOLED | Direct URL for the same Neon branch/database |
| ADMIN_EMAIL | Your chosen initial administrator email |
| ADMIN_PASSWORD | A unique password of at least 12 characters |
| BREVO_API_KEY | Your private Brevo transactional email API key |
| MAIL_FROM_ADDRESS | Your verified sender email |

Keep the production APP_KEY unchanged across redeployments. The key-generation
command above prints a key without modifying your local .env.

5. Create the service and wait for a successful build and /up health check.
6. Open the service's HTTPS URL and /login. Use the admin credentials you supplied.
7. After the initial admin is created, remove **both** ADMIN_EMAIL and
   ADMIN_PASSWORD from the environment. The bootstrap never resets passwords or
   promotes an existing non-admin account.

APP_URL defaults to RENDER_EXTERNAL_URL. Set it explicitly when adding a custom
HTTPS domain. Keep TRUST_PROXIES=true and SESSION_SECURE_COOKIE=true on Render.
Do not override the Docker command, build command or pre-deploy command.
The startup script runs migrations, optional repeatable catalog seeding, admin
bootstrap and Laravel caches before starting Apache on PORT.

## 4. Preserve uploaded images

Neon PostgreSQL retains accounts, orders, sessions and cache. It does not by itself
retain files uploaded into Render's temporary filesystem. Bundled demo product
images are part of the Git repository and survive redeployments.

For real admin uploads, configure a **private S3-compatible bucket** (Neon Object
Storage where available, or another provider), then add these environment values:

```text
PUBLIC_STORAGE_DRIVER=s3
AWS_ACCESS_KEY_ID=your-storage-access-key
AWS_SECRET_ACCESS_KEY=your-storage-secret
AWS_DEFAULT_REGION=your-provider-region
AWS_BUCKET=your-bucket-name
AWS_ENDPOINT=https://your-providers-s3-endpoint
AWS_USE_PATH_STYLE_ENDPOINT=true
```

Use the exact S3 endpoint/region/credentials supplied by the provider. PostgreSQL
credentials are NOT object-storage credentials. Storage availability and limits
can differ by provider/project region. For private buckets, leave AWS_URL unset:
product image URLs are signed for one hour and refreshed on a new page request.
If you deliberately use a public bucket/CDN, set AWS_URL to its public base URL.

Without this storage configuration, PUBLIC_STORAGE_DRIVER defaults to local.
Uploaded images will be temporary on Render Free; use the bundled catalog for a
read-only portfolio demo until durable storage is configured. Changing disks does
not copy existing uploaded files: transfer them separately before switching.

## Operations without Render Shell

Render Free has no Shell/SSH or one-off jobs. To run maintenance against Neon,
build the Docker image locally and copy .env.neon.example to **.env.neon**. Fill it
with the same production APP_KEY, APP_URL and database settings, then run:

```sh
docker build -t flux-commerce .
docker run --rm --env-file .env.neon flux-commerce php artisan migrate:status
docker run --rm --env-file .env.neon flux-commerce php artisan app:grant-admin verified-user@example.com
```

.env.neon is ignored by Git. If your app uses a pooled DB_URL, use the direct URL
in the local maintenance env file. Never run migrate:fresh or db:wipe against your
hosted database. app:backup-database is SQLite-only; use Neon's backup/restore tools
or a supported pg_dump/pg_restore workflow for PostgreSQL. Test your restore plan.

## Free-tier limits and troubleshooting

- Render Free spins down when idle; the next visitor can experience a cold start.
  Neon compute can also suspend when idle. These are usage-limited free services,
  not an always-on or unlimited production guarantee. Monitor both dashboards.
- This repository does not create a Neon project or a Render service automatically.
  Those steps and secret values belong to your accounts.
- `yarn start` in logs: the service is using Node instead of Docker. Create the
  Blueprint/Docker service and leave Docker Command blank.
- `Dockerfile not found`: repository and branch must contain the Dockerfile;
  Root Directory is blank, Dockerfile Path is ./Dockerfile, Build Context is .
- `could not find driver`: deploy the updated Dockerfile, not the native Node runtime.
- Neon authentication/connection error: check DB_URL, password encoding, endpoint,
  project availability and sslmode=require. Do not print the full URL in logs.
- Read-only filesystem/missing SQLite: the hosted connection should be pgsql with
  DB_URL; remove old SQLite environment overrides and redeploy.
- Missing uploads: enable the S3-compatible disk described above. Neon DB alone
  does not make the Render filesystem persistent.
- 403 after login: check verified email, admin role and per-action permissions.
- Email timeouts: use MAIL_MAILER=brevo and a valid API key, not SMTP port 587.

Sources: [Neon Laravel guide](https://neon.com/docs/guides/laravel),
[PHP PostgreSQL PDO options](https://www.php.net/manual/en/class.pdo-pgsql.php),
[Neon pricing and quotas](https://neon.com/pricing),
[Render Free limits](https://render.com/docs/free),
[Render Docker](https://render.com/docs/docker).

## Registration fails with 127.0.0.1:1025

That address is a development SMTP server, not a mail service on Render. In the
Render web service's **Environment** tab, set `APP_ENV=production`,
`APP_DEBUG=false`, `MAIL_MAILER=brevo`, `BREVO_API_KEY` to your private provider
key, and `MAIL_FROM_ADDRESS` to a sender verified by Brevo. Keep
`MAIL_FROM_NAME=FLUX`. Remove obsolete `MAIL_URL`, `MAIL_HOST`, `MAIL_PORT`,
`MAIL_USERNAME`, and `MAIL_PASSWORD` SMTP settings, then save and redeploy.
The entrypoint clears and rebuilds Laravel's cached configuration automatically.
Changing render.yaml alone does not update a manually created service's settings.

If registration previously failed after account creation, the account already
exists: sign in, then open `/verify-email` and resend after configuring delivery.
The application now keeps users signed in and unverified during a transport
outage, displays a retry message, and continues to protect verified-only routes.
It does not substitute log-only delivery or mark accounts verified. Logs and
stack traces are disabled on production error pages; server-side errors remain
available in Render logs. Actual email delivery requires a working provider key
and authorized sender and must be verified after redeployment.