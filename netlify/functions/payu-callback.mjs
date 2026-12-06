import { getEnv, buildPayuResponseHash, safeEqualHex, signDownloadToken } from "./_lib/crypto.mjs";

export default async (req) => {
  const origin = new URL(req.url).origin;
  const salt = getEnv("PAYU_MERCHANT_SALT");
  if (!salt) {
    return Response.redirect(`${origin}/?payment=failed&reason=${encodeURIComponent("PayU salt not configured")}`, 302);
  }

  let form;
  try {
    const raw = await req.text();
    form = new URLSearchParams(raw);
  } catch {
    return Response.redirect(`${origin}/?payment=failed&reason=${encodeURIComponent("Invalid PayU response")}`, 302);
  }

  const status = form.get("status") || "";
  const txnid = form.get("txnid") || "";
  const mihpayid = form.get("mihpayid") || txnid;
  const receivedHash = form.get("hash") || "";

  const expectedHash = buildPayuResponseHash({
    additionalCharges: form.get("additionalCharges") || "",
    salt,
    status,
    udf5: form.get("udf5") || "",
    udf4: form.get("udf4") || "",
    udf3: form.get("udf3") || "",
    udf2: form.get("udf2") || "",
    udf1: form.get("udf1") || "",
    email: form.get("email") || "",
    firstname: form.get("firstname") || "",
    productinfo: form.get("productinfo") || "",
    amount: form.get("amount") || "",
    txnid,
    key: form.get("key") || "",
  });

  if (status.toLowerCase() !== "success" || !safeEqualHex(receivedHash, expectedHash)) {
    const reason = form.get("error_Message") || form.get("field9") || "Payment cancelled or signature invalid";
    return Response.redirect(`${origin}/?payment=failed&reason=${encodeURIComponent(reason)}`, 302);
  }

  const signingSecret = getEnv("DOWNLOAD_SIGNING_SECRET") || salt;
  const token = signDownloadToken(txnid, mihpayid, signingSecret, 1800);
  return Response.redirect(`${origin}/?payment=success&token=${encodeURIComponent(token)}#checkout-card`, 302);
};

export const config = {
  path: "/api/payu-callback",
  method: ["POST"],
};
