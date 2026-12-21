"""Boards built on Next.js embed the page's data as JSON in a script tag."""

import json

from selectolax.lexbor import LexborHTMLParser


def page_props(html: str) -> dict:
    node = LexborHTMLParser(html).css_first("script#__NEXT_DATA__")
    if node is None:
        raise ValueError("no __NEXT_DATA__ in the page (layout changed, or the page is a block)")
    return json.loads(node.text())["props"]["pageProps"]
