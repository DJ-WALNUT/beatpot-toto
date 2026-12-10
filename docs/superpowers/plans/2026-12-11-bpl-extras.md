# BPL Predict extras Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Show bpl-predict's exacta and top-4 popularity, standings predictions, per-match crowd stats, plus recent results and a rules guide.

**Architecture:** Extend the private scraper and store the results in a `PrivateCache` table. Add `/api/predictions` and an `external` block on match detail. New home panels, match-page stats, and a `/guide` page in the established prize-counter world (DESIGN.md).

**Spec:** `docs/superpowers/specs/2026-12-11-bpl-extras-design.md`

## Global Constraints
- The backend keeps its patterns: parsers are pure and never raise; sync never wipes stored data on an empty parse; network fetches happen outside the money lock with no open write transaction.
- The frontend follows DESIGN.md: panels with the brass dot, Pretendard for names, Bebas for numerals, team colour only as data via `teamTextColor`/`teamColor`, and FlapNumber for odds that refresh.
- Everything bpl-predict-derived is labelled `BPL Predict 기준`.

## Review Focus
1. bpl-predict missing data (outright empty, history 404) → the panels hide or show an empty note, never crash. Tests live in Tasks 1, 3 and 5.
2. Top-4 keys reference team ids that are absent from the id map → show the short id, not a crash. Test lives in Task 1.

---

### Task 1: Parsers
**Files:** `backend/app/scrapers/private.py`; Test `backend/tests/test_private_parser.py`
**Interfaces:**
- `PrivateData` gains `outright: dict[game, {"first": Market|None, "top4": Market|None}]` and `exacta_ranking: dict[game, list[{"picks": [..], "odds": float}]]`.
- `Market = {"stages": [{stage, weight, match_number, state, closes_at}], "current": {stage, weight, closes_at, max_choices, max_stake, options: [{key, teams: [{id,name,color}], odds, pool}]}}`.
- `team_directory(payload) -> dict[id, {name, color}]`.
- `parse_private_history(html) -> dict["game:phase:number", HistoryStats]`, where HistoryStats = `{team: {odds, result, total_votes, correct}, battles: [{order, result, odds, total_votes, correct}], exacta: {winning_odds, total_votes, correct, combos: [{picks, odds, votes, is_winner}] (top 5)}}`.
- [ ] Tests (fixtures):
  - sdvx first current stage == 2 with weight 1.3, and options include TAITO STATION Tradz at 2.85 (name resolved)
  - ddr top4 current max_choices == 3, and an option has 4 resolved teams
  - ddr exacta_ranking[0] == {"picks": ["b","b","a"], "odds": 3.1}
  - history has key "ddr:regular:3" with battles[0].total_votes 22, correct 4, and exacta winning_odds 13.43
  - garbage html → empty outright / {} history
  - an unknown team id resolves to a short id
- [ ] RED → implement → GREEN → commit `feat(backend): parse bpl-predict standings predictions, exacta ranking, history stats`

### Task 2: Storage and sync
**Files:** `backend/app/models.py` (`PrivateCache`: key pk, data JSON, fetched_at), `backend/app/services/sync.py`; Test `backend/tests/test_sync.py`
- `sync_private` stores cache keys `outright`, `exacta_ranking` (only when non-empty), and `history` (from `<private_base_url>history`, fetched via `_fetch`). A history fetch failure is logged and keeps the old entry.
- [ ] Tests:
  - after sync, `PrivateCache('outright').data['sdvx']['first']['current']['stage'] == 2`
  - history stored with key `ddr:regular:3`
  - an empty index parse keeps the stored outright
  - a history fetch error keeps the old history and does not fail the sync
- [ ] RED → implement → GREEN → commit

### Task 3: API
**Files:** `backend/app/api/matches_api.py`; Test `backend/tests/test_matches_api.py`
- `GET /api/predictions?game=` → `{first, top4, fetched_at}`. Options are sorted by odds ascending, each with `share = pool / sum(pool)`. Top4 is truncated to the top 10 options. No cache → `{first: null, top4: null, fetched_at: null}`.
- Match detail gains `external`: `{exacta_ranking: [...]|null, stats: HistoryStats|null}`. `exacta_ranking` applies when the match is open and is the game's current private match (same phase/number as stored). `stats` is the history entry for `game:phase:number`.
- [ ] Tests:
  - predictions shape and sorting
  - empty cache → nulls
  - detail external for an open match with a stored ranking
  - detail stats for a finished match
- [ ] RED → implement → GREEN → commit

### Task 4: Home panels
**Files:** `frontend/src/lib/types.ts`, `lib/api.ts` (`predictions(game)`), `components/ExactaRanking.tsx`, `components/PredictionsPanel.tsx`, `components/RecentResults.tsx`, `pages/HomePage.tsx`; Test `src/pages/extras.test.tsx`
- ExactaRanking: top 5 rows, each with rank, three pick chips (team short code coloured, or 무), and the odds. It reads `external.exacta_ranking` of the featured match.
- PredictionsPanel: tabs 정규 1위 / 통과 4팀. The header shows `Phase {stage} · 배율 ×{weight} · 마감 {kst}`. 정규 1위 rows show the team name (team text colour), a share bar (team colour) and the odds. 통과 4팀 shows the top 5 combos as name chips and odds.
- RecentResults: the last 2 matches of the game with a result, from the matches list; a link to the match.
- [ ] Tests:
  - exacta panel lists ranking rows with 'BPL Predict 기준'
  - predictions panel shows 'TAITO STATION Tradz' ×2.85 and switches to the 통과 4팀 tab
  - predictions null → panel hidden
  - recent results show the last 2 finished matches newest first
- [ ] RED → implement → GREEN → commit

### Task 5: Match page crowd stats
**Files:** `components/CrowdStats.tsx`, `pages/MatchPage.tsx` (and BattleRow note); Test `src/pages/extras.test.tsx`
- When `external.stats` exists: a panel "BPL Predict 결과" with the team-win line (`N명 중 M명 적중 · 결과 배당 ×odds`), per-battle lines, and exacta (`적중 배당 ×13.43 · 46명 중 2명`) with the top combos (the winner marked).
- [ ] Tests:
  - finished match shows '22명 중 4명 적중'
  - no stats → panel absent
- [ ] RED → implement → GREEN → commit

### Task 6: Guide page
**Files:** `pages/GuidePage.tsx` (+css), the route `/guide`, a TopBar menu link, a home footer link; Test `src/pages/extras.test.tsx`
- Sections: 베팅 종류, 승패 판정, 배당 (blending, 예상 vs 확정), 지급 (floor), 베팅 금액 (min/max/step from `/api/config`), 포인트 보충, 랭킹, 순위 예상은 참고용.
- [ ] Tests:
  - /guide renders the headings
  - the stake section shows live config values
- [ ] RED → implement → GREEN → commit

### Task 7: Verify
- [ ] Live backend + dev server; capture home/match/guide at 390 and 1440; detect; full suites; fresh code review; fix pass.
