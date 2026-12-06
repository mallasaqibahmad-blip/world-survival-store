import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const PRODUCTS = {
  INR: { currency: "INR", amount: "100.00", displayPrice: "₹100", label: "India (UPI / Cards / NetBanking)" },
  USD: { currency: "USD", amount: "1.00", displayPrice: "$1", label: "International (Cards via PayU Global)" },
};

export function getEnv(name) {
  return globalThis.Netlify?.env?.get?.(name) || process.env[name] || "";
}

export function sha512Hex(payload) {
  return createHash("sha512").update(payload).digest("hex");
}

export function hmacHex(secret, payload) {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function safeEqualHex(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a.toLowerCase(), "hex"), Buffer.from(b.toLowerCase(), "hex"));
}

// Official PayU Hosted Checkout SHA-512 forward hash:
// sha512(key|txnid|amount|productinfo|firstname|email|udf1|udf2|udf3|udf4|udf5||||||SALT)
export function buildPayuRequestHash({ key, txnid, amount, productinfo, firstname, email, udf1 = "", udf2 = "", udf3 = "", udf4 = "", udf5 = "", salt }) {
  const str = `${key}|${txnid}|${amount}|${productinfo}|${firstname}|${email}|${udf1}|${udf2}|${udf3}|${udf4}|${udf5}||||||${salt}`;
  return sha512Hex(str);
}

// Official PayU Hosted Checkout SHA-512 reverse response hash:
// sha512([additionalCharges|]SALT|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key)
export function buildPayuResponseHash({ additionalCharges = "", salt, status, udf5 = "", udf4 = "", udf3 = "", udf2 = "", udf1 = "", email, firstname, productinfo, amount, txnid, key }) {
  const core = `${salt}|${status}||||||${udf5}|${udf4}|${udf3}|${udf2}|${udf1}|${email}|${firstname}|${productinfo}|${amount}|${txnid}|${key}`;
  const str = additionalCharges ? `${additionalCharges}|${core}` : core;
  return sha512Hex(str);
}

export function signDownloadToken(txnid, mihpayid, secret, ttlSeconds = 1800) {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const body = `${txnid}.${mihpayid}.${exp}`;
  const sig = hmacHex(secret, body);
  return Buffer.from(`${body}.${sig}`).toString("base64url");
}

export function verifyDownloadToken(token, secret) {
  try {
    const decoded = Buffer.from(token, "base64url").toString("utf8");
    const parts = decoded.split(".");
    if (parts.length !== 4) return { valid: false, reason: "Malformed token" };
    const [txnid, mihpayid, expStr, sig] = parts;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || Math.floor(Date.now() / 1000) > exp) {
      return { valid: false, reason: "Download link expired" };
    }
    const expected = hmacHex(secret, `${txnid}.${mihpayid}.${expStr}`);
    if (!safeEqualHex(sig, expected)) {
      return { valid: false, reason: "Invalid token signature" };
    }
    return { valid: true, txnid, mihpayid };
  } catch {
    return { valid: false, reason: "Invalid token encoding" };
  }
}
