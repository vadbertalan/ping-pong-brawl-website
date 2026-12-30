# Ping Pong Brawl website

The promo page (`/`), privacy policy (`/privacy/`) and game terms (`/terms/`) of the mobile game Ping Pong Brawl.

    npm install
    npm run build                              # writes dist/
    python3 -m http.server -d dist 8000        # then open http://localhost:8000

- **Legal texts:** `content/privacy-policy.md` and `content/terms.md`, copies of the texts in the game's repository (`docs/store/`). Change both together. A preview build highlights `[BLANKS]`; the build that publishes (`npm run check`) fails until they are filled in.
- **Store links and contact:** set them in `site.json`. A store without a link shows as coming soon. Leave the country out of the App Store link (`https://apps.apple.com/app/id…`), so everyone lands in their own store. `url` is the public address, used for link previews.
- **Playable table:** `src/game.js`, a small canvas demo. It isn't the real game.
- **No trackers:** no cookies, analytics or files from other sites.
- **`src/app-ads.txt`:** tells ad buyers that AdMob may sell the game's ads. It has to stay at the root of the address, and must match the line shown in AdMob.

## Publishing

The address is `https://pingpongbrawl.bwild.dev/`: set as the custom domain in Settings > Pages, with a DNS `CNAME` record from `pingpongbrawl` to `vadbertalan.github.io`.

Every push to `main` builds the site, and publishes it once GitHub Pages is on (Settings > Pages > Source: **GitHub Actions**). After switching it on, run the Website workflow once by hand.

The game's name, logo, characters and other art are not licensed for reuse. The fonts (Fredoka and Nunito) are under the SIL Open Font License, included in `src/fonts`.
