# World Survival Shorts Storefront (`$1 USD` / `₹100 INR`)

Zero-API-key digital storefront built for **Netlify + Netlify Functions**, accepting **₹100 INR via UPI QR (`saqibahmadmalla@nyes`)** in India and **$1 USD via PayPal QR** internationally, with instant Option A UTR/Transaction ID unlock and protected `.ZIP` download.

## Zero-Config Netlify Deploy
1. Import `mallasaqibahmad-blip/world-survival-store` into **Netlify** (`Add new site → Import an existing project → GitHub`).
2. **No API keys or environment variables are required!** Everything works immediately upon deploy:
   - India visitors automatically see the `₹100` UPI QR (`saqibahmadmalla@nyes`) + `Open UPI App` deep link.
   - International visitors automatically see your `$1 USD` PayPal QR (`Saqib Jan`).
   - Buyers enter their 12-digit UPI UTR or PayPal Transaction ID to unlock `world-survival-shorts-skill.zip`.
*(Optional: set `DOWNLOAD_SIGNING_SECRET` in Netlify Environment Variables if you want to customize the download token HMAC secret.)*

## Local Testing
```bash
pnpm test
pnpm dev
```
Then open `http://127.0.0.1:4173/`.
