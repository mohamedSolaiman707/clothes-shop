# ZOMA backup and resilience operations

## Scheduled free export
Run daily: `npm run backup:export -- ./backups`
Gzipped JSON + SHA256 manifest. Contains customer PII: private encrypted storage only, retain 30 daily + 12 monthly, test restore quarterly. GitHub Actions cron `15 1 * * *`, inject `DATABASE_URL` as secret, upload private artifact/private S3. Never commit backups.

## Alerts
Set server-only `ADMIN_ALERT_WEBHOOK_URL`. Checkout/database/image/risky-order events POST JSON and structured-log, deduped 10 minutes per event per instance.

## CAPTCHA-ready
Set `NEXT_PUBLIC_TURNSTILE_SITE_KEY` + server-only `TURNSTILE_SECRET_KEY`. Server enforces for risky/repeat orders; without keys phone/IP rate limits remain.

## Health
`GET /api/health` returns 200/503 without PII.

## Before real traffic
Atlas paid backups/PITR, Vercel commercial plan, custom domain + Clerk production, restore drill.
