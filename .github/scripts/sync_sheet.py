"""Copy the Shows and Links tabs of the band's Google Sheet into content.json.

Strict: if any row breaks a rule, nothing is written, every mistake is printed,
and the run fails, so the site keeps the last correct content.
Run: python3 .github/scripts/sync_sheet.py   (the sheet must be viewable by link)
"""
import csv
import datetime
import io
import json
import os
import re
import sys
import urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
SHOWS_HEAD = ["Date", "Time", "Venue", "City", "Tickets"]
LINKS_HEAD = ["Panel", "Label", "Text", "Link"]
PANELS = {"Listen": "listen", "Shows": "showsFooter", "On Tape": "onTape", "Contact": "contact"}
DATE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME = re.compile(r"^(1[0-2]|[1-9])(:[0-5]\d)?(am|pm)$")
HTTPS = re.compile(r"^https://\S+$")
LINK = re.compile(r"^(https://\S+|mailto:[^\s@]+@\S+)$")


def fetch_tab(sheet_id, gid):
    url = f"https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=csv&gid={gid}"
    with urllib.request.urlopen(url, timeout=60) as r:
        if "text/csv" not in r.headers.get("Content-Type", ""):
            raise IOError(f"tab gid={gid} did not come back as CSV; is the sheet still viewable by link?")
        return r.read().decode("utf-8")


def rows(text, tab, head, errors):
    """Data rows as (sheet row number, dict); checks the heading row and stray columns."""
    table = list(csv.reader(io.StringIO(text)))
    if not table or [c.strip() for c in table[0]][:len(head)] != head or any(c.strip() for c in table[0][len(head):]):
        errors.append(f"{tab}: the first row must be exactly {', '.join(head)}")
        return []
    out = []
    for n, r in enumerate(table[1:], start=2):
        r = [c.strip() for c in r]
        if not any(r):
            continue
        if any(r[len(head):]):
            errors.append(f"{tab} row {n}: something is written past the {head[-1]} column")
        out.append((n, dict(zip(head, r + [""] * len(head)))))
    return out


def parse(shows_csv, links_csv):
    """Returns (content updates, errors)."""
    errors, shows = [], []
    for n, r in rows(shows_csv, "Shows", SHOWS_HEAD, errors):
        where = f"Shows row {n}"
        try:
            ok = DATE.match(r["Date"]) and datetime.date.fromisoformat(r["Date"])
        except ValueError:
            ok = False
        if not ok:
            errors.append(f"{where}: Date '{r['Date']}' must be a real date written YEAR-MONTH-DAY, like 2026-12-30")
        if r["Time"] and not TIME.match(r["Time"]):
            errors.append(f"{where}: Time '{r['Time']}' must look like 6pm or 8:30pm")
        for col in ("Venue", "City"):
            if not r[col]:
                errors.append(f"{where}: {col} is empty")
        if r["Tickets"] and not HTTPS.match(r["Tickets"]):
            errors.append(f"{where}: Tickets must be a full link starting with https://")
        show = {"date": r["Date"], "time": r["Time"], "venue": r["Venue"], "city": r["City"], "tickets": r["Tickets"]}
        shows.append({k: v for k, v in show.items() if v})

    out = {key: [] for key in PANELS.values()}
    for n, r in rows(links_csv, "Links", LINKS_HEAD, errors):
        where = f"Links row {n}"
        if r["Panel"] not in PANELS:
            errors.append(f"{where}: Panel '{r['Panel']}' must be one of {', '.join(PANELS)}")
        if not r["Text"]:
            errors.append(f"{where}: Text is empty")
        if r["Link"] and not LINK.match(r["Link"]):
            errors.append(f"{where}: Link must start with https:// or mailto:")
        line = {"label": r["Label"], "text": r["Text"], "link": r["Link"]}
        out.setdefault(PANELS.get(r["Panel"]), []).append({k: v for k, v in line.items() if v})
    out.pop(None, None)
    out["shows"] = sorted(shows, key=lambda s: s["date"])
    return out, errors


def dump(content):
    """JSON with one list item per line, so the file stays easy to read in diffs."""
    parts = []
    for k, v in content.items():
        if isinstance(v, list) and v and isinstance(v[0], dict):
            items = ",\n".join("    " + json.dumps(i, ensure_ascii=False) for i in v)
            body = "[\n" + items + "\n  ]"
        else:
            body = json.dumps(v, indent=2, ensure_ascii=False).replace("\n", "\n  ")
        parts.append(f"  {json.dumps(k)}: {body}")
    return "{\n" + ",\n\n".join(parts) + "\n}\n"


def main():
    path = os.path.join(ROOT, "content.json")
    content = json.load(open(path, encoding="utf-8"))
    g = content["google"]
    updates, errors = parse(fetch_tab(g["contentSheetId"], g["showsTabGid"]),
                            fetch_tab(g["contentSheetId"], g["linksTabGid"]))
    if errors:
        print("The sheet has mistakes, so the website was NOT updated:")
        print("\n".join("  - " + e for e in errors))
        sys.exit(1)
    content.update(updates)
    new = dump(content)
    assert json.loads(new) == content
    open(path, "w", encoding="utf-8").write(new)
    print(f"content.json now has {len(updates['shows'])} shows.")


if __name__ == "__main__":
    main()
