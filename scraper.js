
const fs = require("fs");

const FIREBASE_DB_URL =
  "https://ipl2020-46d2f.firebaseio.com/Prmovies.json";

const GROUP_NAME = "✨ Web Series ✨";

async function main() {
  console.log("Connecting to Firebase...");

  const response = await fetch(FIREBASE_DB_URL);

  if (!response.ok) {
    throw new Error(`Firebase error: ${response.status}`);
  }

  const data = await response.json();

  if (!data) {
    throw new Error("Firebase returned empty data");
  }

  console.log("Firebase connected successfully");

  // Supports either an array or an object containing channels.
  const items = Array.isArray(data)
    ? data
    : Array.isArray(data.channels)
      ? data.channels
      : [];

  let playlist = "#EXTM3U\n";
  let count = 0;

  for (const item of items) {
    const title = String(item.title || item.name || "").trim();
    const url = String(item.url || item.stream_url || "").trim();
    const logo = String(item.logo || "").trim();

    if (!title || !url) continue;

    try {
      const parsed = new URL(url);

      if (!["http:", "https:"].includes(parsed.protocol)) {
        continue;
      }

      playlist +=
        `#EXTINF:-1 tvg-logo="${logo.replace(/["\r\n]/g, "")}" group-title="${GROUP_NAME}",${title.replace(/[\r\n,]/g, " ")}\n` +
        `${url}\n`;

      count++;
    } catch {
      continue;
    }
  }

  if (count === 0) {
    throw new Error(
      "No authorized media entries found. Check Firebase JSON structure."
    );
  }

  fs.writeFileSync("playlist.m3u", playlist, "utf8");

  console.log("Playlist generated!");
  console.log("Total entries:", count);
}

main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
