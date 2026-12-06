# World Survival Shorts Storefront (`$1 USD` / `₹100 INR`)

Zero-API-key digital storefront built for **Netlify + Netlify Functions + Netlify Blobs + Netlify Forms**, accepting **₹100 INR via UPI QR (`saqibahmadmalla@nyes`)** in India and **$1 USD via PayPal QR** internationally — with **Owner Email Approval** before the `.ZIP` unlocks.

## How the Approval Flow Works
1. Buyer pays via UPI (`₹100`) or PayPal (`$1`) and submits their **Email + UTR / Transaction ID**.
2. Order is saved as `pending` in **Netlify Blobs** (download returns `403` until approved!).
3. You receive an **email notification** containing the buyer's email, amount, UTR/Transaction ID, and 1-click **Approve** / **Reject** links.
4. Once you check your bank/PayPal notification and tap **Approve**, the buyer's page automatically unlocks the `.ZIP` download.

## 1-Minute Setup (Zero API Keys)
1. Deploy `mallasaqibahmad-blip/world-survival-store` on **Netlify**.
2. Once live, submit one test order on your own site with a dummy email + `123456789012`:
   - Check **`mallasaqibahmad@gmail.com`** and click **Activate Form** once in the FormSubmit confirmation email.
   - *(Optional backup)* In Netlify Dashboard → **Forms → Enable form detection** → **Form notifications → Add email notification** for `mallasaqibahmad@gmail.com`.
3. From then on, every payment sends an email to `mallasaqibahmad@gmail.com` with 1-click **Approve** / **Reject** links.

## Local Testing
```bash
pnpm test
pnpm dev
```
Open `http://127.0.0.1:4173/`. Local approval links also print directly to the terminal.
