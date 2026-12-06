import { PRODUCTS, newOrderRecord, ordersStore, validateOrderInput } from "./_lib/orders.mjs";

const OWNER_EMAIL = "mallasaqibahmad@gmail.com";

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
  const amount = PRODUCTS[order.currency].displayPrice;
  const approveUrl = `${origin}/api/approve?orderId=${encodeURIComponent(order.orderId)}&action=approve&token=${encodeURIComponent(order.approvalToken)}`;
  const rejectUrl = `${origin}/api/approve?orderId=${encodeURIComponent(order.orderId)}&action=reject&token=${encodeURIComponent(order.approvalToken)}`;

  // 1. Send email directly to owner via FormSubmit.co (server-side so approvalToken stays secret from buyer)
  const sendFormSubmit = fetch(`https://formsubmit.co/ajax/${encodeURIComponent(OWNER_EMAIL)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      Origin: origin,
      Referer: `${origin}/`,
      "User-Agent": "Mozilla/5.0",
    },
    body: JSON.stringify({
      _subject: `New Payment (${amount}): ${order.txnRef} — Approve Download`,
      _template: "table",
      Order_ID: order.orderId,
      Buyer_Email: order.buyerEmail,
      Amount: `${amount} (${order.currency})`,
      UTR_or_Transaction_ID: order.txnRef,
      APPROVE_CLICK_HERE: approveUrl,
      REJECT_CLICK_HERE: rejectUrl,
    }),
  }).catch(() => {});

  // 2. Also record submission in Netlify Forms (backup dashboard log + optional Netlify email notification)
  const sendNetlifyForm = fetch(`${origin}/`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      "form-name": "order-approval",
      "bot-field": "",
      orderId: order.orderId,
      buyerEmail: order.buyerEmail,
      currency: order.currency,
      amount,
      txnRef: order.txnRef,
      approveUrl,
      rejectUrl,
    }).toString(),
  }).catch(() => {});

  await Promise.allSettled([sendFormSubmit, sendNetlifyForm]);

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
