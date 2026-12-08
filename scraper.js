
const fs = require("fs");
const cheerio = require("cheerio");

const FIREBASE_URL =
  "https://ipl2020-46d2f.firebaseio.com/Prmovies.json";

const CATEGORY_PATH = "genre/web-series/";
const GROUP_NAME = "✨ Web Series ✨";
const MAX_PAGES = 30;

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

async function getDomain() {
  console.log("Connecting to Firebase...");

  const response = await fetch(FIREBASE_URL);

  if (!response.ok) {
    throw new Error("Firebase connection failed");
  }

  const data = await response.json();

  if (!data || !data.Domain) {
    throw new Error("Firebase Domain key missing");
  }

  const domain = new URL(data.Domain);

  if (!["http:", "https:"].includes(domain.protocol)) {
    throw new Error("Invalid website domain");
  }

  console.log("Website:", domain.href);

  return domain.href.endsWith("/")
    ? domain.href
    : domain.href + "/";
}

async function fetchPage(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0",
      "Accept": "text/html"
    },
    signal: AbortSignal.timeout(20000)
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  return response.text();
}

function extractItems(html, pageUrl) {
  const $ = cheerio.load(html);
  const results = [];

  $(".ml-item").each((_, element) => {
    const item = $(element);
    const anchor = item.find("a[href]").first();
    const img = item.find("img").first();

    const title =
      item.find("h2").first().text().trim() ||
      anchor.attr("title") ||
      img.attr("alt") ||
      "";

    const href = anchor.attr("href");

    const poster =
      img.attr("data-original") ||
      img.attr("data-src") ||
      img.attr("src") ||
      "";

    if (!title || !href) return;

    try {
      const pageLink = new URL(href, pageUrl);
      const imageLink = poster
        ? new URL(poster, pageUrl).href
        : "";

      if (!["http:", "https:"].includes(pageLink.protocol)) {
        return;
      }

      results.push({
        title: title.replace(/[\r\n,]/g, " ").trim(),
        page: pageLink.href,
        poster: imageLink
      });
    } catch {
      // Skip invalid entries
    }
  });

  return results;
}

async function main() {
  const domain = await getDomain();

  const categoryUrl = new URL(
    CATEGORY_PATH,
    domain
  ).href;

  const catalog = new Map();

  for (let page = 1; page <= MAX_PAGES; page++) {
    const pageUrl = page === 1
      ? categoryUrl
      : new URL(`page/${page}/`, categoryUrl).href;

    console.log(`Fetching page ${page}`);

    let html;

    try {
      html = await fetchPage(pageUrl);
    } catch (error) {
      console.log("Stopped:", error.message);
      break;
    }

    const items = extractItems(html, pageUrl);

    console.log(`Found ${items.length} items`);

    if (items.length === 0) break;

    for (const item of items) {
      catalog.set(item.page, item);
    }

    await sleep(1200);
  }

  const items = [...catalog.values()];

  if (items.length === 0) {
    throw new Error("No catalog items found");
  }

  let playlist = "#EXTM3U\n";

  for (const item of items) {
    playlist +=
      `#EXTINF:-1 tvg-logo="${item.poster}" group-title="${GROUP_NAME}",${item.title}\n` +
      `${item.page}\n`;
  }

  fs.writeFileSync("playlist.m3u", playlist, "utf8");

  fs.writeFileSync(
    "catalog.json",
    JSON.stringify(items, null, 2),
    "utf8"
  );

  console.log("--------------------------");
  console.log("M3U GENERATED SUCCESSFULLY");
  console.log("Total items:", items.length);
  console.log("Output: playlist.m3u");
}

main().catch(error => {
  console.error("ERROR:", error.message);
  process.exit(1);
});
