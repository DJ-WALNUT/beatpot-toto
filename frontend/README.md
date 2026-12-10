# beatpot-toto frontend

The BEATOTOPOT (비토토팟) web app (Vite + React + TypeScript). Mobile first, Korean UI.

## Local development

```bash
cd frontend
npm install
npm run dev          # http://localhost:5173
npm test             # vitest
npm run build        # tsc -b && vite build → dist/
```

Run the backend locally on port 5100 (see `backend/README.md`). The backend's `CORS_ORIGINS` must include `http://localhost:5173`.
If the API is somewhere else, create a `.env.local` file with `VITE_API_BASE_URL=https://...`.

## Deploying to Cloudflare Pages

1. Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → choose `DJ-WALNUT/beatpot-toto`
2. Build settings
   - Framework preset: `Vite` (or None)
   - Root directory: `frontend`
   - Build command: `npm run build`
   - Build output directory: `dist`
3. Environment variables (Production and Preview), no trailing slash on either. **Both are required**: a production build stops with an error if one is missing.
   - `VITE_API_BASE_URL` = the backend domain (e.g. `https://toto-api.example.com`)
   - `VITE_SITE_URL` = this site's own address (e.g. `https://beatpot-toto.pages.dev` or your custom domain). Used for the link-preview (Open Graph) image and URL.
4. After deploying, add the Pages address (e.g. `https://beatpot-toto.pages.dev`, or your custom domain) to the backend's `CORS_ORIGINS`, then restart the container.

`public/_redirects` sends every path to `index.html`, so refreshing a page or opening a link directly works.

## Structure

| Path | Role |
|---|---|
| `src/lib/api.ts` | API calls, token storage, logout on 401 |
| `src/lib/domain.ts`, `format.ts` | Payout, odds and pool-share calculations, team colors, Korean labels and dates |
| `src/lib/matches.ts` | Match queries (open matches refresh every 15s), odds-trend calculation |
| `src/components/FlapNumber.tsx` | Mechanical flap display: changed characters fold over one by one |
| `src/components/MatchPanel.tsx` | Next-match panel: pool bar, ticket stubs, per-battle singles, exacta |
| `src/components/BetSlip.tsx` | Bet slip: stake, expected payout, place bet (tear animation) |
| `src/pages/*` | Home, match detail, my bets, results, ranking, admin |
| `src/components/reactbits/CountUp.tsx` | React Bits CountUp (from the official registry) |

Fonts are self-hosted: Pretendard (npm), Bebas Neue and Alfa Slab One (`src/styles/fonts`).

## Link previews (Open Graph)

`index.html` carries Open Graph and Twitter card tags. The card image is `public/og.png` (1200×630, rendered from an HTML card in the app's own design; provenance is embedded in the file).
KakaoTalk caches previews: after changing the image, refresh it with the Kakao developers [share debugger](https://developers.kakao.com/tool/debugger/sharing).
The page also says `noindex, nofollow`, so search engines don't list this friends-only app (link previews still work).
