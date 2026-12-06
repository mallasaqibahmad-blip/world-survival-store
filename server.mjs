// Local preview & test server (mirrors Netlify Functions /api/* Direct UPI + PayPal QR routes)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createHmac, timingSafeEqual } from "node:crypto";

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

const signingSecret = () => process.env.DOWNLOAD_SIGNING_SECRET || "wss-direct-qr-download-secret-v1";
const hmacHex = (sec, msg) => createHmac("sha256", sec).update(msg).digest("hex");
const safeEq = (a, b) => a && b && a.length === b.length && timingSafeEqual(Buffer.from(a.toLowerCase(), "hex"), Buffer.from(b.toLowerCase(), "hex"));

function json(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(data));
}

function readRaw(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => resolve(raw));
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${req.headers.host}`);

  if (url.pathname === "/api/pricing" && req.method === "GET") {
    const countryCode = (url.searchParams.get("country") || "IN").toUpperCase();
    const active = countryCode === "IN" ? PRODUCTS.INR : PRODUCTS.USD;
    return json(res, 200, { countryCode, ...active, ready: true, options: PRODUCTS });
  }

  if (url.pathname === "/api/verify-utr" && req.method === "POST") {
    let body = {};
    try { body = JSON.parse((await readRaw(req)) || "{}"); } catch { return json(res, 400, { error: "Invalid JSON" }); }
    const currency = (body.currency || "INR").toUpperCase();
    if (!(currency in PRODUCTS)) return json(res, 400, { error: "Unsupported currency" });
    const ref = String(body.txnRef || "").trim();
    if (currency === "INR" && !/^\d{12}$/.test(ref)) {
      return json(res, 400, { error: "Please enter a valid 12-digit UPI UTR / Reference Number." });
    }
    if (currency === "USD" && !/^[A-Z0-9-]{10,24}$/i.test(ref)) {
      return json(res, 400, { error: "Please enter your valid PayPal Transaction ID (10–24 characters)." });
    }
    const exp = Math.floor(Date.now() / 1000) + 1800;
    const payload = `${currency}.${ref.toUpperCase()}.${exp}`;
    const token = Buffer.from(`${payload}.${hmacHex(signingSecret(), payload)}`).toString("base64url");
    return json(res, 200, { verified: true, txnRef: ref.toUpperCase(), downloadUrl: `/api/download?token=${encodeURIComponent(token)}` });
  }

  if (url.pathname === "/api/download" && req.method === "GET") {
    const token = url.searchParams.get("token") || "";
    try {
      const [c, r, expStr, sig] = Buffer.from(token, "base64url").toString("utf8").split(".");
      if (Math.floor(Date.now() / 1000) > Number(expStr) || !safeEq(sig, hmacHex(signingSecret(), `${c}.${r}.${expStr}`))) {
        res.writeHead(403); res.end("Forbidden"); return;
      }
      res.writeHead(200, {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="world-survival-shorts-skill.zip"',
      });
      fs.createReadStream(ZIP_PATH).pipe(res);
    } catch {
      res.writeHead(403); res.end("Invalid token");
    }
    return;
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
