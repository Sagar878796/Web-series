
import json
import requests
from bs4 import BeautifulSoup
from urllib.parse import urljoin, urlparse

# ============== CONFIGURATION ==============

BASE_URL = "https://filmyfly.haus/"
TOTAL_PAGES = 10

OUTPUT_M3U = "playlist.m3u"
OUTPUT_JSON = "movies.json"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9"
}

# ===========================================

session = requests.Session()
session.headers.update(HEADERS)


def get_soup(url):
    try:
        response = session.get(url, timeout=25)
        print(f"[{response.status_code}] {url}")

        if response.status_code == 200:
            return BeautifulSoup(response.text, "html.parser")

    except requests.RequestException as e:
        print("Fetch error:", e)

    return None


def extract_movies(soup):
    movies = []

    # Main listing selector
    items = soup.select("div.A10")

    # Fallback selector
    if not items:
        items = soup.select("div.row")

    for item in items:
        try:
            link = item.find("a", href=True)

            if not link:
                continue

            movie_url = urljoin(BASE_URL, link["href"])

            title_tag = item.select_one(".row-title")

            title = (
                title_tag.get_text(" ", strip=True)
                if title_tag else
                link.get_text(" ", strip=True)
            )

            if not title:
                title = link.get("title", "").strip()

            if not title:
                continue

            img = item.find("img")

            poster = ""

            if img:
                poster = (
                    img.get("data-src")
                    or img.get("data-lazy-src")
                    or img.get("src")
                    or ""
                )

                if poster:
                    poster = urljoin(BASE_URL, poster)

                    poster = poster.replace(
                        "60-65-2x",
                        "280-380-3x"
                    )

            movies.append({
                "title": title,
                "poster": poster,
                "movie_page": movie_url
            })

        except Exception as e:
            print("Item error:", e)

    return movies


def scrape_movies():

    all_movies = []
    seen = set()

    for page in range(1, TOTAL_PAGES + 1):

        if page == 1:
            page_url = BASE_URL
        else:
            page_url = urljoin(
                BASE_URL,
                f"?page={page}"
            )

        print(f"\nScraping page {page}/{TOTAL_PAGES}")

        soup = get_soup(page_url)

        if not soup:
            print("Page failed:", page)
            continue

        movies = extract_movies(soup)

        print("Found:", len(movies))

        for movie in movies:

            unique_url = movie["movie_page"]

            if unique_url in seen:
                continue

            seen.add(unique_url)
            all_movies.append(movie)

            print("[ADDED]", movie["title"])

    return all_movies


def save_json(movies):

    with open(
        OUTPUT_JSON,
        "w",
        encoding="utf-8"
    ) as f:

        json.dump(
            movies,
            f,
            indent=2,
            ensure_ascii=False
        )

    print("JSON saved:", OUTPUT_JSON)


def save_m3u(movies):

    with open(
        OUTPUT_M3U,
        "w",
        encoding="utf-8"
    ) as f:

        f.write("#EXTM3U\n")

        for movie in movies:

            title = movie["title"].replace('"', "'")
            poster = movie["poster"]

            f.write(
                f'#EXTINF:-1 tvg-logo="{poster}",{title}\n'
            )

            # Movie page URL, not a direct video URL
            f.write(movie["movie_page"] + "\n")

    print("M3U saved:", OUTPUT_M3U)


if __name__ == "__main__":

    movies = scrape_movies()

    print("\nTotal movies:", len(movies))

    if movies:
        save_json(movies)
        save_m3u(movies)
        print("\nSUCCESS: Files generated!")
    else:
        print("No entries found. Check website structure.")
