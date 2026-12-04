const path = require("path");
const express = require("express");
const cors = require("cors");
const { spawn } = require("child_process");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "regent-pulse" });
});

function extractMediaUrl(targetUrl) {
  return new Promise((resolve, reject) => {
    const args = [
      "--no-warnings",
      "--no-playlist",
      "-f",
      "best[ext=mp4]/best",
      "--dump-single-json",
      targetUrl
    ];

    const proc = spawn("yt-dlp", args);
    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });

    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    proc.on("error", (err) => {
      reject(new Error(`yt-dlp could not start: ${err.message}`));
    });

    proc.on("close", (code) => {
      if (code !== 0) {
        return reject(new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
      }

      try {
        const data = JSON.parse(stdout);
        const videoUrl =
          data.url ||
          (Array.isArray(data.formats)
            ? [...data.formats].reverse().find((f) => f.url && f.vcodec !== "none")?.url
            : "");

        if (!videoUrl) {
          return reject(new Error("No playable video URL found for this link."));
        }

        resolve({
          title: data.title || "video",
          extractor: data.extractor_key || data.extractor || "unknown",
          videoUrl
        });
      } catch {
        reject(new Error("Failed to parse extractor output."));
      }
    });
  });
}

app.post("/api/extract", async (req, res) => {
  const { url } = req.body || {};

  if (!url || typeof url !== "string") {
    return res.status(400).json({ error: "Please provide a valid video URL." });
  }

  let parsed;
  try {
    parsed = new URL(url.trim());
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return res.status(400).json({ error: "URL must use http or https." });
    }
  } catch {
    return res.status(400).json({ error: "Invalid URL format." });
  }

  try {
    const result = await extractMediaUrl(parsed.toString());
    return res.json(result);
  } catch (err) {
    return res.status(502).json({
      error: err.message || "Unable to fetch video from that link."
    });
  }
});

app.listen(PORT, () => {
  console.log(`regent-pulse running on port ${PORT}`);
});
                     
