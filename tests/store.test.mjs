import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const ROOT = process.cwd();

// 1. Verify bundle ZIP, QR images, and showcase videos exist
const zipPath = path.join(ROOT, "private/world-survival-shorts.zip");
assert.ok(fs.existsSync(zipPath), "private/world-survival-shorts.zip must exist");
const zipList = spawnSync("unzip", ["-l", zipPath], { encoding: "utf8" });
assert.equal(zipList.status, 0, "unzip -l should succeed");
assert.match(zipList.stdout, /SKILL\.md/);

for (const asset of ["public/assets/upi-qr.png", "public/assets/paypal-qr.jpg", "public/videos/giant-attack-day1.mp4", "public/videos/giant-attack-part2.mp4"]) {
  assert.ok(fs.existsSync(path.join(ROOT, asset)), `${asset} must exist`);
}

// 2. Test local server routes end-to-end (zero API keys needed)
const srv = spawn("node", ["server.mjs"], { env: { ...process.env, PORT: "4189" }, stdio: "ignore" });

async function waitForServer(url, retries = 30) {
  for (let i = 0; i < retries; i++) {
    try { const r = await fetch(url); if (r.ok) return; } catch {}
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("Server did not start in time");
}

try {
  await waitForServer("http://127.0.0.1:4189/");

  const inRes = await fetch("http://127.0.0.1:4189/api/pricing?country=IN").then((r) => r.json());
  assert.equal(inRes.currency, "INR");
  assert.equal(inRes.displayPrice, "₹100");

  const usRes = await fetch("http://127.0.0.1:4189/api/pricing?country=US").then((r) => r.json());
  assert.equal(usRes.currency, "USD");
  assert.equal(usRes.displayPrice, "$1");

  // Reject bad UTR
  const badUtr = await fetch("http://127.0.0.1:4189/api/verify-utr", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currency: "INR", txnRef: "123" }),
  });
  assert.equal(badUtr.status, 400);

  // Accept valid 12-digit UPI UTR -> issue signed download URL -> serve exact ZIP
  const goodUtr = await fetch("http://127.0.0.1:4189/api/verify-utr", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currency: "INR", txnRef: "412345678901" }),
  }).then((r) => r.json());
  assert.equal(goodUtr.verified, true);
  assert.ok(goodUtr.downloadUrl.startsWith("/api/download?token="));

  // Accept valid PayPal Transaction ID
  const goodPp = await fetch("http://127.0.0.1:4189/api/verify-utr", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currency: "USD", txnRef: "9AB12345CD678901E" }),
  }).then((r) => r.json());
  assert.equal(goodPp.verified, true);

  // Reject tampered download token
  const dlDeny = await fetch("http://127.0.0.1:4189/api/download?token=bad");
  assert.equal(dlDeny.status, 403);

  const dlOk = await fetch(`http://127.0.0.1:4189${goodUtr.downloadUrl}`);
  assert.equal(dlOk.status, 200);
  assert.equal(dlOk.headers.get("content-type"), "application/zip");
  const zipBytes = await dlOk.arrayBuffer();
  assert.equal(zipBytes.byteLength, fs.statSync(zipPath).size);

  const html = await fetch("http://127.0.0.1:4189/").then((r) => r.text());
  assert.match(html, /saqibahmadmalla@nyes/);
  assert.match(html, /upi-qr\.png/);
  const appJs = await fetch("http://127.0.0.1:4189/app.js").then((r) => r.text());
  assert.match(appJs, /paypal-qr\.jpg/);
} finally {
  srv.kill("SIGKILL");
}

console.log("ALL DIRECT QR STORE TESTS PASSED");
