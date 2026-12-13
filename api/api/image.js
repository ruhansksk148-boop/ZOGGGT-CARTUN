
export default async function handler(req, res) {
  const allowedOrigins = [
    "https://ruhansksk148-boop.github.io",
    "https://runimzo-toons.vercel.app"
  ];

  const origin = req.headers.origin;

  if (allowedOrigins.includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }

  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({
      success: false,
      error: "Method not allowed"
    });
  }

  try {
    const { prompt } = req.body || {};

    if (typeof prompt !== "string" || !prompt.trim()) {
      return res.status(400).json({
        success: false,
        error: "Please enter an image prompt."
      });
    }

    if (prompt.length > 1000) {
      return res.status(400).json({
        success: false,
        error: "Prompt is too long. Maximum 1000 characters."
      });
    }

    const baseUrl =
      "https://black-forest-labs-flux-1-schnell.hf.space";

    // Start image generation
    const startResponse = await fetch(
      `${baseUrl}/gradio_api/call/infer`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          data: [
            prompt.trim(),
            0,
            true,
            1024,
            1024,
            4
          ]
        })
      }
    );

    if (!startResponse.ok) {
      throw new Error("Could not start image generation.");
    }

    const startData = await startResponse.json();

    if (!startData.event_id) {
      throw new Error("Image generation event was not received.");
    }

    // Wait for generated image result
    const resultResponse = await fetch(
      `${baseUrl}/gradio_api/call/infer/${encodeURIComponent(startData.event_id)}`
    );

    if (!resultResponse.ok) {
      throw new Error("Could not retrieve generated image.");
    }

    const resultText = await resultResponse.text();

    const lines = resultText
      .split("\n")
      .filter(line => line.startsWith("data:"));

    let result = null;

    for (const line of lines) {
      const value = line.slice(5).trim();

      if (!value || value === "[DONE]") continue;

      const parsed = JSON.parse(value);

      if (Array.isArray(parsed) && parsed.length > 0) {
        result = parsed;
      }
    }

    if (!result || !result[0]) {
      throw new Error("No image was returned.");
    }

    const imageData = result[0];

    let imageUrl = imageData.url || null;

    if (!imageUrl && imageData.path) {
      imageUrl = `${baseUrl}/gradio_api/file=${encodeURIComponent(imageData.path)}`;
    }

    if (!imageUrl) {
      throw new Error("Generated image URL was not found.");
    }

    return res.status(200).json({
      success: true,
      image: imageUrl,
      seed: result[1] ?? null
    });

  } catch (error) {
    console.error("ZOGGGT Image API Error:", error);

    return res.status(500).json({
      success: false,
      error: "Image generation failed. Please try again later."
    });
  }
  }
