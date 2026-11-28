#!/usr/bin/env python3
"""Write the paper list into index.html so search engines can read it without running JavaScript.

The table on the home page is normally filled in by assets/papers.js from data/papers.csv. This script
also writes every paper into the page itself (between the `papers:start` / `papers:end` markers) together
with schema.org structured data (between `ld:start` / `ld:end`). Visitors see no difference: papers.js
replaces the pre-filled rows as soon as it loads.

It runs automatically whenever scripts/add_paper.py saves the CSV. Run it by hand after editing
data/papers.csv directly:

  python3 scripts/build_static.py          # rewrite the static list in index.html
  python3 scripts/build_static.py --check  # fail if index.html is out of date (used on GitHub)

Only the Python standard library is used.
"""
import argparse
import csv
import html
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CSV_PATH = ROOT / "data" / "papers.csv"
INDEX = ROOT / "index.html"
BASE = "https://post-bayesian-repository.github.io/post_bayes_repo/"
CLASS_ORDER = ["Generalised Bayes", "Predictively Oriented Posteriors", "Martingale Posteriors", "PAC-Bayes"]
CLASS_STYLE = {"Generalised Bayes": "gb", "Predictively Oriented Posteriors": "pro", "Martingale Posteriors": "mp", "PAC-Bayes": "pac"}
STYLES = ["Theory", "Method", "Application", "Review"]


def split(s):
    return [x.strip() for x in (s or "").split(";") if x.strip()]


def ordered(items, order):
    return sorted(items, key=lambda x: order.index(x) if x in order else 99)


def esc(s):
    return html.escape(s or "", quote=True)


def link(url, label):
    return f'<a href="{esc(url)}" target="_blank" rel="noopener">{label}</a>' if re.match(r"https?://", url or "") else ""


def rows_html(papers):
    out = []
    for p in sorted(papers, key=lambda r: (-int(r["year"]) if r["year"].isdigit() else 0, r["title"].lower())):
        links = "<br>".join(x for x in (link(p["arxiv"], "arXiv"), link(p["published"], "Published")) if x)
        cls = "".join(f'<span class="chip {CLASS_STYLE.get(c, "")}">{esc(c)}</span>' for c in ordered(split(p["class"]), CLASS_ORDER))
        sty = "".join(f'<span class="chip style">{esc(c)}</span>' for c in ordered(split(p["contribution"]), STYLES))
        out.append(
            f'            <tr><td class="title">{esc(p["title"])}</td><td class="authors">{esc(p["authors"])}</td>'
            f'<td class="year">{esc(p["year"])}</td><td class="venue">{esc(p["venue"])}</td><td class="link">{links}</td>'
            f'<td class="cls">{cls}</td><td class="contrib">{sty}</td></tr>')
    return "\n".join(out)


def ld_json(papers):
    items = []
    for i, p in enumerate(sorted(papers, key=lambda r: r["title"].lower()), 1):
        art = {"@type": "ScholarlyArticle", "name": p["title"],
               "author": [{"@type": "Person", "name": a.strip()} for a in p["authors"].split(",") if a.strip()],
               "datePublished": p["year"], "about": split(p["class"])}
        url = p["published"] or p["arxiv"]
        if url:
            art["url"] = url
        same = [u for u in (p["arxiv"], p["published"]) if u and u != url]
        if same:
            art["sameAs"] = same
        if p["venue"] and p["venue"] != "arXiv preprint":
            art["isPartOf"] = {"@type": "Periodical", "name": p["venue"]}
        items.append({"@type": "ListItem", "position": i, "item": art})
    data = {
        "@context": "https://schema.org",
        "@graph": [
            {"@type": "WebSite", "@id": BASE + "#website", "name": "Post-Bayesian Repository", "url": BASE},
            {"@type": "CollectionPage", "@id": BASE + "#page", "url": BASE, "isPartOf": {"@id": BASE + "#website"},
             "name": "Post-Bayesian Repository: Papers on Generalised Bayes, Predictively Oriented and Martingale Posteriors",
             "about": ["Post-Bayesian inference", "Generalised Bayesian inference", "Gibbs posterior",
                       "Predictively oriented posteriors", "Martingale posteriors", "PAC-Bayes"],
             "mainEntity": {"@type": "ItemList", "numberOfItems": len(items), "itemListElement": items}},
        ],
    }
    # "</" must not appear inside a <script> element
    return json.dumps(data, ensure_ascii=False, indent=1).replace("</", "<\\/")


def render(page, papers):
    page, n1 = re.subn(r"(<!-- papers:start -->).*?([ \t]*<!-- papers:end -->)",
                       lambda m: m.group(1) + "\n" + rows_html(papers) + "\n" + m.group(2), page, flags=re.S)
    page, n2 = re.subn(r'(<!-- ld:start -->\s*<script type="application/ld\+json">).*?([ \t]*</script>\s*<!-- ld:end -->)',
                       lambda m: m.group(1) + "\n" + ld_json(papers) + "\n" + m.group(2), page, flags=re.S)
    if n1 != 1 or n2 != 1:
        sys.exit("index.html: could not find exactly one papers:start/end and one ld:start/end block")
    return page


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--check", action="store_true", help="exit 1 if index.html is out of date")
    args = ap.parse_args()
    with open(CSV_PATH, encoding="utf-8", newline="") as f:
        papers = [r for r in csv.DictReader(f) if r.get("title")]
    page = INDEX.read_text(encoding="utf-8")
    if "<!-- papers:start -->" not in page or "<!-- ld:start -->" not in page:
        sys.exit("index.html is missing the papers:start / ld:start markers")
    new = render(page, papers)
    if args.check:
        if new != page:
            sys.exit("index.html is out of date: run  python3 scripts/build_static.py")
        print(f"index.html lists all {len(papers)} papers.")
        return
    if new != page:
        INDEX.write_text(new, encoding="utf-8")
    print(f"Wrote the static paper list ({len(papers)} papers) into index.html.")


if __name__ == "__main__":
    main()
