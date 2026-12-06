// Local preview & test server (mirrors Netlify Blobs + Admin Login + Owner Approval)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const ROOT = process.cwd();
const PUB = path.join(ROOT, "public");
const ZIP_PATH = path.join(ROOT, "private/world-survival-shorts.zip");
const PORT = +(process.env.PORT || 4173);

const PRODUCTS = {
  INR: {
    currency: "INR", amount: "100.00", displayPrice: "₹100",
    label: "Scan with GPay / PhonePe / Paytm / BHIM",
    upiId: "saqibahmadmalla@nyes", qrImage: "/assets/upi-qr.png",
  },
  USD: {
    currency: "USD", amount: "1.00", displayPrice: "$1",
    label: "Scan with PayPal app to send $1 USD",
    qrImage: "/assets/paypal-qr.jpg",
  },
};

const ADMIN_EMAIL = "mallasaqibahmad@gmail.com";
const ADMIN_SALT = "409aa4cca237391687aaf6c9eb3b92d2";
const ADMIN_PW_HASH = "c501cb9e4ede2c96408d46ea7324ca7ed29cb05af3b5c08c30c0df2748ab091a";
const SESSION_SECRET = randomBytes(32).toString("hex");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".mp4": "video/mp4",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".zip": "application/zip",
};

const orders = new Map();
let lastFormSubmission = null;

const safeEq = (a, b) => a && b && a.length === b.length && timingSafeEqual(Buffer.from(String(a)), Buffer.from(String(b)));

function verifyAdminPw(email, pw) {
  const expectedEmail = (process.env.ADMIN_EMAIL || ADMIN_EMAIL).toLowerCase();
  if (String(email || "").trim().toLowerCase() !== expectedEmail) return false;
  if (process.env.ADMIN_PASSWORD) return safeEq(String(pw || ""), process.env.ADMIN_PASSWORD);
  const hash = createHash("sha256").update(`${ADMIN_SALT}:${String(pw || "")}`).digest("hex");
  return safeEq(hash, ADMIN_PW_HASH);
}

function getAdminSession(req) {
  const hdr = req.headers.cookie || "";
  for (const part of hdr.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0 && part.slice(0, idx).trim() === "wss_admin") {
      try {
        const [email, expStr, sig] = Buffer.from(decodeURIComponent(part.slice(idx + 1).trim()), "base64url").toString("utf8").split("|");
        if (Math.floor(Date.now() / 1000) > Number(expStr)) return null;
        const expected = createHmac("sha256", SESSION_SECRET).update(`${email}|${expStr}`).digest("hex");
        if (safeEq(sig, expected)) return { email };
      } catch {}
    }
  }
  return null;
}

function json(res, status, data, extraHeaders = {}) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store", ...extraHeaders });
  res.end(JSON.stringify(data));
}

function readRaw(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => resolve(raw));
  });
}

