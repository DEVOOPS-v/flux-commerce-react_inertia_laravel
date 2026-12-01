# Deploy FLUX to Render with SQLite

This setup uses a Docker web service and a **paid persistent disk**. Render Free
cannot retain SQLite files or uploads across restarts. Review the service and disk
charges in Render before creating the Blueprint. No PostgreSQL service is needed.

## 1. Publish the deployment files

Commit and push these files to your repository's `main` branch. They are not live
until you create a service in your own Render account.

## 2. Generate a new production application key

Run locally:

```powershell
php artisan key:generate --show
```

Copy the full `base64:...` output into Render's APP_KEY secret. This command does
not change your local .env. Keep the production key unchanged across redeploys.
If PHP is unavailable, build the image and run:

```sh
docker build -t flux-commerce .
docker run --rm flux-commerce php artisan key:generate --show
```

## 3. Create the Render Blueprint

1. In Render choose **New > Blueprint** and connect
   `DEVOOPS-v/flux-commerce-react_inertia_laravel`.
2. Choose `main`, with `deploy/render-sqlite.yaml` at the repository root.
3. Review the paid web service, Singapore region, and 1 GB disk at `/var/data`.
4. Supply the secrets requested by Render:

| Secret | Value |
| --- | --- |
| APP_KEY | New Laravel key from step 2 |
| ADMIN_EMAIL | Your chosen initial admin login email |
| ADMIN_PASSWORD | A unique password of at least 12 characters |
| MAIL_HOST | Your email provider's SMTP hostname |
| MAIL_USERNAME | SMTP username supplied by the provider |
| MAIL_PASSWORD | SMTP password/API credential supplied by the provider |
| MAIL_FROM_ADDRESS | A sender address verified with that provider |

The supplied SMTP configuration uses port 587 with automatic STARTTLS. Adjust
MAIL_PORT and MAIL_SCHEME if your provider requires something else. Configure real
mail: registration verification and password resets require it. `MAIL_MAILER=log`
is only useful for local testing; it does not deliver email.

5. Create the Blueprint. The image installs production PHP dependencies and builds
   React assets. At startup it creates the SQLite file if missing, runs migrations,
   adds the optional catalog, bootstraps the chosen admin, links uploads, caches
   configuration/routes/views, and starts Apache on Render's PORT.
6. Wait for `/up` to become healthy. Open the service's `https://...onrender.com`
   URL, then `/login`. Use your chosen ADMIN_EMAIL and ADMIN_PASSWORD.
7. Remove **both** ADMIN_EMAIL and ADMIN_PASSWORD from Render's environment after
   the first successful boot. Redeploying never resets an existing admin password.

APP_URL automatically uses RENDER_EXTERNAL_URL. If you attach a custom domain, set
APP_URL explicitly to its full HTTPS URL and redeploy. Secure session cookies and
trusted forwarded HTTPS headers are configured by the Blueprint.

Do not set a build/start/pre-deploy command in Render; use the Dockerfile defaults.
SQLite migrations must run at startup because the persistent disk is unavailable
in build and pre-deploy containers.

## Stored data and redeployments

- `/var/data/database.sqlite`: application database, users, sessions and cache.
- `/var/data/uploads`: uploaded product images, exposed through `/storage`.
- `/var/data/backups`: manually created database backups, never publicly served.
- `SEED_DEMO_DATA=true` adds eight catalog products on a fresh database without
  Faker or development dependencies. Existing products, stock and prices remain
  unchanged. Set it to false after initial setup if you do not want missing demo
  products recreated on future starts.
- QUEUE_CONNECTION=sync delivers confirmation mail without a separate queue worker.
- Use **one instance**. The SQLite disk cannot be shared across scaled instances.
- The repository, Docker image, and deployment do not contain your local database,
  uploaded files, local admin credentials, .env, or Vite hot-file.
- Never use migrate:fresh, db:wipe, or repeated full DatabaseSeeder runs in production.

## Admin and backup operations

Use the Render service's **Shell** (against the running service and its disk):

```sh
gosu www-data php artisan app:grant-admin verified-user@example.com
gosu www-data php artisan app:backup-database
```

The grant command requires an existing verified account. The backup command uses
SQLite VACUUM INTO so WAL transactions are included consistently. Export backups
from the service to a separate secure location regularly; a backup on the same
disk is not a disaster-recovery copy. Do not commit database backups to Git.
For recovery, stop writes and restore a tested backup with the same APP_KEY.

## Test Docker locally

```powershell
Copy-Item .env.docker.example .env.docker
php artisan key:generate --show
# Paste that key into APP_KEY in .env.docker.
# Optionally set ADMIN_EMAIL and ADMIN_PASSWORD there as well.
docker compose up --build -d
docker compose logs -f app
```

Open http://localhost:8080. Local Compose uses log mail and non-secure cookies for
HTTP; Render uses your real SMTP provider and secure HTTPS cookies. To exercise
email locally, change the Compose MAIL_MAILER override and supply SMTP settings.
`docker compose down` preserves the named database/upload volume. Do not use
`docker compose down -v` unless you intend to erase local container data.

## Troubleshooting

### Render runs yarn start and reports Command start not found

This means the service is using a native Node runtime or a custom command instead
of this repository's Docker setup. Adding an npm/yarn start script does not
install the PHP runtime or configure persistent SQLite storage.

Push Dockerfile, render.yaml, docker/, and the related deployment changes first.
Then use **New > Blueprint** with this repository and main branch. Alternatively,
create a **Web Service** with Language **Docker**, Dockerfile Path `./Dockerfile`,
and Docker Context `.`. Leave Docker Command empty so the image's default startup
runs. Existing native Node services do not switch just because a Dockerfile is
added to the repository. Recreate the service using the supplied Blueprint and
configure its required secrets and paid disk before relying on its live URL.

Keep package.json and package-lock.json in sync. This project uses Vite, React 18,
Inertia 2 and Tailwind 3; an unrelated Vite Plus/React 19 manifest requires a
separate migration and will fail the Dockerfile's npm ci step against this lockfile.


- Startup fails with APP_KEY: supply a valid Laravel `base64:` key, then redeploy.
- SQLite unable to open/readonly: confirm the disk is mounted at `/var/data`, with
  DB_DATABASE=/var/data/database.sqlite and the supplied startup script enabled.
- HTTPS/CSRF or mixed-content problems: APP_URL must match your public HTTPS host;
  retain TRUST_PROXIES=true and SESSION_SECURE_COOKIE=true on Render.
- Images vanish after restart: retain PUBLIC_STORAGE_PATH=/var/data/uploads.
- Admin email already belongs to a non-admin: remove bootstrap secrets; verify that
  account and use app:grant-admin. Bootstrap deliberately refuses to promote it.
- Email not received: check provider credentials, verified sender, and Render logs.

Sources: [Render Docker](https://render.com/docs/docker),
[Render persistent disks](https://render.com/docs/disks),
[Render Blueprint reference](https://render.com/docs/blueprint-spec),
[Laravel deployment](https://laravel.com/docs/12.x/deployment).
