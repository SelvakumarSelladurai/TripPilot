"""Logging setup shared by the API process."""

import logging


def configure_logging(level: str) -> None:
    logging.basicConfig(
        level=level.upper(),
        format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
    )
    # SDK and transport debug logs can include provider error payloads or headers.
    for namespace in ("google_genai", "google.genai", "httpx", "httpx2", "httpcore", "httpcore2"):
        logging.getLogger(namespace).setLevel(logging.WARNING)
