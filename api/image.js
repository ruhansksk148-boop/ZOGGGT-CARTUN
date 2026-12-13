
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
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

    if (!prompt || typeof prompt !== "string") {
      return res.status(400).json({
        success: false,
        error: "Please enter an image prompt."
      });
    }

    const apiUrl =
      "https://black-forest-labs-flux-1-schnell.hf.space";

    const start = await fetch(
      `${apiUrl}/gradio_api/call/infer`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          data: [prompt, 0, true, 1024, 1024, 4]
        })
      }
    );

    if (!start.ok) {
      throw new Error("Image service is unavailable.");
    }

    const startData = await start.json();

    if (!startData.event_id) {
      throw new Error("Image generation could not start.");
    }

    const result = await fetch(
      `${apiUrl}/gradio_api/call/infer/${startData.event_id}`
    );

    if (!result.ok) {
      throw new Error("Could not get generated image.");
    }

    const responseText = await result.text();

    const dataLines = responseText
      .split("\n")
      .filter(line => line.startsWith("data:"));

    let output = null;

    for (const line of dataLines.reverse()) {
      const value = line.slice(5).trim();

      if (!value || value === "[DONE]") continue;

      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed) && parsed.length > 0) {
          output = parsed;
          break;
        }
      } catch {}
    }

    if (!output) {
      throw new Error("No image was returned. Please try again.");
    }

    const image = output[0];

    const imageUrl =
      typeof image === "string"
        ? image
        : image?.url || image?.path;

    if (!imageUrl) {
      throw new Error("Image URL was not found.");
    }

    return res.status(200).json({
      success: true,
      imageUrl
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message || "Image generation failed."
    });
  }
}
