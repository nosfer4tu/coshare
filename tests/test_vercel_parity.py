"""Every /api endpoint: the Flask route (the reference) and the Vercel handler file must give the
same status and body for the same request and the same stubbed database / upstream API.

See vercel_harness.py: each handler file runs in its own process from an empty directory.
"""
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
HARNESS = Path(__file__).resolve().parent / "vercel_harness.py"
SECRETS = ("stub-duffel-token", "stub-google-key", "db.internal.example")

# The exact parameter names ResultsPage sends.
SEARCH = "?origin=KIX&destination=TPE&departureDate=2027-03-10&passengers=adult&cabinClass=economy"
SNAPSHOT_SEARCH = "?origin=KIX&destination=TPE&departureDate=2027-02-22&passengers=adult&cabinClass=economy"
MISSING_DATE = "?origin=KIX&destination=TPE"


def run(target, cases):
    with tempfile.TemporaryDirectory() as elsewhere:
        done = subprocess.run(
            [sys.executable, str(HARNESS), str(target)], input=json.dumps(cases),
            capture_output=True, text=True, cwd=elsewhere, timeout=120,
        )
    if done.returncode:
        raise AssertionError(f"harness failed for {target}:\n{done.stderr}")
    return dict(zip((c["name"] for c in cases), json.loads(done.stdout)))


def segment(carrier, number, operating=None):
    marketing = {"iata_code": carrier[0], "name": carrier[1]}
    operating = operating or carrier
    return {
        "marketing_carrier": marketing,
        "operating_carrier": {"iata_code": operating[0], "name": operating[1]},
        "marketing_carrier_flight_number": number,
        "operating_carrier_flight_number": number,
        "origin": {"iata_code": "KIX"}, "destination": {"iata_code": "TPE"},
        "departing_at": "2027-03-10T11:15:00", "arriving_at": "2027-03-10T13:30:00",
    }


def offer(offer_id, amount, seg, owner):
    return {"id": offer_id, "total_amount": amount, "total_currency": "JPY",
            "owner": {"iata_code": owner[0], "name": owner[1]}, "slices": [{"segments": [seg]}]}


EVA, ANA, HAHN, TEST = ("BR", "EVA Air"), ("NH", "ANA"), ("HR", "Hahn Air"), ("ZZ", "Duffel Airways")
DUFFEL_OK = {"text": json.dumps({"data": {"offers": [
    offer("off_eva", "30000.00", segment(EVA, "131"), EVA),
    offer("off_ana", "45000.00", segment(ANA, "5831", EVA), ANA),
    offer("off_hr", "20000.00", segment(HAHN, "1", EVA), HAHN),
    offer("off_zz", "10000.00", segment(TEST, "2"), TEST),
]}})}
CACHED = [{"Offer ID": "cached", "Total Amount": 1000, "Currency": "JPY", "is Codeshare": True,
           "Owner Airline IATA": "NH", "Operating IATA": "BR", "Departure Time": "2027-03-10T11:15:00"}]


def search_cases(base):
    def case(name, query, **extra):
        return {"name": name, "url": base + query, **extra}

    return [
        case("live", SEARCH, upstream=DUFFEL_OK),
        case("party", SEARCH.replace("passengers=adult", "passengers=adult,adult,child")
             .replace("economy", "business"), upstream=DUFFEL_OK),
        case("blank_passengers", SEARCH.replace("passengers=adult", "passengers="), upstream=DUFFEL_OK),
        case("blank_cabin", SEARCH.replace("cabinClass=economy", "cabinClass="), upstream=DUFFEL_OK),
        case("defaults", "?origin=KIX&destination=TPE&departureDate=2027-03-10", upstream=DUFFEL_OK),
        case("snake_case", "?origin=KIX&destination=TPE&departure_date=2027-03-10&cabin_class=business",
             upstream=DUFFEL_OK),
        case("cached", SEARCH, cached=CACHED),
        case("missing", MISSING_DATE),
        case("duffel_errors", SEARCH, upstream={"status": 422, "text": '{"errors": [{"code": "x"}]}'}),
        case("read_timeout", SEARCH, upstream={"raise": "ReadTimeout"}),
        case("connect_timeout", SEARCH, upstream={"raise": "ConnectTimeout"}),
        case("unreachable", SEARCH, upstream={"raise": "ConnectionError"}),
        case("not_json", SEARCH, upstream={"status": 502, "text": "<html>Bad gateway</html>"}),
        case("db_down", SEARCH, db_error=True),
        case("timeout_with_snapshot", SNAPSHOT_SEARCH, upstream={"raise": "ReadTimeout"}),
        case("demo_mode", SNAPSHOT_SEARCH, demo_snapshot="1"),
    ]


ROWS = [
    {"departure_date": "2027-01-10", "price_jpy": 30000, "recorded_at": "2026-12-01T10:00:00"},
    {"departure_date": "2027-05-02", "price_jpy": 50000, "recorded_at": "2026-12-01T10:00:00"},
]


