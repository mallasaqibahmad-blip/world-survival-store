import { PRODUCTS, getSigningSecret, signDownloadToken, validateTxnRef } from "./_lib/crypto.mjs";

export default async (req) => {
  let body = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const currency = (body.currency || "INR").toUpperCase();
  if (!(currency in PRODUCTS)) {
    return Response.json({ error: "Unsupported currency" }, { status: 400 });
  }

  const check = validateTxnRef(currency, body.txnRef);
  if (!check.ok) {
    return Response.json({ error: check.error }, { status: 400 });
  }

  const token = signDownloadToken(currency, check.ref, getSigningSecret(), 1800);
  return Response.json({
    verified: true,
    txnRef: check.ref,
    downloadUrl: `/api/download?token=${encodeURIComponent(token)}`,
    expiresInMinutes: 30,
  });
};

export const config = {
  path: "/api/verify-utr",
  method: ["POST"],
};
