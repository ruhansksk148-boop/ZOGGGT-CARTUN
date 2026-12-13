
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
      throw new Error("Image service could not start.");
    }

    const startData = await start.json();

    if (!startData.event_id) {
      throw new Error("No event ID received.");
    }

    const result = await fetch(
      `${apiUrl}/gradio_api/call/infer/${startData.event_id}`
    );

    if (!result.ok) {
      throw new Error("Image result request failed.");
    }

    const responseText = await result.text();
    const lines = responseText.split(/\r?\n/);

    let output = null;

    for (const line of lines) {
      const match = line.match(/^data:\s*(.*)$/);

      if (!match || !match[1]) continue;

      try {
        const parsed = JSON.parse(match[1]);

        if (Array.isArray(parsed)) {
          output = parsed;
        } else if (parsed && parsed.error) {
          throw new Error(String(parsed.error));
        }
      } catch (error) {
        if (error.message !== "Unexpected end of JSON input") {
          if (error.message && !error.message.includes("JSON")) {
            throw error;
          }
        }
      }
    }

    if (!output) {
      throw new Error(
        "Image result was not found. Please try again."
      );
    }

    function findImage(value) {
      if (!value) return null;

      if (Array.isArray(value)) {
        for (const item of value) {
          const found = findImage(item);
          if (found) return found;
        }
      }

      if (typeof value === "object") {
        if (value.url) return value.url;
        if (value.path) return value.path;
      }

      if (
        typeof value === "string" &&
        (value.startsWith("http") || value.startsWith("/"))
      ) {
        return value;
      }

      return null;
    }

    const imageValue = findImage(output);

    if (!imageValue) {
      throw new Error("Image file link was not found.");
    }

    const imageUrl = imageValue.startsWith("http")
      ? imageValue
      : `${apiUrl}/file=${imageValue}`;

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
