"""'Total Amount' and 'Currency' by the currency Duffel sends.

USD is converted to JPY at a fixed 155; a JPY amount (a string in Duffel's response) becomes a
number too; any other currency is left as it is, with its own currency code."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "api" / "_lib"))

from normalizer import normalize_offers  # noqa: E402

BR = {"iata_code": "BR", "name": "EVA Air"}


def raw(amount, currency, offer_id="off_x"):
    segment = {
        "marketing_carrier": BR, "operating_carrier": BR,
        "marketing_carrier_flight_number": "101", "operating_carrier_flight_number": "101",
        "origin": {"iata_code": "KIX"}, "destination": {"iata_code": "TPE"},
        "departing_at": "2027-02-22T10:00:00", "arriving_at": "2027-02-22T12:00:00",
    }
    return {"id": offer_id, "total_amount": amount, "total_currency": currency, "owner": BR,
            "slices": [{"segments": [segment]}]}


def normalize(*offers):
    return normalize_offers({"data": {"offers": list(offers)}})


class CurrencyTest(unittest.TestCase):
    def test_jpy_string_becomes_a_number(self):
        for amount, expected in (("38766.00", 38766), ("38766", 38766), ("38766.50", 38766), ("38767.50", 38768)):
            offer = normalize(raw(amount, "JPY"))[0]
            self.assertEqual(offer["Total Amount"], expected, amount)
            self.assertIsInstance(offer["Total Amount"], int, amount)
            self.assertEqual(offer["Currency"], "JPY")

    def test_jpy_follows_the_same_rounding_as_usd(self):
        self.assertEqual(normalize(raw("100.50", "JPY"))[0]["Total Amount"], round(float("100.50")))

    def test_usd_is_still_converted_at_155(self):
        offer = normalize(raw("100.00", "USD"))[0]
        self.assertEqual((offer["Total Amount"], offer["Currency"]), (15500, "JPY"))
        self.assertIsInstance(offer["Total Amount"], int)
        self.assertEqual(normalize(raw("250.37", "USD"))[0]["Total Amount"], round(250.37 * 155))

    def test_other_currencies_are_left_as_they_are(self):
        for currency in ("EUR", "GBP", "TWD"):
            offer = normalize(raw("90.00", currency))[0]
            self.assertEqual((offer["Total Amount"], offer["Currency"]), ("90.00", currency), currency)

    def test_a_mixed_response_keeps_every_offer(self):
        offers = normalize(raw("100.00", "USD", "a"), raw("38766.00", "JPY", "b"), raw("90.00", "EUR", "c"))
        self.assertEqual([(o["Offer ID"], o["Total Amount"], o["Currency"]) for o in offers],
                         [("a", 15500, "JPY"), ("b", 38766, "JPY"), ("c", "90.00", "EUR")])


if __name__ == "__main__":
    unittest.main()
