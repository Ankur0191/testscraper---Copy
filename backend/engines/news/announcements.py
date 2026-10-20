from .scraper import scrape_listing


def scrape_announcements(url: str, *, quantity: int = 50):
    return scrape_listing(url, kind="announcements", quantity=quantity)
