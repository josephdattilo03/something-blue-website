"""Offline check of the sheet rules: python3 .github/scripts/test_sync_sheet.py"""
import json
import unittest

import sync_sheet as ss

SHOWS = "Date,Time,Venue,City,Tickets\n"
LINKS = "Panel,Label,Text,Link\n"


class SheetTest(unittest.TestCase):
    def test_good_sheet(self):
        out, errors = ss.parse(
            SHOWS + "2026-12-30,6pm,Arlene's Grocery,New York,https://t.example/x\n,,,,\n2026-10-10,,SoHo Live,New York,\n",
            LINKS + "Contact,Bookings,a@b.co,mailto:a@b.co\nShows,,More dates soon,\n")
        self.assertEqual(errors, [])
        self.assertEqual([s["date"] for s in out["shows"]], ["2026-10-10", "2026-12-30"])
        self.assertEqual(out["shows"][0], {"date": "2026-10-10", "venue": "SoHo Live", "city": "New York"})
        self.assertEqual(out["showsFooter"], [{"text": "More dates soon"}])
        self.assertEqual(out["listen"], [])

    def test_every_mistake_is_reported(self):
        _, errors = ss.parse(
            SHOWS + "12/30/2026,6 PM,,New York,www.tix.com\n2026-02-30,,Venue,City,\n",
            LINKS + "Merch,,,ftp://x\n")
        joined = "\n".join(errors)
        for bit in ("row 2: Date", "row 2: Time", "row 2: Venue is empty", "row 2: Tickets",
                    "row 3: Date", "Panel 'Merch'", "Text is empty", "Link must"):
            self.assertIn(bit, joined)

    def test_renamed_heading_or_extra_column_fails(self):
        _, errors = ss.parse("Day,Time,Venue,City,Tickets\n", LINKS + "Listen,,Hi,,oops\n")
        self.assertTrue(any("first row" in e for e in errors))
        self.assertTrue(any("past the Link column" in e for e in errors))

    def test_dump_round_trips(self):
        c = {"a": ["x"], "b": [{"k": "é"}], "c": {"d": 1}}
        self.assertEqual(json.loads(ss.dump(c)), c)


if __name__ == "__main__":
    unittest.main()
