# Deploy FLUX: Render Free + Neon PostgreSQL

This is the default deployment configuration in render.yaml. Docker serves both
Laravel and React/Inertia. PostgreSQL lives in Neon; Render has no persistent disk.
Local development and compose.yaml continue to use SQLite.

The old paid SQLite option remains in deploy/render-sqlite.yaml and
[its guide](render-sqlite-deployment.md). Do not delete an existing SQLite disk
until you have exported any data you want to retain. Switching database providers
starts a new database; this setup does not automatically copy SQLite users/orders.

## 1. Create the Neon database

1. Create a Neon Free account and project at https://neon.com/.
2. Choose a region near the Render service (the Blueprint uses Singapore).
3. Open **Connect**, choose your database and role, and turn **Connection pooling
   off** for the simplest initial setup.
4. Copy the PostgreSQL connection URL. Keep `sslmode=require` in its query string.
   Neon URLs normally start with `postgresql://`.
5. Save the URL only in Render's **DB_URL secret**. Do not paste real credentials
   into Git, screenshots, issues, or chat.

Example structure, not working credentials:

```text
postgresql://USER:PASSWORD@YOUR-ENDPOINT.neon.tech/neondb?sslmode=require
```

The Docker image includes pdo_pgsql and a modern libpq. DB_URL already supplies the
host, username, password, port and database name. Remove old DB_HOST, DB_DATABASE,
DB_USERNAME, DB_PASSWORD and DB_URL values copied from a different deployment.
Retain DB_CONNECTION=pgsql and DB_SSLMODE=require from the Blueprint.

For higher concurrency, use the pooled URL as DB_URL and add the **direct URL** as
DB_MIGRATION_URL. The startup script uses DB_MIGRATION_URL only for migrations;
normal application requests use DB_URL. Do not run migrations through transaction
pooling. A single small service can start with the direct connection for both.

## 2. Configure email over HTTPS

Render Free blocks standard SMTP ports (25, 465, 587). This Blueprint uses Laravel's
Resend API transport, not SMTP.

1. Create a Resend account and verify a sender domain/address permitted by it.
2. Generate an API key and store it as **RESEND_API_KEY** in Render.
3. Set **MAIL_FROM_ADDRESS** to the verified sender address.

Verification and password reset emails need a valid key and authorized sender.
Provider test senders may deliver only to your own account address. Follow the
provider's sender/domain requirements before expecting public signups to work.
Do not change MAIL_MAILER to smtp on Render Free. MAIL_MAILER=log is for local
checks only and does not deliver email.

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
| DB_URL | Neon direct connection URL, including sslmode=require |
| ADMIN_EMAIL | Your chosen initial administrator email |
| ADMIN_PASSWORD | A unique password of at least 12 characters |
| RESEND_API_KEY | Your email provider API key |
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
- Email timeouts: use MAIL_MAILER=resend and a valid API key, not SMTP port 587.

Sources: [Neon Laravel guide](https://neon.com/docs/guides/laravel),
[Neon pricing and quotas](https://neon.com/pricing),
[Render Free limits](https://render.com/docs/free),
[Render Docker](https://render.com/docs/docker).
