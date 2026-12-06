export default async () => {
  return new Response(JSON.stringify({ authenticated: false }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": "wss_admin=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
    },
  });
};

export const config = {
  path: "/api/admin-logout",
  method: ["POST"],
};
