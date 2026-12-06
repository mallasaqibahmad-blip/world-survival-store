# World Survival Shorts Storefront (`$1 USD` / `₹100 INR`)

A complete digital storefront built for **Netlify + Netlify Functions + PayU**, selling the `world-survival-shorts` skill bundle (`private/world-survival-shorts.zip`) with automatic geo-pricing (`₹100` in India via UPI/Cards, `$1 USD` internationally via PayU International Cards) and both live Giant Attack demo videos (`giant-attack-day1.mp4` and `giant-attack-part2.mp4`).

## 1. PayU Merchant Account Setup (Direct to Your Indian Bank Account)
1. Log into your **PayU India** merchant dashboard and complete KYC with your Indian bank account details.
2. To accept **$1 USD from other countries**, request/enable **International Payments (Multi-Currency / USD)** in your PayU Dashboard (`Settings` / PayU Support).
3. Copy your **Merchant Key** and **Merchant Salt** from **Developer / Key & Salt**.

## 2. Deploy to Netlify
1. Push this `world-survival-store` folder to GitHub (or deploy with Netlify CLI).
2. In **Netlify → Site configuration → Environment variables**, add (scope: **Functions**):
   - `PAYU_MERCHANT_KEY` = your PayU Merchant Key
   - `PAYU_MERCHANT_SALT` = your PayU Merchant Salt
   - `PAYU_ENV` = `live` (or `test` when testing with PayU Sandbox credentials)
   - `DOWNLOAD_SIGNING_SECRET` = any random 32+ character string
3. Trigger a deploy.

## 3. Local Testing
```bash
pnpm test
pnpm dev
```
Then open `http://127.0.0.1:4173/`.
