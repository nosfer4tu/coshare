"""When and where an official-site price was checked (two optional fields per fare entry)."""
import os
import sys
import unittest
from datetime import date

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'api', '_lib'))

from real_prices import build_summary, lookup_response, validate_entry

NEW_FIELDS = ("airline_site_checked_on", "airline_site_source")
CHECKED = {"airline_site_checked_on": "2026-12-01", "airline_site_source": "Air公式サイト(手動確認)"}
TODAY = date(2026, 12, 1)


def entry(flight_number, price_jpy, **extra):
    return {
        "kind": "full_service", "airline": "Air", "flight_number": flight_number, "dep": "12:45",
        "arr": "15:00", "stops": 0, "price_jpy": price_jpy, "seller": "Seller", **extra,
    }


class PassThroughTest(unittest.TestCase):
    def pair(self, *entries):
        return build_summary(list(entries))["codeshare_pairs"][0]

    def test_each_side_carries_its_own_check_date_and_source(self):
        other = {"airline_site_checked_on": "2026-11-30", "airline_site_source": "Other公式サイト(手動確認)"}
        pair = self.pair(
            entry("AA1", 100, airline_site_price_jpy=110, **CHECKED),
            entry("BB2", 250, same_flight_as="AA1", airline_site_price_jpy=260, **other),
        )
        self.assertEqual({k: pair["cheaper"][k] for k in NEW_FIELDS}, CHECKED)
        self.assertEqual({k: pair["pricier"][k] for k in NEW_FIELDS}, other)

    def test_a_side_without_them_has_exactly_the_old_keys(self):
        pair = self.pair(
            entry("AA1", 100),
            entry("BB2", 250, same_flight_as="AA1", airline_site_price_jpy=260, **CHECKED),
        )
        self.assertEqual(
            set(pair["cheaper"]), {"airline", "flight_number", "price_jpy", "seller", "airline_site_price_jpy"})
        self.assertEqual(pair["pricier"]["airline_site_checked_on"], "2026-12-01")

    def test_valid_and_absent_fields_pass_validation(self):
        self.assertEqual(validate_entry(entry("AA1", 100)), [])
        self.assertEqual(validate_entry(entry("AA1", 100, airline_site_price_jpy=110, **CHECKED)), [])

    def test_malformed_values_are_rejected(self):
        for field, bad in (
            ("airline_site_checked_on", "2026-12-1"), ("airline_site_checked_on", "2026-02-30"),
            ("airline_site_checked_on", ""), ("airline_site_checked_on", 20261201),
            ("airline_site_source", ""), ("airline_site_source", "  "), ("airline_site_source", 1),
        ):
            errors = validate_entry(entry("AA1", 100, **{field: bad}))
            self.assertTrue(any(field in e for e in errors), f"{field}={bad!r}: {errors}")


class StoredRecordsTest(unittest.TestCase):
    def lookup(self, origin="KIX", destination="TPE", day="2027-02-22"):
        status, body = lookup_response(origin, destination, day, today=TODAY)
        self.assertEqual(status, 200)
        return body

    def test_br131_and_nh5811_official_prices_with_their_check(self):
        body = self.lookup()
        pair = next(p for p in body["summary"]["codeshare_pairs"] if p["cheaper"]["flight_number"] == "BR131")
        expected = {
            "cheaper": (40688, "Flightnetwork", 40960, "2026-12-15", "EVA Air公式サイト(手動確認)"),
            "pricier": (196807, "Kiwi.com", 206510, "2026-12-15", "ANA公式サイト(手動確認)"),
        }
        for name, values in expected.items():
            side = pair[name]
            self.assertEqual(
                (side["price_jpy"], side["seller"], side["airline_site_price_jpy"],
                 side["airline_site_checked_on"], side["airline_site_source"]), values, name)
        self.assertEqual(body["captured_on"], "2026-11-23")

    def test_only_the_hand_checked_entries_have_a_check_date_or_source(self):
        found = []
        for route in (("KIX", "TPE", "2026-12-03"), ("KIX", "TPE", "2027-02-22"), ("NRT", "BOM", "2027-02-22")):
            for item in self.lookup(*route)["entries"]:
                if any(field in item for field in NEW_FIELDS):
                    found.append((route[2], item["flight_number"]))
        self.assertEqual(sorted(found), sorted(
            [("2027-02-22", n) for n in (
                "BR131", "BR129", "BR177", "NH5811", "NH5827", "NH5833",
                "CI153", "CI157", "CI173", "JL5103", "JL5105", "JL5107", "AI8001", "NH829")]))


if __name__ == "__main__":
    unittest.main()
