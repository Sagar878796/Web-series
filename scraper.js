
const fs = require("fs");
const cheerio = require("cheerio");

const FIREBASE_URL =
  "https://ipl2020-46d2f.firebaseio.com/Prmovies.json";

const CATEGORY_PATH = "/genre/web-series/";
const MAX_PAGES = 30;
const DELAY_MS = 1200;

const sleep = ms =>
  new Promise(resolve => setTimeout(resolve, ms));

async function getWebsiteDomain() {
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

  console.log("Website:", domain.origin);

  return domain.origin + "/";
}

async function fetchPage(url) {
  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; CatalogBot/1.0)",
      "Accept": "text/html"
    },
    signal: AbortSignal.timeout(20000)
  });

  if (!response.ok) {
    throw new Error(`Page HTTP ${response.status}`);
  }

  return await response.text();
}

function extractItems(html, pageUrl) {
  const $ = cheerio.load(html);
  const results = [];

  $(".ml-item").each((_, element) => {
    const item = $(element);

    const anchor = item.find("a[href]").first();
    const image = item.find("img").first();

    const title =
      item.find("h2").first().text().trim() ||
      anchor.attr("title") ||
      image.attr("alt") ||
      "";

    const href = anchor.attr("href");

    const poster =
      image.attr("data-original") ||
      image.attr("data-src") ||
      image.attr("src") ||
      "";

    if (!title || !href) return;

    let detailUrl = "";
    let posterUrl = "";

    try {
      detailUrl = new URL(href, pageUrl).href;
      if (poster) {
        posterUrl = new URL(poster, pageUrl).href;
      }
    } catch {
      return;
    }

    results.push({
      title: title.replace(/\s+/g, " "),
      poster: posterUrl,
      page_url: detailUrl,
      category: "Web Series"
    });
  });

  return results;
}

function makeCSV(items) {
  const headers = [
    "title",
    "poster",
    "page_url",
    "category"
  ];

  const escape = value =>
    '"' + String(value || "").replace(/"/g, '""') + '"';

  return [
    headers.join(","),
    ...items.map(item =>
      headers.map(key => escape(item[key])).join(",")
    )
  ].join("\n");
}

async function main() {
  const domain = await getWebsiteDomain();

  const categoryUrl = new URL(
    CATEGORY_PATH,
    domain
  ).href;

  const allItems = new Map();

  for (let page = 1; page <= MAX_PAGES; page++) {
    const pageUrl = page === 1
      ? categoryUrl
      : new URL(`page/${page}/`, categoryUrl).href;

    console.log(`Fetching page ${page}: ${pageUrl}`);

    let html;

    try {
      html = await fetchPage(pageUrl);
    } catch (error) {
      if (page === 1) throw error;

      console.log("Pagination ended:", error.message);
      break;
    }

    const items = extractItems(html, pageUrl);

    console.log(`Found ${items.length} catalog items`);

    if (items.length === 0) {
      break;
    }

    for (const item of items) {
      allItems.set(item.page_url, item);
    }

    await sleep(DELAY_MS);
  }

  const catalog = [...allItems.values()];

  if (catalog.length === 0) {
    throw new Error(
      "No catalog items found. Check website HTML structure."
    );
  }

  fs.writeFileSync(
    "catalog.json",
    JSON.stringify(catalog, null, 2)
  );

  fs.writeFileSync(
    "catalog.csv",
    makeCSV(catalog)
  );

  console.log("--------------------------------");
  console.log("CATALOG GENERATED SUCCESSFULLY");
  console.log("Total items:", catalog.length);
  console.log("Files: catalog.json, catalog.csv");
}

main().catch(error => {
  console.error("ERROR:", error.message);
  process.exit(1);
});
