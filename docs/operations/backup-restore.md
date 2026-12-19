# KOJACHEE database and Storage backup

## Why this workflow exists

The connected Supabase organization is currently on the Free plan. Supabase documents automatic daily database backups for Pro, Team and Enterprise projects; Free projects should export data with the Supabase CLI and keep off-site copies. Storage object bytes are not included in database dumps, so this workflow exports them separately.

The scheduled workflow creates an encrypted backup containing:

- Supabase roles, schema and data SQL dumps.
- Exact row counts for core application tables.
- Every Storage bucket's configuration and every object file.
- SHA-256 checksums for every Storage object.
- A backup manifest with the source commit and run ID.

The archive is encrypted with authenticated AES-256-GCM before it is uploaded as a GitHub Actions artifact. The encryption key is not stored in the repository.

## One-time GitHub secret setup

Do not paste any database password, service-role key or encryption key into a ChatGPT conversation or a source file.

In the GitHub repository, open **Settings → Secrets and variables → Actions → New repository secret** and add:

| Secret name | Value |
|---|---|
| `SUPABASE_DB_URL` | Database connection URI from Supabase **Connect**. Prefer the Session pooler URI if direct IPv6 connectivity is unavailable. |
| `SUPABASE_SERVICE_ROLE_KEY` | The project's server-only `service_role` key from Supabase API Keys. Never use this key in the browser or frontend. |
| `KOJACHEE_BACKUP_ENCRYPTION_KEY` | A randomly generated passphrase with at least 32 characters. Keep a separate copy in a password manager. |

A passphrase can be generated locally with `openssl rand -base64 48`. Add the output directly as the GitHub secret; do not send it in chat.

The Supabase project URL is configured in the workflow as the public project endpoint. No service-role credential is committed.

## Run and schedule

- The encrypted backup runs daily at **02:15 UTC**.
- To run it immediately, open **GitHub → Actions → KOJACHEE encrypted offsite backup → Run workflow**.
- A successful run uploads an encrypted artifact named `kojachee-backup-RUN_ID`.
- GitHub artifact retention is set to 90 days. Download and retain important archives in a separately controlled long-term location if a longer retention period is required.

The workflow fails closed if any required secret is missing, if a database dump is empty, if a Storage object cannot be downloaded, or if encryption fails.

## Restore rehearsal

The restore workflow is deliberately limited to a **disposable local Supabase stack**. It never connects to or overwrites the production database.

1. Open **GitHub → Actions → KOJACHEE backup restore rehearsal → Run workflow**.
2. Enter the successful backup's numeric GitHub Actions run ID.
3. Select `RESTORE-TO-LOCAL` as the confirmation.
4. The workflow downloads and authenticates the encrypted artifact, starts a fresh local Supabase stack, replays the repository's migrations, restores the data, and restores Storage files.
5. It compares exact row counts for core tables and downloads every restored Storage object again to verify its SHA-256 checksum.

A successful rehearsal proves that the repository's migration chain can accept the captured data and that the archived Storage files can be uploaded and retrieved intact. It does not claim that a production cutover or production restore was performed.

## Important scope notes

- The SQL schema dump is retained in the archive. The rehearsal rebuilds schema from version-controlled migrations and then restores data-only SQL; this also checks migration/data compatibility.
- Supabase Auth provider settings, API keys, SMTP settings, Edge Function secrets and DNS settings are platform configuration and must be documented separately.
- A production restore is a separate, downtime-causing operation. It must be planned and explicitly confirmed through Supabase's supported restore process; this workflow never performs it.
