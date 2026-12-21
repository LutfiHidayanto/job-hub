"""Boards built on Next.js embed the page's data as JSON in a script tag."""

import json

from selectolax.lexbor import LexborHTMLParser

# What the Indonesian boards are searched for; filters.matches() does the real selecting.
KEYWORDS = [
    "software engineer",
    "web developer",
    "frontend developer",
    "backend developer",
    "fullstack developer",
    "mobile developer",
    "qa engineer",
    "devops",
    "data analyst",
    "data engineer",
    "data scientist",
    "machine learning",
    "ai engineer",
    "it support",
    "management trainee it",
    "pranata komputer",
]


def page_props(html: str) -> dict:
    node = LexborHTMLParser(html).css_first("script#__NEXT_DATA__")
    if node is None:
        raise ValueError("no __NEXT_DATA__ in the page (layout changed, or the page is a block)")
    return json.loads(node.text())["props"]["pageProps"]
