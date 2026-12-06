import { PRODUCTS, newOrderRecord, ordersStore, validateOrderInput } from "./_lib/orders.mjs";

export default async (req) => {
  let body = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const check = validateOrderInput(body);
  if (!check.ok) {
    return Response.json({ error: check.error }, { status: 400 });
  }

  const order = newOrderRecord(check);
  const store = ordersStore();
  await store.setJSON(order.orderId, order);

  const origin = new URL(req.url).origin;
  const approveUrl = `${origin}/api/approve?orderId=${encodeURIComponent(order.orderId)}&action=approve&token=${encodeURIComponent(order.approvalToken)}`;
  const rejectUrl = `${origin}/api/approve?orderId=${encodeURIComponent(order.orderId)}&action=reject&token=${encodeURIComponent(order.approvalToken)}`;

  // Trigger Netlify Forms notification server-side so approvalToken stays secret from buyer's browser
  try {
    const formPayload = new URLSearchParams({
      "form-name": "order-approval",
      "bot-field": "",
      orderId: order.orderId,
      buyerEmail: order.buyerEmail,
      currency: order.currency,
      amount: PRODUCTS[order.currency].displayPrice,
      txnRef: order.txnRef,
      approveUrl,
      rejectUrl,
    });
    await fetch(`${origin}/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: formPayload.toString(),
    });
  } catch {
    // Order remains saved in Blobs even if notification dispatch has a transient error
  }

  return Response.json({
    orderId: order.orderId,
    status: "pending",
    statusUrl: `/?order=${encodeURIComponent(order.orderId)}#checkout-card`,
  });
};

export const config = {
  path: "/api/submit-order",
  method: ["POST"],
};
