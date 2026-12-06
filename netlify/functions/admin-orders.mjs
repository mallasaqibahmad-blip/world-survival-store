import { ordersStore, verifyAdminRequest } from "./_lib/orders.mjs";

export default async (req) => {
  const store = ordersStore();
  const session = await verifyAdminRequest(req, store);
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (req.method === "GET") {
    const { blobs } = await store.list({ prefix: "ord_" });
    const items = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
    const orders = items
      .filter(Boolean)
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map(({ orderId, status, currency, amount, buyerEmail, txnRef, createdAt, reviewedAt }) => ({
        orderId, status, currency, amount, buyerEmail, txnRef, createdAt, reviewedAt,
      }));
    return Response.json({ orders }, { headers: { "Cache-Control": "no-store" } });
  }

  let body = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { orderId, action } = body;
  if (!orderId || (action !== "approve" && action !== "reject")) {
    return Response.json({ error: "Invalid orderId or action" }, { status: 400 });
  }

  const order = await store.get(orderId, { type: "json" });
  if (!order) {
    return Response.json({ error: "Order not found" }, { status: 404 });
  }

  order.status = action === "approve" ? "approved" : "rejected";
  order.reviewedAt = new Date().toISOString();
  await store.setJSON(orderId, order);

  return Response.json({
    ok: true,
    orderId: order.orderId,
    status: order.status,
  });
};

export const config = {
  path: "/api/admin-orders",
  method: ["GET", "POST"],
};
