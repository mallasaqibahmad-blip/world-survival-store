import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";

const ROOT = process.cwd();
const zipPath = path.join(ROOT, "private/world-survival-shorts.zip");
assert.ok(fs.existsSync(zipPath), "private/world-survival-shorts.zip must exist");
const zipList = spawnSync("unzip", ["-l", zipPath], { encoding: "utf8" });
assert.equal(zipList.status, 0, "unzip -l should succeed");
assert.match(zipList.stdout, /SKILL\.md/);

for (const asset of ["public/admin.html", "public/admin.js", "public/assets/upi-qr.png", "public/assets/paypal-qr.jpg", "public/videos/giant-attack-day1.mp4", "public/videos/giant-attack-part2.mp4"]) {
  assert.ok(fs.existsSync(path.join(ROOT, asset)), `${asset} must exist`);
}

const ADMIN_PW = "WSS-915D5A4E!7";
const srv = spawn("node", ["server.mjs"], {
  env: { ...process.env, PORT: "4189", TEST_MODE: "1" },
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

  // 1. Unauthenticated admin access MUST return 401
  const unauthOrders = await fetch("http://127.0.0.1:4189/api/admin-orders");
  assert.equal(unauthOrders.status, 401);

  const badLogin = await fetch("http://127.0.0.1:4189/api/admin-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "mallasaqibahmad@gmail.com", password: "wrong" }),
  });
  assert.equal(badLogin.status, 401);

  // 2. Valid admin login sets HttpOnly cookie
  const goodLogin = await fetch("http://127.0.0.1:4189/api/admin-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "mallasaqibahmad@gmail.com", password: ADMIN_PW }),
  });
  assert.equal(goodLogin.status, 200);
  const cookie = goodLogin.headers.get("set-cookie")?.split(";")[0] || "";
  assert.match(cookie, /^wss_admin=/);

  // 3. Buyer submits UTR -> stays pending & download blocked (403)
  const sub = await fetch("http://127.0.0.1:4189/api/submit-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currency: "INR", buyerEmail: "buyer@example.com", txnRef: "412345678901" }),
  }).then((r) => r.json());
  assert.equal(sub.status, "pending");

  const preDl = await fetch(`http://127.0.0.1:4189/api/download?orderId=${encodeURIComponent(sub.orderId)}&token=anything`);
  assert.equal(preDl.status, 403);

  // 4. Admin lists pending orders & approves via /api/admin-orders
  const listRes = await fetch("http://127.0.0.1:4189/api/admin-orders", {
    headers: { Cookie: cookie },
  }).then((r) => r.json());
  assert.ok(listRes.orders.some((o) => o.orderId === sub.orderId && o.status === "pending"));

  const actRes = await fetch("http://127.0.0.1:4189/api/admin-orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ orderId: sub.orderId, action: "approve" }),
  }).then((r) => r.json());
  assert.equal(actRes.status, "approved");

  // 5. Buyer status poll now sees approved + valid downloadUrl
  const st2 = await fetch(`http://127.0.0.1:4189/api/order-status?orderId=${encodeURIComponent(sub.orderId)}`).then((r) => r.json());
  assert.equal(st2.status, "approved");
  const dlOk = await fetch(`http://127.0.0.1:4189${st2.downloadUrl}`);
  assert.equal(dlOk.status, 200);
  assert.equal((await dlOk.arrayBuffer()).byteLength, fs.statSync(zipPath).size);

  // 6. Admin rejects a fake USD order -> download stays blocked
  const sub2 = await fetch("http://127.0.0.1:4189/api/submit-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currency: "USD", buyerEmail: "fake@example.com", txnRef: "FAKEPAYPAL123" }),
  }).then((r) => r.json());
  await fetch("http://127.0.0.1:4189/api/admin-orders", {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ orderId: sub2.orderId, action: "reject" }),
  });
  const st3 = await fetch(`http://127.0.0.1:4189/api/order-status?orderId=${encodeURIComponent(sub2.orderId)}`).then((r) => r.json());
  assert.equal(st3.status, "rejected");
  assert.equal(st3.downloadUrl, undefined);
} finally {
  srv.kill("SIGKILL");
}

console.log("ALL ADMIN PORTAL & APPROVAL TESTS PASSED");
