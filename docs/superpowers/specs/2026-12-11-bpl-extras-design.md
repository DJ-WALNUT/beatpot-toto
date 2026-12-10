# BPL Predict extras — short design

Date: 2026-12-11 · extends `2026-12-10-beatpot-toto-design.md`

## Intent
The owner wants more from bpl-predict.vercel.app on our app: exacta popularity ranking, standings predictions (regular 1st, top-4 teams), top-4 popularity ranking, and recent results on the home; per-match detailed results on finished matches; and a guide page like bpl-predict's 投票ガイド, written for our rules.

## Decisions (owner)
- Standings prediction is **display only**: bpl-predict's odds and popularity. No betting on it in our app.

## Approach (only sensible one)
The backend scrapes and stores the extra bpl-predict data; the frontend reads it from our API. The browser can't fetch bpl-predict directly (CORS, fragility). Recorded as approach A; the alternative (fetch from the frontend) was rejected for those reasons.

## Design
- **Parsing** (`app/scrapers/private.py`):
  - From `/`: per game, `regular.games.<game>.{regular_first, regular_top4}`: the stage list (stage, weight, matchNumber, state), current stage, closes, maxChoices, maxStakePerOption, odds and pool keyed by team id (top-4 keys are 4 ids joined by `/`). Also each game's next-match `exactaRanking`.
  - Team id→name/color comes from every `{"id","name",…,"color"}` object in the payload.
  - From `/history`: `pastMatches[]` per (game, phase, number): battle result, odds, totalVotes, correctVotes; teamOdds/teamResult/totalVotes/correctPredictions; parlayStats (winningOdds, totalVotes, correctVotes, top combos).
- **Storage:** a `PrivateCache` table (key → JSON, fetched_at). `sync_private` also fetches `/history`. An empty or failed parse never overwrites a stored entry.
- **API:**
  - `GET /api/predictions?game=` → `{first, top4, fetched_at}`. `first` holds the stage list, current stage and options sorted by odds, each with a pool share. `top4` holds the same with combos resolved to team names.
  - `GET /api/matches/<id>` gains `external`: `{exacta_ranking}` for the featured open match, and bpl-predict stats for a finished match.
- **Frontend:**
  - Home, below the match panel: an exacta popularity panel (top 5) and a standings-prediction panel (regular 1st odds with share bars, top-4 popularity top 5, phase and multiplier, close). Both are labelled "BPL Predict 기준". A recent-results panel shows the last 2 finished matches from our own DB.
  - Match page (finished): per-battle "BPL Predict N명 중 M명 적중 · ×odds", team-win hit rate, exacta winning odds and popular combos, next to our final odds.
  - `/guide`: our rules in Korean: bet types, win rule, blended odds and close-time freeze, payout floor, 100pt step, refill as borrowed points, ranking formula, and that standings prediction is reference-only. Linked from the account menu and the home.
- **Non-goals:** betting on standings or champion; bpl-predict's champion/triple markets (empty this season); copying their copy verbatim.
