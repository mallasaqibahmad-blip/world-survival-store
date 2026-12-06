// Local preview & test server (mirrors Netlify Functions /api/* PayU routes locally)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const ROOT = process.cwd();
const PUB = path.join(ROOT, "public");
const ZIP_PATH = path.join(ROOT, "private/world-survival-shorts.zip");
const PORT = +(process.env.PORT || 4173);

const PRODUCTS = {
  INR: { currency: "INR", amount: "100.00", displayPrice: "₹100", label: "India (UPI / GPay / PhonePe / Cards)" },
  USD: { currency: "USD", amount: "1.00", displayPrice: "$1", label: "International Cards (via PayU Global)" },
};

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".mp4": "video/mp4",
  ".jpg": "image/jpeg",
  ".zip": "application/zip",
};

const sha512Hex = (s) => createHash("sha512").update(s).digest("hex");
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
    return json(res, 200, {
      countryCode,
      ...active,
      payuReady: Boolean(process.env.PAYU_MERCHANT_KEY && process.env.PAYU_MERCHANT_SALT),
      options: PRODUCTS,
    });
  }

  if (url.pathname === "/api/create-order" && req.method === "POST") {
    let body = {};
    try { body = JSON.parse((await readRaw(req)) || "{}"); } catch { return json(res, 400, { error: "Invalid JSON" }); }
    const currency = (body.currency || "USD").toUpperCase();
    const product = PRODUCTS[currency];
    if (!product) return json(res, 400, { error: "Unsupported currency" });
    const key = process.env.PAYU_MERCHANT_KEY || "";
    const salt = process.env.PAYU_MERCHANT_SALT || "";
    if (!key || !salt) {
      return json(res, 503, { error: "Set PAYU_MERCHANT_KEY and PAYU_MERCHANT_SALT to accept live PayU payments." });
    }
    const txnid = `wss_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const productinfo = "World Survival Shorts Skill";
    const firstname = (body.firstname || "Creator").replace(/[|<>\r\n]/g, "").slice(0, 40) || "Creator";
    const email = (body.email || "buyer@worldsurvivalshorts.com").replace(/[|<>\r\n]/g, "").slice(0, 80);
    const phone = (body.phone || "9999999999").replace(/[^0-9+]/g, "").slice(0, 15) || "9999999999";
    const udf1 = product.currency;
    const hash = sha512Hex(`${key}|${txnid}|${product.amount}|${productinfo}|${firstname}|${email}|${udf1}||||||||||${salt}`);
    const actionUrl = (process.env.PAYU_ENV || "").toLowerCase() === "test" ? "https://test.payu.in/_payment" : "https://secure.payu.in/_payment";
    const cb = `http://${req.headers.host}/api/payu-callback`;
    return json(res, 200, {
      actionUrl,
      displayPrice: product.displayPrice,
      params: { key, txnid, amount: product.amount, currency: product.currency, productinfo, firstname, email, phone, surl: cb, furl: cb, udf1, hash },
    });
  }

  if (url.pathname === "/api/payu-callback" && req.method === "POST") {
    const salt = process.env.PAYU_MERCHANT_SALT || "";
    const origin = `http://${req.headers.host}`;
    if (!salt) { res.writeHead(302, { Location: `${origin}/?payment=failed` }); res.end(); return; }
    const form = new URLSearchParams(await readRaw(req));
    const status = form.get("status") || "";
    const txnid = form.get("txnid") || "";
    const mihpayid = form.get("mihpayid") || txnid;
    const addChg = form.get("additionalCharges") || "";
    const core = `${salt}|${status}||||||${form.get("udf5") || ""}|${form.get("udf4") || ""}|${form.get("udf3") || ""}|${form.get("udf2") || ""}|${form.get("udf1") || ""}|${form.get("email") || ""}|${form.get("firstname") || ""}|${form.get("productinfo") || ""}|${form.get("amount") || ""}|${txnid}|${form.get("key") || ""}`;
    const expected = sha512Hex(addChg ? `${addChg}|${core}` : core);
    if (status.toLowerCase() !== "success" || !safeEq(form.get("hash") || "", expected)) {
      res.writeHead(302, { Location: `${origin}/?payment=failed&reason=${encodeURIComponent(form.get("error_Message") || "Verification failed")}` });
      res.end();
      return;
    }
    const sec = process.env.DOWNLOAD_SIGNING_SECRET || salt;
    const exp = Math.floor(Date.now() / 1000) + 1800;
    const payload = `${txnid}.${mihpayid}.${exp}`;
    const token = Buffer.from(`${payload}.${hmacHex(sec, payload)}`).toString("base64url");
    res.writeHead(302, { Location: `${origin}/?payment=success&token=${encodeURIComponent(token)}#checkout-card` });
    res.end();
    return;
  }

  if (url.pathname === "/api/download" && req.method === "GET") {
    const token = url.searchParams.get("token") || "";
    const sec = process.env.DOWNLOAD_SIGNING_SECRET || process.env.PAYU_MERCHANT_SALT || "";
    if (!sec) { res.writeHead(503); res.end("Not configured"); return; }
    try {
      const [o, p, expStr, sig] = Buffer.from(token, "base64url").toString("utf8").split(".");
      if (Math.floor(Date.now() / 1000) > Number(expStr) || !safeEq(sig, hmacHex(sec, `${o}.${p}.${expStr}`))) {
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
