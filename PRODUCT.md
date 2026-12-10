# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Frontend: Vite + React with React Bits components, deployed to Cloudflare Pages from this GitHub repo (`frontend/`). Backend: Flask API in `backend/` (Synology Docker, own domain behind a reverse proxy). Decided by the owner.

## Users

A small private friend group ("BEATPOT", together since 2019) that follows BEMANI PRO LEAGUE SEASON 6. Mostly on **phones**: they check the next match, place bets while watching the broadcast or on the move, and check results and the group ranking afterwards. Group members mostly watch SOUND VOLTEX. One member is the admin: creates accounts and changes settings, and fixes results when scraping fails.

## Product Purpose

BEATOTOPOT (비토토팟) lets the group bet **virtual points** on BPL matches across three games (DDR, SDVX, IIDX). The aim is the fun of predicting and the season-end bragging rights. Success means everyone places bets every match week, the odds feel alive, and the group ranking at the end of the regular season (interim announcement) and after the finals (final ranking) is something people talk about.

## Positioning

Odds blend the public BPL Predict fan site's betting pools with our own group's bets. Even a handful of people move the odds noticeably, but they never collapse into nonsense. It is a private, friends-only toto. Nobody signs up; the admin creates accounts with a nickname and ID.

## Operating Context

- Matches are weekly on Wednesdays at 20:00 JST/KST. Each match day has one fixture per game (same two teams), and each game has 3–4 battles (single / tag / megamix).
- Betting opens when the official lineup is published. It closes at match start, and the odds are fixed at close. While betting is open, the odds shown are expected values.
- Bet types: team win (a / draw / b), single (per battle), and exacta (every battle in order).
- If a player's balance drops below a threshold, it is refilled before the next round. Refills count as borrowed points in the ranking.
- The group ranking combines adjusted points (balance − refills), return rate, and number of hits. The admin can freeze and name a ranking snapshot ("interim" or "final").
- Official data comes from p.eagate.573.jp, and pool data from bpl-predict.vercel.app. Both are scraped by the backend.

## Capabilities and Constraints

- UI language is Korean. Team and player names stay in their original form (e.g. "GAME PANIC", "XD*POTE.").
- Points are virtual only. Nothing may suggest real money, deposits, cash-out or prizes.
- Auth: the user logs in with an ID and password and must change the initial password on first login. The token goes in an Authorization header (cross-domain API).
- Backend API contract: `backend/README.md`.
- Out of scope for now: postseason (semi-final and final) betting, the season-standings prediction bet, and signup.

## Brand Commitments

- Display name: **BEATOTOPOT** (Korean: 비토토팟). Renamed from "BEATPOT TOTO" by the group on 2026-12-11. The repo, container and DB file keep the old `beatpot-toto` slug.
- Group logo: `asset/Beatpot_Logo_Transparent.png`. It has a red top and blue bottom diamond outline, a heavy slab-serif "BEATPOT" wordmark, a member's face in the background, "SINCE 2019" and the in-joke tagline "IT'S MAS AGAIN...".
- Parody league logo: `asset/beatpot.png` ("BEATPOT PRO LEAGUE", styled after the BPL logo; the group's own in-joke asset).
- Voice: an in-group, playful tone between friends.

## Evidence on Hand

- Real fixture data (teams, players, battle formats, pools) in `backend/tests/fixtures/`.
- No user photos or other imagery beyond the two logos. Do not invent members, testimonials or stats.

## Product Principles

1. Betting on a phone is the core path. It takes a few taps from opening the app to placing a bet, even during a live broadcast.
2. Always make clear whether the odds are live (expected) or fixed (final), and how much a bet would pay.
3. Points, deadlines and results are shown precisely; the fun lives around them, never in place of them.
4. This is an inside joke among friends, not a betting company. Be playful, and never look like a real-money gambling product.
5. SDVX comes first, but all three games are first-class.
