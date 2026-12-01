"""The official-site price on each side of a codeshare pair (an additive field)."""
import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'api', '_lib'))

from real_prices import build_summary


def entry(flight_number, price_jpy, **extra):
    return {
        "kind": "full_service", "airline": "Air", "flight_number": flight_number, "dep": "12:45",
        "arr": "15:00", "stops": 0, "price_jpy": price_jpy, "seller": "Seller", **extra,
    }


class PairSitePriceTest(unittest.TestCase):
    def pair(self, *entries):
        return build_summary(list(entries))["codeshare_pairs"][0]

    def test_each_side_carries_its_own_site_price(self):
        pair = self.pair(
            entry("BB2", 250, same_flight_as="AA1", airline_site_price_jpy=260),
            entry("AA1", 100, airline_site_price_jpy=110),
        )
        self.assertEqual(pair["cheaper"]["airline_site_price_jpy"], 110)
        self.assertEqual(pair["pricier"]["airline_site_price_jpy"], 260)

    def test_a_side_without_one_has_null(self):
        pair = self.pair(entry("AA1", 100), entry("BB2", 250, same_flight_as="AA1", airline_site_price_jpy=260))
        self.assertIsNone(pair["cheaper"]["airline_site_price_jpy"])
        self.assertEqual(pair["pricier"]["airline_site_price_jpy"], 260)

    def test_existing_side_fields_are_unchanged(self):
        side = self.pair(entry("AA1", 100), entry("BB2", 250, same_flight_as="AA1"))["cheaper"]
        self.assertEqual(
            {k: v for k, v in side.items() if k != "airline_site_price_jpy"},
            {"airline": "Air", "flight_number": "AA1", "price_jpy": 100, "seller": "Seller"},
        )


if __name__ == "__main__":
    unittest.main()
