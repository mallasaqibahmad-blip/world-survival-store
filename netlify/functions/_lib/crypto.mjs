import { createHmac, timingSafeEqual } from "node:crypto";

export const PRODUCTS = {
  INR: {
    currency: "INR",
    amount: "100.00",
    displayPrice: "₹100",
    label: "India — Scan UPI QR or tap Pay via UPI App",
    upiId: "saqibahmadmalla@nyes",
    payeeName: "Saqib Jan",
    qrImage: "/assets/upi-qr.png",
    upiDeepLink: "upi://pay?pa=saqibahmadmalla@nyes&pn=Saqib%20Jan&am=100&cu=INR&tn=WorldSurvivalShorts",
  },
  USD: {
    currency: "USD",
    amount: "1.00",
    displayPrice: "$1",
    label: "International — Scan PayPal QR to send $1 USD",
    payeeName: "Saqib Jan",
    qrImage: "/assets/paypal-qr.jpg",
  },
};

export function getEnv(name) {
  return globalThis.Netlify?.env?.get?.(name) || process.env[name] || "";
}

export function getSigningSecret() {
  return getEnv("DOWNLOAD_SIGNING_SECRET") || "wss-direct-qr-download-secret-v1";
}

export function hmacHex(secret, payload) {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function safeEqualHex(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a.toLowerCase(), "hex"), Buffer.from(b.toLowerCase(), "hex"));
}

export function validateTxnRef(currency, rawRef) {
  const ref = String(rawRef || "").trim();
  if (currency === "INR") {
    if (!/^\d{12}$/.test(ref)) {
      return { ok: false, error: "Please enter a valid 12-digit UPI UTR / Reference Number (e.g. 412345678901)." };
    }
    return { ok: true, ref };
  }
  if (!/^[A-Z0-9-]{10,24}$/i.test(ref)) {
    return { ok: false, error: "Please enter your valid PayPal Transaction ID (10–24 letters/numbers)." };
  }
  return { ok: true, ref: ref.toUpperCase() };
}

export function signDownloadToken(currency, txnRef, secret, ttlSeconds = 1800) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = `${currency}.${txnRef}.${exp}`;
  const sig = hmacHex(secret, body);
  return Buffer.from(`${body}.${sig}`).toString("base64url");
}

export function verifyDownloadToken(token, secret) {
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const parts = decoded.split(".");
    if (parts.length !== 4) return { valid: false, reason: "Malformed token" };
    const [currency, txnRef, expStr, sig] = parts;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) {
      return { valid: false, reason: "Download link expired" };
    }
    const expected = hmacHex(secret, `${currency}.${txnRef}.${expStr}`);
    if (!safeEqualHex(sig, expected)) {
      return { valid: false, reason: "Invalid token signature" };
    }
    return { valid: true, currency, txnRef };
  } catch {
    return { valid: false, reason: "Invalid token encoding" };
  }
}
