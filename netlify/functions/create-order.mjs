import { PRODUCTS, getEnv, buildPayuRequestHash } from "./_lib/crypto.mjs";

export default async (req) => {
  let body = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const currency = (body.currency || "USD").toUpperCase();
  if (!(currency in PRODUCTS)) {
    return Response.json({ error: "Unsupported currency. Choose INR or USD." }, { status: 400 });
  }
  const product = PRODUCTS[currency];

  const key = getEnv("PAYU_MERCHANT_KEY");
  const salt = getEnv("PAYU_MERCHANT_SALT");
  if (!key || !salt) {
    return Response.json(
      {
        error: "PayU Merchant Key & Salt are not configured yet. Add PAYU_MERCHANT_KEY and PAYU_MERCHANT_SALT in Netlify Environment Variables.",
        setupRequired: true,
      },
      { status: 503 }
    );
  }

  const origin = new URL(req.url).origin;
  const txnid = `wss_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const productinfo = "World Survival Shorts Skill";
  const firstname = (body.firstname || "Creator").replace(/[|<>\r\n]/g, "").slice(0, 40) || "Creator";
  const email = (body.email || "buyer@worldsurvivalshorts.com").replace(/[|<>\r\n]/g, "").slice(0, 80);
  const phone = (body.phone || "9999999999").replace(/[^0-9+]/g, "").slice(0, 15) || "9999999999";
  const udf1 = product.currency;

  const hash = buildPayuRequestHash({
    key,
    txnid,
    amount: product.amount,
    productinfo,
    firstname,
    email,
    udf1,
    salt,
  });

  const isTest = getEnv("PAYU_ENV").toLowerCase() === "test";
  const actionUrl = isTest ? "https://test.payu.in/_payment" : "https://secure.payu.in/_payment";
  const callbackUrl = `${origin}/api/payu-callback`;

  return Response.json({
    actionUrl,
    displayPrice: product.displayPrice,
    params: {
      key,
      txnid,
      amount: product.amount,
      currency: product.currency,
      productinfo,
      firstname,
      email,
      phone,
      surl: callbackUrl,
      furl: callbackUrl,
      udf1,
      hash,
    },
  });
};

export const config = {
  path: "/api/create-order",
  method: ["POST"],
};
