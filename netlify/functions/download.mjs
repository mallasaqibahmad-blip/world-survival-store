import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { ordersStore, safeEqualStr } from "./_lib/orders.mjs";

function resolveBundlePath() {
  const candidates = [
    path.resolve(process.cwd(), "private/world-survival-shorts.zip"),
    path.resolve(import.meta.dirname || process.cwd(), "../../private/world-survival-shorts.zip"),
  ];
  return candidates.find((p) => existsSync(p)) || candidates[0];
}

export default async (req) => {
  const url = new URL(req.url);
  const orderId = url.searchParams.get("orderId") || "";
  const token = url.searchParams.get("token") || "";
  if (!orderId || !token) {
    return new Response("Unauthorized: approval required", { status: 403 });
  }

  const store = ordersStore();
  const order = await store.get(orderId, { type: "json" });
  if (!order || order.status !== "approved" || !safeEqualStr(token, order.downloadToken)) {
    return new Response("Payment pending owner approval or invalid token", { status: 403 });
  }

  const zipPath = resolveBundlePath();
  if (!existsSync(zipPath)) {
    return new Response("Skill bundle not found", { status: 404 });
  }

  const bytes = await readFile(zipPath);
  return new Response(bytes, {
    status: 200,
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="world-survival-shorts-skill.zip"',
      "Cache-Control": "no-store",
    },
  });
};

export const config = {
  path: "/api/download",
  method: ["GET"],
};
