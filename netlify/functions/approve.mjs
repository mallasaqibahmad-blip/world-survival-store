import { ordersStore, safeEqualStr } from "./_lib/orders.mjs";

function htmlPage(title, message, color = "#22c55e") {
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
    <style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#080a10;color:#f3f5f9;font-family:system-ui,sans-serif;padding:24px;}
    .card{max-width:480px;background:#121622;border:1px solid rgba(255,255,255,0.14);border-top:4px solid ${color};border-radius:18px;padding:28px;text-align:center;}
    h1{margin:0 0 12px;font-size:1.5rem;color:${color};}p{color:#b6c0d4;line-height:1.55;margin:0;}</style></head>
    <body><div class="card"><h1>${title}</h1><p>${message}</p></div></body></html>`,
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } }
  );
}

export default async (req) => {
  const url = new URL(req.url);
  const orderId = url.searchParams.get("orderId") || "";
  const action = url.searchParams.get("action") || "";
  const token = url.searchParams.get("token") || "";

  if (!orderId || !token || (action !== "approve" && action !== "reject")) {
    return htmlPage("Invalid Request", "Missing or invalid approval parameters.", "#e63946");
  }

  const store = ordersStore();
  const order = await store.get(orderId, { type: "json" });
  if (!order) {
    return htmlPage("Order Not Found", "This order ID could not be found.", "#e63946");
  }
  if (!safeEqualStr(token, order.approvalToken)) {
    return htmlPage("Unauthorized", "Invalid approval token.", "#e63946");
  }

  order.status = action === "approve" ? "approved" : "rejected";
  order.reviewedAt = new Date().toISOString();
  await store.setJSON(orderId, order);

  if (order.status === "approved") {
    return htmlPage(
      "Order Approved!",
      `Payment <strong>${order.txnRef}</strong> (${order.amount}) for <strong>${order.buyerEmail}</strong> is now approved. Their download button unlocks automatically.`
    );
  }
  return htmlPage(
    "Order Rejected",
    `Payment reference <strong>${order.txnRef}</strong> for <strong>${order.buyerEmail}</strong> has been rejected. Download remains locked.`,
    "#e63946"
  );
};

export const config = {
  path: "/api/approve",
  method: ["GET"],
};
