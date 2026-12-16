# mm-loyalty
Loyalty Program for Mundo Mascotix
Members, a points ledger, Google Wallet cards and point sync from the SIWEB360 POS.

## How it works
- **Sign-up**: customers sign up at `/join`. They get a card number (`MM000001`) and an **Add to Google Wallet** button. The pass shows a QR code with that number and the current points.
- **At the till (SIWEB360)**: the cashier scans the customer's QR, or types the card number, into the ticket's **Observaciones** field.
  SIWEB360 tickets have no customer field in the public API, so the note is how a sale is linked to a member.
- **Points**: 1 point per **20 € spent** (ticket total incl. VAT; leftover euros carry over to the next purchase) and 1 point per **grooming service**.
  Grooming lines are detected by name (`GROOMING_KEYWORDS`, accents/case ignored), and their price doesn't also count toward the 20 €. A free (0 €) grooming earns nothing.
- **Rewards** (one-time each, per cycle): **3 pts → 5%**, **5 → 10%**, **8 → 15%**, **10 → free grooming**.
  Staff mark a reward "Canjear" on the member page and apply the discount in SIWEB360. Redeeming the free grooming spends 10 points and starts a new cycle.
  Points above 10 and leftover euros carry over. Unused 5/10/15% rewards from the old cycle lapse.
- **Sync**: `POST /api/sync` reads tickets from SIWEB360. For each new paid ticket with a card number, it fetches the ticket's lines to detect grooming.
  Running it twice never awards the same ticket twice. A cancelled ticket takes back exactly what it earned, along with any unused rewards that unlocked.
  Tickets whose card number doesn't exist are listed in the sync result as `unmatched`.
- **Admin** (`/`, HTTP Basic auth, user `admin`): shows members, KPIs, each member's ladder progress and their open rewards, with a search box and a "Sincronizar TPV" button.
  The member page shows the card, the reward ladder, the rewards (with a "Canjear" button), manual ± point adjustments, the movement history and the Wallet link.
- **Sign-up** is protected by **reCAPTCHA v3**, reusing the website's key. Add this site's domain to that key in the reCAPTCHA admin console.
- **Design** follows the Mundo Mascotix Stitch design system (project `8484333022148978254`): Bricolage Grotesque and Inter fonts, the teal palette, and the gold accent for rewards.
- **Points on saved cards**: each balance change is sent to the member's saved Google Wallet card.

## Setup
```bash
cp .env.example .env.local   # fill in values
npm install
npm run db:init              # creates tables (idempotent)
npm run dev
npm test                     # unit tests for points/card-matching rules
DATABASE_URL_TEST=postgres://localhost/mm_loyalty_test npm test   # + ledger/sync tests (wipes that database's tables)
```

### Google Wallet
1. In the [Google Pay & Wallet Console](https://pay.google.com/business/console), get your **Issuer ID** and request publishing access.
2. In Google Cloud, enable the **Google Wallet API**. Create a service account with a JSON key, and add its email as a user in the Wallet console.
3. Put the Issuer ID in `GOOGLE_WALLET_ISSUER_ID` and the whole JSON key, on one line, in `GOOGLE_WALLET_SA_KEY`. Set `PUBLIC_ORIGIN` to the site's public https URL.
   The loyalty class (`<issuer>.mm_loyalty`) is created the first time someone saves a card. Its logo is `public/wallet-logo.png`, which Google must be able to fetch over https.
   The card shows the points and the next reward, and both update on every change.

### Azure
- **App**: `next build` produces `.next/standalone`. Deploy it to App Service (Node 22) or Container Apps with the start command `node server.js`.
  Before deploying, copy the static files in (the standalone server doesn't serve them otherwise):
  `cp -r .next/static .next/standalone/.next/static && cp -r public .next/standalone/public`
- **DB**: use your Azure Database for PostgreSQL. Point `DATABASE_URL` at it with `?sslmode=require` and run `db/schema.sql` once.
- **Scheduled sync**: run a timer (Logic App, Azure Function timer, or a GitHub Actions cron) every 15 minutes:
  `curl -X POST -H "Authorization: Bearer $SYNC_SECRET" https://<site>/api/sync`

## Known limits
- If `SIWEB360_API_TOKEN` is set in the shell environment, it overrides `.env.local`.
- Each sync re-reads tickets from yesterday onward. A ticket cancelled more than a day after the sale is not reversed automatically; use a manual adjustment.
- The sync reads one day at a time, and stops with an error if SIWEB360 returns 1,000 tickets for a single day (its page limit).
  The start date only moves forward after a successful run, so an outage just means the next run catches up.
- Apple Wallet is not built yet. It needs an Apple Developer Pass Type ID certificate and `.pkpass` signing. The card number and barcode are already compatible.
- `/join` has no rate limiting or CAPTCHA. Put it behind Azure Front Door/WAF rules if bots become a problem.
