import { getSessionSecret, ordersStore, signAdminCookie, verifyAdminCredentials, verifyAdminRequest } from "./_lib/orders.mjs";

export default async (req) => {
  const store = ordersStore();

  if (req.method === "GET") {
    const session = await verifyAdminRequest(req, store);
    if (!session) return Response.json({ authenticated: false }, { status: 401 });
    return Response.json({ authenticated: true, email: session.email });
  }

  let body = {};
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (!verifyAdminCredentials(body.email, body.password)) {
    return Response.json({ error: "Invalid email or password" }, { status: 401 });
  }

  const email = String(body.email).trim().toLowerCase();
  const secret = await getSessionSecret(store);
  const token = signAdminCookie(email, secret);
  const isHttps = new URL(req.url).protocol === "https:";
  const cookie = `wss_admin=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 86400}${isHttps ? "; Secure" : ""}`;

  return new Response(JSON.stringify({ authenticated: true, email }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": cookie,
      "Cache-Control": "no-store",
    },
  });
};

export const config = {
  path: "/api/admin-login",
  method: ["GET", "POST"],
};
