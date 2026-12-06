# World Survival Shorts Storefront (`$1 USD` / `₹100 INR`)

Zero-API-key digital storefront built for **Netlify + Netlify Functions + Netlify Blobs**, accepting **₹100 INR via UPI QR (`saqibahmadmalla@nyes`)** in India and **$1 USD via PayPal QR** internationally — with an **Owner Admin Portal (`/admin.html`)** so downloads stay locked (`403`) until you approve the UTR / PayPal Transaction ID.

## Owner Admin Portal (`/admin.html`)
1. Deploy `mallasaqibahmad-blip/world-survival-store` on **Netlify**.
2. Open `https://<your-site>.netlify.app/admin.html` (or tap **Owner Login** in the footer).
3. Sign in with `mallasaqibahmad@gmail.com` and your admin password (you can also override the password anytime by setting `ADMIN_PASSWORD` in Netlify Environment Variables).
4. Check your GPay/PhonePe/PayPal receipt on your phone, then click **Approve** or **Reject** on any pending order. Approved buyers automatically unlock `world-survival-shorts-skill.zip`.

## Local Testing
```bash
pnpm test
pnpm dev
```
Open `http://127.0.0.1:4173/` (store) or `http://127.0.0.1:4173/admin.html` (admin portal).
