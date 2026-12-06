import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import { getEnv, verifyDownloadToken } from "./_lib/crypto.mjs";

function resolveBundlePath() {
  const candidates = [
    path.resolve(process.cwd(), "private/world-survival-shorts.zip"),
    path.resolve(import.meta.dirname || process.cwd(), "../../private/world-survival-shorts.zip"),
  ];
  return candidates.find((p) => existsSync(p)) || candidates[0];
}

export default async (req) => {
  const url = new URL(req.url);
  const token = url.searchParams.get("token") || "";
  const signingSecret = getEnv("DOWNLOAD_SIGNING_SECRET") || getEnv("PAYU_MERCHANT_SALT");

  if (!signingSecret) {
    return new Response("Download service not configured", { status: 503 });
  }

  const check = verifyDownloadToken(token, signingSecret);
  if (!check.valid) {
    return new Response(check.reason || "Unauthorized", { status: 403 });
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