def trend_cases(base):
    def case(name, query, **extra):
        return {"name": name, "url": base + query, **extra}

    return [
        case("rows", "?origin=KIX&destination=TPE", rows=ROWS),
        case("empty", "?origin=KIX&destination=TPE", rows=[]),
        case("missing", "?origin=KIX"),
        case("db_down", "?origin=KIX&destination=TPE", db_error=True),
    ]


PLACES_TEXT = json.dumps({"data": [{"id": "arp_kix_jp", "iata_code": "KIX", "name": "関西国際空港"}]},
                         ensure_ascii=False)


def places_cases():
    def case(name, query, **extra):
        return {"name": name, "url": "/api/places/suggestions" + query, **extra}

    return [
        case("found", "?query=osa", upstream={"text": PLACES_TEXT}),
        case("japanese", "?query=%E5%A4%A7%E9%98%AA", upstream={"text": PLACES_TEXT}),
        case("too_short", "?query=o"),
        case("absent", ""),
        case("rejected", "?query=osa", upstream={"status": 401, "text": '{"errors": [{"code": "unauthorized"}]}'}),
        case("read_timeout", "?query=osa", upstream={"raise": "ReadTimeout"}),
        case("unreachable", "?query=osa", upstream={"raise": "ConnectionError"}),
    ]


CHECK_ROW = {
    "id": 1, "route": "KIX-TPE", "check_date": "2026-10-05", "flight_date": "2026-11-11",
    "carrier_checked": "JAL", "sandbox_source": "duffel", "sandbox_price_jpy": 91682,
    "real_price_jpy": 88630, "real_source_url": "https://www.jal.co.jp/", "verdict": "match",
    "notes": "n", "created_at": "2026-10-05T12:00:00",
}


