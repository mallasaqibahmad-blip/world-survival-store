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

for (const asset of ["public/assets/upi-qr.png", "public/assets/paypal-qr.jpg", "public/videos/giant-attack-day1.mp4", "public/videos/giant-attack-part2.mp4"]) {
  assert.ok(fs.existsSync(path.join(ROOT, asset)), `${asset} must exist`);
}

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

  // 1. Submit invalid UTR / missing email -> rejected 400
  const bad = await fetch("http://127.0.0.1:4189/api/submit-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currency: "INR", buyerEmail: "bad", txnRef: "412345678901" }),
  });
  assert.equal(bad.status, 400);

  // 2. Submit valid UTR -> must stay PENDING and NOT leak downloadUrl or approvalToken!
  const sub = await fetch("http://127.0.0.1:4189/api/submit-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currency: "INR", buyerEmail: "buyer@example.com", txnRef: "412345678901" }),
  }).then((r) => r.json());
  assert.equal(sub.status, "pending");
  assert.equal(sub.downloadUrl, undefined);

  const st1 = await fetch(`http://127.0.0.1:4189/api/order-status?orderId=${encodeURIComponent(sub.orderId)}`).then((r) => r.json());
  assert.equal(st1.status, "pending");
  assert.equal(st1.downloadUrl, undefined);

  // 3. Attempting download BEFORE owner approval MUST return 403!
  const preDl = await fetch(`http://127.0.0.1:4189/api/download?orderId=${encodeURIComponent(sub.orderId)}&token=anything`);
  assert.equal(preDl.status, 403);

  // 4. Attempting approve with forged token MUST fail!
  const badApprove = await fetch(`http://127.0.0.1:4189/api/approve?orderId=${encodeURIComponent(sub.orderId)}&action=approve&token=forged`);
  assert.equal(badApprove.status, 403);

  // 5. Owner clicks Approve link from email notification -> status becomes approved -> download unlocks!
  const ownerEmailPayload = await fetch("http://127.0.0.1:4189/_test_last_form").then((r) => r.json());
  assert.ok(ownerEmailPayload.approveUrl.includes("/api/approve?"));
  const approveRes = await fetch(ownerEmailPayload.approveUrl);
  assert.equal(approveRes.status, 200);
  assert.match(await approveRes.text(), /Order Approved!/);

  const st2 = await fetch(`http://127.0.0.1:4189/api/order-status?orderId=${encodeURIComponent(sub.orderId)}`).then((r) => r.json());
  assert.equal(st2.status, "approved");
  assert.ok(st2.downloadUrl.startsWith("/api/download?orderId="));

  const dlOk = await fetch(`http://127.0.0.1:4189${st2.downloadUrl}`);
  assert.equal(dlOk.status, 200);
  assert.equal(dlOk.headers.get("content-type"), "application/zip");
  const zipBytes = await dlOk.arrayBuffer();
  assert.equal(zipBytes.byteLength, fs.statSync(zipPath).size);

  // 6. Test rejection flow locks download permanently
  const sub2 = await fetch("http://127.0.0.1:4189/api/submit-order", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currency: "USD", buyerEmail: "fake@example.com", txnRef: "FAKEPAYPAL123" }),
  }).then((r) => r.json());
  const ownerEmail2 = await fetch("http://127.0.0.1:4189/_test_last_form").then((r) => r.json());
  await fetch(ownerEmail2.rejectUrl);
  const st3 = await fetch(`http://127.0.0.1:4189/api/order-status?orderId=${encodeURIComponent(sub2.orderId)}`).then((r) => r.json());
  assert.equal(st3.status, "rejected");
  assert.equal(st3.downloadUrl, undefined);

  const html = await fetch("http://127.0.0.1:4189/").then((r) => r.text());
  assert.match(html, /name="order-approval"/);
  assert.match(html, /Submit Payment for Approval/);
} finally {
  srv.kill("SIGKILL");
}

console.log("ALL OWNER-APPROVAL STORE TESTS PASSED");
