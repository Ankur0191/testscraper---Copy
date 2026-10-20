from .scraper import scrape_listing


def scrape_acquisitions(url: str, *, quantity: int = 50):
    return scrape_listing(url, kind="acquisitions", quantity=quantity)
