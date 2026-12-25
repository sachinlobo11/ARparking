/**
 * Health check — Vercel serverless function.
 */
export default function handler(_req, res) {
  res.status(200).json({
    ok: true,
    service: "ar-metal-bar-studio",
    env: process.env.NODE_ENV === "production" ? "prod" : "dev",
  });
}
