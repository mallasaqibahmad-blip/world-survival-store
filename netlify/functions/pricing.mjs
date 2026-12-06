import { PRODUCTS, getEnv } from "./_lib/crypto.mjs";

export default async (req, context) => {
  const url = new URL(req.url);
  const override = url.searchParams.get("country")?.toUpperCase();
  const countryCode = override || context?.geo?.country?.code || "US";
  const isIndia = countryCode === "IN";
  const active = isIndia ? PRODUCTS.INR : PRODUCTS.USD;
  const payuReady = Boolean(getEnv("PAYU_MERCHANT_KEY") && getEnv("PAYU_MERCHANT_SALT"));

  return Response.json({
    countryCode,
    currency: active.currency,
    amount: active.amount,
    displayPrice: active.displayPrice,
    label: active.label,
    payuReady,
    options: PRODUCTS,
  });
};

export const config = {
  path: "/api/pricing",
  method: ["GET"],
};
