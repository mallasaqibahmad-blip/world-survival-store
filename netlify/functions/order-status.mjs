import { ordersStore } from "./_lib/orders.mjs";

export default async (req) => {
  const url = new URL(req.url);
  const orderId = url.searchParams.get("orderId") || "";
  if (!orderId) {
    return Response.json({ error: "Missing orderId" }, { status: 400 });
  }

  const store = ordersStore();
  const order = await store.get(orderId, { type: "json" });
  if (!order) {
    return Response.json({ error: "Order not found" }, { status: 404 });
  }

  const payload = {
    orderId: order.orderId,
    status: order.status,
    amount: order.amount,
    txnRef: order.txnRef,
  };
  if (order.status === "approved") {
    payload.downloadUrl = `/api/download?orderId=${encodeURIComponent(order.orderId)}&token=${encodeURIComponent(order.downloadToken)}`;
  }

  return Response.json(payload, { headers: { "Cache-Control": "no-store" } });
};

export const config = {
  path: "/api/order-status",
  method: ["GET"],
};
