/**
 * Server-side Gemini proxy — Vercel serverless function.
 *
 * The GEMINI_API_KEY stays on the server; the browser only calls
 * POST /api/gemini/generate with { contents, model?, ...opts }.
 * Matches the SERVER_SIDE_GEMINI_API capability in metadata.json.
 */
export default async function handler(req, res) {
  // CORS for browser clients
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type"
  );

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(500).json({
      error:
        "GEMINI_API_KEY is not configured on the server. Add it in Vercel project settings.",
    });
    return;
  }

  const { contents, model = "gemini-1.5-flash-latest", ...opts } =
    req.body || {};
  if (!contents) {
    res.status(400).json({ error: "contents is required" });
    return;
  }

  try {
    // Dynamic import so the build doesn't fail if @google/genai is missing at bundle time.
    const { GoogleGenerativeAI } = await import("@google/genai");
    const genAI = new GoogleGenerativeAI(apiKey);
    const modelInstance = genAI.getGenerativeModel({ model, ...opts });
    const result = await modelInstance.generateContent(contents);
    const response = await result.response;
    res.status(200).json({
      text: response.text(),
      candidates: response.candidates,
    });
  } catch (err) {
    console.error("Gemini proxy error:", err);
    res.status(500).json({ error: "Gemini request failed" });
  }
}