class ParityTest(unittest.TestCase):
    def assertParity(self, handler, cases):
        """Same status, content type and body from both servers, and no secret in either."""
        flask = run("flask", cases)
        vercel = run(ROOT / "api" / handler, cases)
        for name in flask:
            with self.subTest(endpoint=handler, case=name):
                expected, actual = flask[name], vercel[name]
                self.assertIsNotNone(expected["status"], expected["body"])
                self.assertIsNotNone(actual["status"], actual["body"])
                self.assertEqual(actual["status"], expected["status"], actual["body"])
                self.assertEqual(actual["content_type"], expected["content_type"])
                self.assertEqual(json.loads(actual["body"]), json.loads(expected["body"]))
                self.assertEqual(actual["calls"], expected["calls"])
                # db.get_verified_checks treats "" and None alike (no filter), so they count as equal.
                reads = [[[None if arg == "" else arg for arg in call] for call in r["db"]] for r in (actual, expected)]
                self.assertEqual(*reads)
                for secret in SECRETS:
                    self.assertNotIn(secret, expected["body"] + actual["body"])
        return {name: {**result, "json": json.loads(result["body"])} for name, result in vercel.items()}

    def assertFriendlyError(self, result, status):
        self.assertEqual(result["status"], status)
        self.assertEqual(list(result["json"]), ["error"])
        self.assertRegex(result["json"]["error"], "もう一度お試しください")

    def check_search(self, results, codeshare):
        ids = [o["Offer ID"] for o in results["live"]["json"]["data"]]
        self.assertEqual(ids, ["off_eva", "off_ana"] if codeshare else ["off_eva", "off_ana", "off_hr"])

        sent = results["party"]["calls"][0]["json"]["data"]
        self.assertEqual(sent["slices"][0]["departure_date"], "2027-03-10")
        self.assertEqual(sent["cabin_class"], "business")
        self.assertEqual([p["type"] for p in sent["passengers"]], ["adult", "adult", "child"])
        snake = results["snake_case"]["calls"][0]["json"]["data"]
        self.assertEqual((snake["slices"][0]["departure_date"], snake["cabin_class"]), ("2027-03-10", "business"))

        connect, read = results["live"]["calls"][0]["timeout"]
        self.assertLess(connect + read, 60)  # maxDuration in vercel.json

        self.assertEqual(results["cached"]["calls"], [])
        self.assertEqual(results["missing"]["status"], 400)
        self.assertEqual(results["duffel_errors"]["json"], {"data": []})
        self.assertFriendlyError(results["read_timeout"], 504)
        self.assertIn("ReadTimeout", results["read_timeout"]["log"])  # the cause reaches the server log
        self.assertFriendlyError(results["connect_timeout"], 504)
        self.assertFriendlyError(results["unreachable"], 502)
        self.assertFriendlyError(results["not_json"], 502)
        self.assertFriendlyError(results["db_down"], 500)
        for name in ("timeout_with_snapshot", "demo_mode"):
            self.assertEqual(results[name]["status"], 200)
            self.assertEqual(results[name]["json"]["data_source"], "snapshot")
        self.assertEqual((results["demo_mode"]["calls"], results["demo_mode"]["db"]), ([], []))

    def test_flights_search(self):
        results = self.assertParity("flights/search.py", search_cases("/api/flights/search"))
        self.check_search(results, codeshare=False)

    def test_codeshare_detect(self):
        results = self.assertParity("codeshare/detect.py", search_cases("/api/codeshare/detect"))
        self.check_search(results, codeshare=True)

    def test_trends_annual(self):
        results = self.assertParity("trends/annual.py", trend_cases("/api/trends/annual"))
        self.assertEqual([r["date"] for r in results["rows"]["json"]["data"]], ["2027-01-10", "2027-05-02"])
        self.assertEqual(results["empty"]["json"], {"data": []})
        self.assertEqual(results["missing"]["status"], 400)
        self.assertFriendlyError(results["db_down"], 500)

    def test_trends_recommend(self):
        results = self.assertParity("trends/recommend.py", trend_cases("/api/trends/recommend"))
        # TrendPage reads these at the top level.
        self.assertEqual(results["rows"]["json"], {
            "cheapest_month": 1, "cheapest_price": 30000,
            "most_expensive_month": 5, "most_expensive_price": 50000,
        })
        self.assertEqual(results["empty"]["json"]["reason"], "no_data")
        self.assertEqual(results["missing"]["status"], 400)
        self.assertFriendlyError(results["db_down"], 500)

    def test_places_suggestions(self):
        results = self.assertParity("places/suggestions.py", places_cases())
        self.assertEqual(results["found"]["json"], json.loads(PLACES_TEXT))
        self.assertEqual(results["japanese"]["calls"][0]["params"], {"query": "大阪"})
        connect, read = results["found"]["calls"][0]["timeout"]
        self.assertLess(connect + read, 60)
        for name in ("too_short", "absent"):
            self.assertEqual((results[name]["json"], results[name]["calls"]), ({"data": []}, []))
        self.assertEqual(results["rejected"]["status"], 401)
        self.assertFriendlyError(results["read_timeout"], 504)
        self.assertFriendlyError(results["unreachable"], 502)

    def test_verified_checks(self):
        url = "/api/verified-checks"
        results = self.assertParity("verified-checks/index.py", [
            {"name": "filtered", "url": url + "?route=KIX-TPE&flightDate=2026-11-11", "rows": [CHECK_ROW]},
            {"name": "all", "url": url, "rows": [CHECK_ROW]},
            {"name": "blank", "url": url + "?route=&flightDate=", "rows": []},
            {"name": "bad_date", "url": url + "?flightDate=nope"},
            {"name": "db_down", "url": url, "db_error": True},
        ])
        self.assertEqual(results["filtered"]["json"]["data"][0]["flight_date"], "2026-11-11")
        self.assertEqual(results["bad_date"]["status"], 400)
        self.assertEqual(results["db_down"]["status"], 500)

    def test_real_prices(self):
        url = "/api/real-prices"
        results = self.assertParity("real-prices/index.py", [
            {"name": "found", "url": url + "?origin=NRT&destination=BOM&departureDate=2027-02-22"},
            {"name": "not_found", "url": url + "?origin=NRT&destination=BOM&departureDate=2027-03-01"},
            {"name": "blank", "url": url + "?origin=NRT&destination=BOM&departureDate="},
            {"name": "bad_date", "url": url + "?origin=NRT&destination=BOM&departureDate=nope"},
        ])
        self.assertTrue(results["found"]["json"]["found"])
        self.assertFalse(results["not_found"]["json"]["found"])
        self.assertEqual((results["blank"]["status"], results["bad_date"]["status"]), (400, 400))

    def test_airline_trust(self):
        results = self.assertParity("airline-trust/index.py", [{"name": "all", "url": "/api/airline-trust"}])
        self.assertIn("airlines", results["all"]["json"])


class DestinationsHandlerTest(unittest.TestCase):
    """/api/destinations has no Flask route (and no page calls it), so only its own behaviour."""

    def test_google_timeouts_and_errors(self):
        url = "/api/destinations?destination=KIX&travel_date=2027-03-10"
        results = run(ROOT / "api" / "destinations" / "index.py", [
            {"name": "found", "url": url, "upstream": {"text": '{"results": []}'}},
            {"name": "missing", "url": "/api/destinations?destination=KIX"},
            {"name": "timeout", "url": url, "upstream": {"raise": "ReadTimeout"}},
            {"name": "unreachable", "url": url, "upstream": {"raise": "ConnectionError"}},
        ])
        self.assertEqual(json.loads(results["found"]["body"]), {"data": {"results": []}})
        connect, read = results["found"]["calls"][0]["timeout"]
        self.assertLess(connect + read, 60)
        self.assertEqual(results["missing"]["status"], 400)
        for name, status in (("timeout", 504), ("unreachable", 502)):
            with self.subTest(case=name):
                result = results[name]
                self.assertEqual(result["status"], status, result["body"])
                self.assertIn("もう一度お試しください", json.loads(result["body"])["error"])
                # The exception text holds the request URL with the key: never printed or returned.
                for secret in SECRETS:
                    self.assertNotIn(secret, result["body"] + result["log"])


if __name__ == "__main__":
    unittest.main()
