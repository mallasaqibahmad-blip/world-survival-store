import { randomBytes, timingSafeEqual } from "node:crypto";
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