function htmlPage(title, message, color = "#22c55e") {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
  <style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#080a10;color:#f3f5f9;font-family:system-ui,sans-serif;padding:24px;}
  .card{max-width:480px;background:#121622;border:1px solid rgba(255,255,255,0.14);border-top:4px solid ${color};border-radius:18px;padding:28px;text-align:center;}
  h1{margin:0 0 12px;font-size:1.5rem;color:${color};}p{color:#b6c0d4;line-height:1.55;margin:0;}</style></head>
  <body><div class="card"><h1>${title}</h1><p>${message}</p></div></body></html>`;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host}`);

  if (url.pathname === "/api/pricing" && req.method === "GET") {
    const countryCode = (url.searchParams.get("country") || "IN").toUpperCase();
    const active = countryCode === "IN" ? PRODUCTS.INR : PRODUCTS.USD;
    return json(res, 200, { countryCode, ...active, ready: true, options: PRODUCTS });
  }

  if (url.pathname === "/api/admin-login") {
    if (req.method === "GET") {
      const s = getAdminSession(req);
      return s ? json(res, 200, { authenticated: true, email: s.email }) : json(res, 401, { authenticated: false });
    }
    if (req.method === "POST") {
      let body = {};
      try { body = JSON.parse((await readRaw(req)) || "{}"); } catch { return json(res, 400, { error: "Invalid JSON" }); }
      if (!verifyAdminPw(body.email, body.password)) return json(res, 401, { error: "Invalid email or password" });
      const email = String(body.email).trim().toLowerCase();
      const exp = Math.floor(Date.now() / 1000) + 7 * 86400;
      const sig = createHmac("sha256", SESSION_SECRET).update(`${email}|${exp}`).digest("hex");
      const token = Buffer.from(`${email}|${exp}|${sig}`).toString("base64url");
      return json(res, 200, { authenticated: true, email }, {
        "Set-Cookie": `wss_admin=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 86400}`,
      });
    }
  }

  if (url.pathname === "/api/admin-logout" && req.method === "POST") {
    return json(res, 200, { authenticated: false }, { "Set-Cookie": "wss_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" });
  }

  if (url.pathname === "/api/admin-orders") {
    const s = getAdminSession(req);
    if (!s) return json(res, 401, { error: "Unauthorized" });
    if (req.method === "GET") {
      const list = Array.from(orders.values())
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map(({ orderId, status, currency, amount, buyerEmail, txnRef, createdAt, reviewedAt }) => ({
          orderId, status, currency, amount, buyerEmail, txnRef, createdAt, reviewedAt,
        }));
      return json(res, 200, { orders: list });
    }
    if (req.method === "POST") {
      let body = {};
      try { body = JSON.parse((await readRaw(req)) || "{}"); } catch { return json(res, 400, { error: "Invalid JSON" }); }
      const order = orders.get(body.orderId);
      if (!order || (body.action !== "approve" && body.action !== "reject")) return json(res, 400, { error: "Invalid request" });
      order.status = body.action === "approve" ? "approved" : "rejected";
      order.reviewedAt = new Date().toISOString();
      return json(res, 200, { ok: true, orderId: order.orderId, status: order.status });
    }
  }

  if (url.pathname === "/api/submit-order" && req.method === "POST") {
    let body = {};
    try { body = JSON.parse((await readRaw(req)) || "{}"); } catch { return json(res, 400, { error: "Invalid JSON" }); }
    const currency = String(body.currency || "INR").toUpperCase();
    if (!(currency in PRODUCTS)) return json(res, 400, { error: "Unsupported currency" });
    const email = String(body.buyerEmail || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json(res, 400, { error: "Please enter your valid email address." });
    const ref = String(body.txnRef || "").trim();
    if (currency === "INR" && !/^\d{12}$/.test(ref)) return json(res, 400, { error: "Please enter a valid 12-digit UPI UTR / Reference Number." });
    if (currency === "USD" && !/^[A-Z0-9-]{10,24}$/i.test(ref)) return json(res, 400, { error: "Please enter your valid PayPal Transaction ID (10–24 characters)." });

    const order = {
      orderId: `ord_${Date.now()}_${randomBytes(3).toString("hex")}`,
      status: "pending",
      currency,
      amount: PRODUCTS[currency].displayPrice,
      buyerEmail: email,
      txnRef: ref.toUpperCase(),
      approvalToken: randomBytes(16).toString("hex"),
      downloadToken: randomBytes(16).toString("hex"),
      createdAt: new Date().toISOString(),
    };
    orders.set(order.orderId, order);

    const origin = `http://${req.headers.host}`;
    const approveUrl = `${origin}/api/approve?orderId=${encodeURIComponent(order.orderId)}&action=approve&token=${encodeURIComponent(order.approvalToken)}`;
    const rejectUrl = `${origin}/api/approve?orderId=${encodeURIComponent(order.orderId)}&action=reject&token=${encodeURIComponent(order.approvalToken)}`;
    lastFormSubmission = { orderId: order.orderId, buyerEmail: email, txnRef: order.txnRef, approveUrl, rejectUrl };
    console.log(`[NEW ORDER] ${order.orderId} | ${order.amount} | ${order.txnRef} | Approve: ${approveUrl}`);

    return json(res, 200, { orderId: order.orderId, status: "pending" });
  }

  if (url.pathname === "/api/approve" && req.method === "GET") {
    const orderId = url.searchParams.get("orderId") || "";
    const action = url.searchParams.get("action") || "";
    const token = url.searchParams.get("token") || "";
    const order = orders.get(orderId);
    if (!order || !safeEq(token, order.approvalToken) || (action !== "approve" && action !== "reject")) {
      res.writeHead(403, { "Content-Type": "text/html; charset=utf-8" });
      res.end(htmlPage("Unauthorized", "Invalid approval link.", "#e63946"));
      return;
    }
    order.status = action === "approve" ? "approved" : "rejected";
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(
      order.status === "approved"
        ? htmlPage("Order Approved!", `Payment ${order.txnRef} approved for ${order.buyerEmail}.`)
        : htmlPage("Order Rejected", `Payment ${order.txnRef} rejected.`, "#e63946")
    );
    return;
  }

  if (url.pathname === "/api/order-status" && req.method === "GET") {
    const orderId = url.searchParams.get("orderId") || "";
    const order = orders.get(orderId);
    if (!order) return json(res, 404, { error: "Order not found" });
    const out = { orderId: order.orderId, status: order.status, amount: order.amount, txnRef: order.txnRef };
    if (order.status === "approved") {
      out.downloadUrl = `/api/download?orderId=${encodeURIComponent(order.orderId)}&token=${encodeURIComponent(order.downloadToken)}`;
    }
    return json(res, 200, out);
  }

  if (url.pathname === "/api/download" && req.method === "GET") {
    const orderId = url.searchParams.get("orderId") || "";
    const token = url.searchParams.get("token") || "";
    const order = orders.get(orderId);
    if (!order || order.status !== "approved" || !safeEq(token, order.downloadToken)) {
      res.writeHead(403); res.end("Payment pending owner approval"); return;
    }
    res.writeHead(200, {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="world-survival-shorts-skill.zip"',
    });
    fs.createReadStream(ZIP_PATH).pipe(res);
    return;
  }

  if (process.env.TEST_MODE === "1" && url.pathname === "/_test_last_form") {
    return json(res, 200, lastFormSubmission || {});
  }

  const rel = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.join(PUB, rel);
  if (!filePath.startsWith(PUB) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404); res.end("Not found"); return;
  }
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath);
  const range = req.headers.range;
  if (range && ext === ".mp4") {
    const [s, e] = range.replace(/bytes=/, "").split("-");
    const start = parseInt(s, 10);
    const end = e ? parseInt(e, 10) : stat.size - 1;
    res.writeHead(206, {
      "Content-Range": `bytes ${start}-${end}/${stat.size}`,
      "Accept-Ranges": "bytes",
      "Content-Length": end - start + 1,
      "Content-Type": "video/mp4",
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }
  res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream", "Content-Length": stat.size });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Storefront running at http://127.0.0.1:${PORT}/`);
});
