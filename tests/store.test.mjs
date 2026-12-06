import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";

const ROOT = process.cwd();
const sha512 = (s) => createHash("sha512").update(s).digest("hex");

// 1. Verify bundle ZIP and showcase videos exist
const zipPath = path.join(ROOT, "private/world-survival-shorts.zip");
assert.ok(fs.existsSync(zipPath), "private/world-survival-shorts.zip must exist");
const zipList = spawnSync("unzip", ["-l", zipPath], { encoding: "utf8" });
assert.equal(zipList.status, 0, "unzip -l should succeed");
assert.match(zipList.stdout, /SKILL\.md/);
assert.match(zipList.stdout, /shot-by-shot-blueprint\.md/);
assert.match(zipList.stdout, /animation-and-environments\.md/);
assert.match(zipList.stdout, /script-template\.json/);

for (const vid of ["giant-attack-day1.mp4", "giant-attack-part2.mp4"]) {
  const vp = path.join(ROOT, "public/videos", vid);
  assert.ok(fs.existsSync(vp) && fs.statSync(vp).size > 1_000_000, `${vid} must exist in public/videos/`);
}

// 2. Start local server with test PayU credentials and verify complete flow
const key = "gtKFFx";
const salt = "eCwWELxi";
const srv = spawn("node", ["server.mjs"], {
  env: { ...process.env, PORT: "4189", PAYU_MERCHANT_KEY: key, PAYU_MERCHANT_SALT: salt, PAYU_ENV: "test" },
  stdio: "ignore",
});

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
  assert.equal(inRes.amount, "100.00");
  assert.equal(inRes.displayPrice, "₹100");
  assert.equal(inRes.payuReady, true);

  const usRes = await fetch("http://127.0.0.1:4189/api/pricing?country=US").then((r) => r.json());
  assert.equal(usRes.currency, "USD");
  assert.equal(usRes.amount, "1.00");
  assert.equal(usRes.displayPrice, "$1");

  // Create PayU order & verify forward SHA-512 hash
  const order = await fetch("http://127.0.0.1:4189/api/create-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currency: "INR", firstname: "Saqib", email: "saqib@example.com" }),
  }).then((r) => r.json());
  assert.equal(order.actionUrl, "https://test.payu.in/_payment");
  assert.equal(order.params.amount, "100.00");
  assert.equal(order.params.key, key);
  const expectedReqHash = sha512(`${key}|${order.params.txnid}|100.00|${order.params.productinfo}|Saqib|saqib@example.com|INR||||||||||${salt}`);
  assert.equal(order.params.hash, expectedReqHash);

  // Simulate PayU POST callback with valid reverse SHA-512 hash (5 empty reserved fields + 4 empty udfs4..2 = 10 pipes)
  const status = "success";
  const reverseHash = sha512(`${salt}|${status}||||||||||INR|saqib@example.com|Saqib|${order.params.productinfo}|100.00|${order.params.txnid}|${key}`);
  const cbRes = await fetch("http://127.0.0.1:4189/api/payu-callback", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      key, txnid: order.params.txnid, amount: "100.00", productinfo: order.params.productinfo,
      firstname: "Saqib", email: "saqib@example.com", udf1: "INR", status, mihpayid: "40399371552", hash: reverseHash,
    }),
    redirect: "manual",
  });
  assert.equal(cbRes.status, 302);
  const loc = cbRes.headers.get("location") || "";
  assert.match(loc, /payment=success&token=/);
  const token = new URL(loc).searchParams.get("token");

  // Verify bad token rejected & valid token downloads exact ZIP
  const dlDeny = await fetch("http://127.0.0.1:4189/api/download?token=bad");
  assert.equal(dlDeny.status, 403);

  const dlOk = await fetch(`http://127.0.0.1:4189/api/download?token=${encodeURIComponent(token)}`);
  assert.equal(dlOk.status, 200);
  assert.equal(dlOk.headers.get("content-type"), "application/zip");
  const zipBytes = await dlOk.arrayBuffer();
  assert.equal(zipBytes.byteLength, fs.statSync(zipPath).size);

  const html = await fetch("http://127.0.0.1:4189/").then((r) => r.text());
  assert.match(html, /giant-attack-day1\.mp4/);
  assert.match(html, /giant-attack-part2\.mp4/);
  assert.match(html, /Pay via PayU/);
} finally {
  srv.kill("SIGKILL");
}

console.log("ALL PAYU STORE TESTS PASSED");
