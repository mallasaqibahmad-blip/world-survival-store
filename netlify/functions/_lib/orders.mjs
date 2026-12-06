import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";

export const PRODUCTS = {
  INR: {
    currency: "INR",
    amount: "100.00",
    displayPrice: "₹100",
    label: "Scan with GPay / PhonePe / Paytm / BHIM",
    upiId: "saqibahmadmalla@nyes",
    payeeName: "Saqib Jan",
    qrImage: "/assets/upi-qr.png",
    upiDeepLink: "upi://pay?pa=saqibahmadmalla@nyes&pn=Saqib%20Jan&am=100&cu=INR&tn=WorldSurvivalShorts",
  },
  USD: {
    currency: "USD",
    amount: "1.00",
    displayPrice: "$1",
    label: "Scan with PayPal app to send $1 USD",
    payeeName: "Saqib Jan",
    qrImage: "/assets/paypal-qr.jpg",
  },
};

export const ADMIN_EMAIL = "mallasaqibahmad@gmail.com";
// Salted SHA-256 hash of admin password (plaintext never committed to repo; overrideable via ADMIN_PASSWORD env var)
const ADMIN_SALT = "409aa4cca237391687aaf6c9eb3b92d2";
const ADMIN_PW_HASH = "c501cb9e4ede2c96408d46ea7324ca7ed29cb05af3b5c08c30c0df2748ab091a";

export function getEnv(name) {
  return globalThis.Netlify?.env?.get?.(name) || process.env[name] || "";
}

export function validateOrderInput({ currency, buyerEmail, txnRef }) {
  const curr = String(currency || "").toUpperCase();
  if (!(curr in PRODUCTS)) return { ok: false, error: "Unsupported currency." };

  const email = String(buyerEmail || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { ok: false, error: "Please enter your valid email address." };
  }

  const ref = String(txnRef || "").trim();
  if (curr === "INR" && !/^\d{12}$/.test(ref)) {
    return { ok: false, error: "Please enter a valid 12-digit UPI UTR / Reference Number." };
  }
  if (curr === "USD" && !/^[A-Z0-9-]{10,24}$/i.test(ref)) {
    return { ok: false, error: "Please enter your valid PayPal Transaction ID (10–24 characters)." };
  }

  return { ok: true, currency: curr, email, ref: ref.toUpperCase() };
}

export function safeEqualStr(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(String(a)), Buffer.from(String(b)));
}

export function newOrderRecord({ currency, email, ref }) {
  return {
    orderId: `ord_${Date.now()}_${randomBytes(3).toString("hex")}`,
    status: "pending",
    currency,
    amount: PRODUCTS[currency].displayPrice,
    buyerEmail: email,
    txnRef: ref,
    approvalToken: randomBytes(16).toString("hex"),
    downloadToken: randomBytes(16).toString("hex"),
    createdAt: new Date().toISOString(),
  };
}

export function ordersStore() {
  return getStore("orders");
}

export function verifyAdminCredentials(email, password) {
  const expectedEmail = (getEnv("ADMIN_EMAIL") || ADMIN_EMAIL).trim().toLowerCase();
  const givenEmail = String(email || "").trim().toLowerCase();
  if (givenEmail !== expectedEmail) return false;

  const envPw = getEnv("ADMIN_PASSWORD");
  if (envPw) return safeEqualStr(String(password || ""), envPw);

  const hash = createHash("sha256").update(`${ADMIN_SALT}:${String(password || "")}`).digest("hex");
  return safeEqualStr(hash, ADMIN_PW_HASH);
}

export async function getSessionSecret(store) {
  const envSec = getEnv("ADMIN_SESSION_SECRET");
  if (envSec) return envSec;
  let sec = await store.get("_config_session_secret");
  if (!sec) {
    sec = randomBytes(32).toString("hex");
    await store.set("_config_session_secret", sec);
  }
  return sec;
}

export function signAdminCookie(email, secret, ttlSeconds = 7 * 86400) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = `${email}|${exp}`;
  const sig = createHmac("sha256", secret).update(body).digest("hex");
  return Buffer.from(`${body}|${sig}`).toString("base64url");
}

export function parseCookies(cookieHeader) {
  const out = {};
  for (const part of String(cookieHeader || "").split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

export async function verifyAdminRequest(req, store) {
  const cookies = parseCookies(req.headers.get("cookie"));
  const raw = cookies.wss_admin;
  if (!raw) return null;
  try {
    const decoded = Buffer.from(raw, "base64url").toString("utf8");
    const parts = decoded.split("|");
    if (parts.length !== 3) return null;
    const [email, expStr, sig] = parts;
    if (Math.floor(Date.now() / 1000) > Number(expStr)) return null;
    const secret = await getSessionSecret(store);
    const expected = createHmac("sha256", secret).update(`${email}|${expStr}`).digest("hex");
    if (!safeEqualStr(sig, expected)) return null;
    return { email };
  } catch {
    return null;
  }
}
