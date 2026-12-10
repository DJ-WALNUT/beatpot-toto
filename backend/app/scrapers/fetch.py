import requests

USER_AGENT = "beatpot-toto/1.0"
TIMEOUT = 15


def fetch_html(url: str) -> str:
    res = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=TIMEOUT)
    res.raise_for_status()
    res.encoding = res.encoding if res.encoding and res.encoding.lower() != "iso-8859-1" else "utf-8"
    return res.text
