# beatpot-toto backend

A Flask API for a small group to place virtual-point bets on BEMANI PRO LEAGUE SEASON 6 (DDR / SDVX / IIDX).

- Official site (p.eagate.573.jp): schedule, lineups, results, standings
- bpl-predict: betting pool data, blended with our group's bets to compute odds
- Odds are fixed at the deadline, bets settle automatically, and the server tracks refills and the group ranking

Virtual points only. Nothing is connected to money.

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `SECRET_KEY` | ✅ | JWT signing key. Use a random string of 32+ characters |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | ✅ (first start) | The admin account is created on first start if it doesn't exist |
| `CORS_ORIGINS` | ✅ | Frontend address(es), comma-separated. Example: `https://beatpot-toto.pages.dev` |
| `DATABASE_URL` | | Uses this DB if set (e.g. PostgreSQL). Otherwise SQLite at `$DATA_DIR/beatpot.db` (`/data` in docker-compose) |
| `TZ` | | Default `Asia/Seoul` (logs only; the DB is always UTC) |
| `SCHEDULER_ENABLED` | | Default `true`. Runs automatic scraping, closing and settlement |

Everything else (starting points, refills, odds blending, bet limits and stake step (default 100pt), ranking weights, scrape intervals) is changed on the admin page (`/api/admin/settings`).

## Deploying on Synology (Container Manager, docker-compose.yml)

1. In File Station, create the data folder: `/volume1/docker/beatpot/beatoto/data` (outside the project folder, so it survives a rebuild).
   If your shared folder lives elsewhere, change the left side of `volumes:` in `docker-compose.yml`.
2. Upload the `backend/` folder to the NAS (e.g. `/volume1/docker/beatpot-toto/backend`).
3. Copy `.env.example` to `.env` in that same folder and fill it in (`.env` is not in the repo):
   - `SECRET_KEY`: `python -c "import secrets; print(secrets.token_urlsafe(48))"`
   - `ADMIN_USERNAME` / `ADMIN_PASSWORD`: used once, to create the admin on first start
   - `CORS_ORIGINS`: your Cloudflare Pages address (and custom domain if any), comma-separated
4. Container Manager → **Project** → **Create** → set the path to the uploaded `backend` folder → it picks up `docker-compose.yml` → build and start.
5. **Reverse proxy** (Control Panel → Login Portal → Advanced → Reverse Proxy):
   - Source: `HTTPS`, your backend domain, port 443
   - Destination: `HTTP`, `localhost`, port `5100`
   - Attach the certificate to the domain under Control Panel → Security → Certificate
6. Check: the container turns **healthy**, and `https://<domain>/api/health` → `{"status":"ok"}`.
7. Log in as the admin, change the password from the account menu, then you may delete `ADMIN_PASSWORD` from `.env`.

**Updating:** upload the changed files over the `backend` folder → Project → Stop → Build (or clean/rebuild) → Start. The DB in the data folder stays.

> gunicorn must run with **one worker** (`--workers 1 --threads 8`, set in the Dockerfile). The scheduler runs inside the process, so more workers would run scraping and settlement in duplicate.

## Backup

Stop the container, then copy `beatpot.db` from the data folder (`/volume1/docker/beatpot/beatoto/data` by default). The DB runs in WAL mode, so if `beatpot.db-wal` and `beatpot.db-shm` exist, copy them together with it.

## Local development

```bash
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt      # macOS/Linux: .venv/bin/pip
.venv/Scripts/python -m pytest                     # tests
SECRET_KEY=dev-secret-key-that-is-at-least-32-bytes ADMIN_USERNAME=admin ADMIN_PASSWORD=admin1234 \
  .venv/Scripts/python -m flask --app wsgi run -p 5100
```

To run without scraping, set `SCHEDULER_ENABLED=false`. You can trigger a scrape manually with `POST /api/admin/scrape/official|private`.

## API overview

| Method | Path | Description |
|---|---|---|
| POST | `/api/auth/login` | `{username, password}` → `{token, user}` |
| POST | `/api/auth/change-password` | Change password (required on first login) |
| GET | `/api/me` | My info and balance |
| GET | `/api/matches?game=sdvx` | Match list |
| GET | `/api/matches/<id>` | Match detail, current odds (or final odds), my bets |
| POST / PATCH / DELETE | `/api/bets`, `/api/bets/<id>` | Place a bet / change its stake (`{stake}`, only the difference moves) / cancel, before the deadline |
| GET | `/api/bets/me` | My bets |
| GET | `/api/schedule`, `/api/standings?game=` | Schedule, official standings |
| GET | `/api/ranking`, `/api/ranking/snapshots[/<id>]` | Group ranking, saved ranking announcements |
| POST | `/api/admin/users/<id>/points` | `{amount, memo?}`: grant (positive) or revoke (negative) points; counts toward the ranking; cannot push a balance below 0 |
| * | `/api/admin/...` | Users, settings, scrape status/manual run, match edits, settle/resettle/void, ranking announcements |

Markets: `team`, `battle:<order>`, `exacta` (selection like `"b/draw/a"`). Outcomes: `a` / `draw` / `b`.
