"""GET /api/real-prices: the Flask route in local_server.py and the Vercel handler.

Both call lookup_response, so the optional `note_en` / `note_pt` fields of an entry must come out of
both of them the same way: present when the data file has them, absent (and no error) when it does not.
The handler is loaded from its file and run through do_GET without a socket.
"""
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "api" / "_lib"))
sys.path.insert(0, str(ROOT))

import real_prices  # noqa: E402

HANDLER_FILE = ROOT / "api" / "real-prices" / "index.py"
URL = "/api/real-prices"
NRT_BOM = "?origin=NRT&destination=BOM&departureDate=2027-02-22"
KIX_TPE_OLD = "?origin=KIX&destination=TPE&departureDate=2026-12-03"


def entry_by_number(body, flight_number):
    return next(e for e in body["entries"] if e.get("flight_number") == flight_number)


def temp_data_file(directory, mutate):
    """A copy of the real data file with `mutate(routes)` applied; returns its path."""
    with open(real_prices.DATA_FILE, encoding="utf-8") as f:
        data = json.load(f)
    mutate(data["routes"])
    path = Path(directory) / "real_prices.json"
    path.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    return path


class FlaskRouteTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import local_server
        cls.client = local_server.app.test_client()

    def test_the_outlier_note_arrives_in_three_languages(self):
        response = self.client.get(URL + NRT_BOM)
        self.assertEqual(response.status_code, 200)
        nh829 = entry_by_number(response.get_json(), "NH829")
        self.assertIn("スクレイパー", nh829["note"])
        self.assertIn("scraper", nh829["note_en"])
        self.assertIn("scraper", nh829["note_pt"])

    def test_the_other_note_arrives_in_three_languages(self):
        body = self.client.get(URL + KIX_TPE_OLD).get_json()
        nh5833 = entry_by_number(body, "NH5833")
        self.assertEqual((nh5833["note"], nh5833["note_en"], nh5833["note_pt"]),
                         ("販売元は1社のみ", "Only 1 seller", "Apenas 1 vendedor"))

    def test_the_body_is_what_lookup_response_returns(self):
        status, expected = real_prices.lookup_response("NRT", "BOM", "2027-02-22")
        response = self.client.get(URL + NRT_BOM)
        self.assertEqual((response.status_code, response.get_json()), (status, expected))

    def test_an_entry_without_translations_stays_as_it_was(self):
        body = self.client.get(URL + NRT_BOM).get_json()
        ai8001 = entry_by_number(body, "AI8001")
        self.assertNotIn("note", ai8001)
        self.assertNotIn("note_en", ai8001)
        self.assertNotIn("note_pt", ai8001)


class VercelHandlerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location("real_prices_handler", HANDLER_FILE)
        cls.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.module)
        import local_server
        cls.client = local_server.app.test_client()

    def get(self, query):
        """Run do_GET without a socket. Returns (status, headers, body)."""
        handler = self.module.handler.__new__(self.module.handler)
        handler.path = URL + query
        handler.wfile = io.BytesIO()
        handler.send_response = mock.Mock()
        handler.send_header = mock.Mock()
        handler.end_headers = mock.Mock()
        handler.do_GET()
        status = handler.send_response.call_args.args[0]
        headers = dict(call.args for call in handler.send_header.call_args_list)
        return status, headers, json.loads(handler.wfile.getvalue())

    def test_the_handler_file_exists(self):
        self.assertTrue(HANDLER_FILE.is_file())

    def test_the_outlier_note_arrives_in_three_languages(self):
        status, headers, body = self.get(NRT_BOM)
        self.assertEqual(status, 200)
        self.assertEqual(headers["Content-Type"], "application/json")
        nh829 = entry_by_number(body, "NH829")
        self.assertIn("スクレイパー", nh829["note"])
        self.assertIn("scraper", nh829["note_en"])
        self.assertIn("scraper", nh829["note_pt"])

    def test_the_other_note_arrives_in_three_languages(self):
        _, _, body = self.get(KIX_TPE_OLD)
        nh5833 = entry_by_number(body, "NH5833")
        self.assertEqual((nh5833["note"], nh5833["note_en"], nh5833["note_pt"]),
                         ("販売元は1社のみ", "Only 1 seller", "Apenas 1 vendedor"))

    def test_handler_and_flask_route_answer_identically(self):
        for query in (NRT_BOM, KIX_TPE_OLD, "?origin=KIX&destination=TPE&departureDate=2027-02-22",
                      "?origin=XXX&destination=YYY&departureDate=2027-02-22",
                      "?origin=NRT&destination=BOM&departureDate=not-a-date", "?origin=NRT"):
            with self.subTest(query=query):
                status, _, body = self.get(query)
                response = self.client.get(URL + query)
                self.assertEqual((status, body), (response.status_code, response.get_json()))

    def test_a_missing_translation_falls_back_without_an_error(self):
        def drop_translations(routes):
            for route in routes:
                for entry in route["entries"]:
                    entry.pop("note_en", None)
                    entry.pop("note_pt", None)

        with tempfile.TemporaryDirectory() as directory:
            path = temp_data_file(directory, drop_translations)

            def lookup(origin, destination, departure_date):
                return real_prices.lookup_response(origin, destination, departure_date, path=path)

            with mock.patch.object(self.module, "lookup_response", side_effect=lookup):
                status, _, body = self.get(NRT_BOM)
        self.assertEqual(status, 200)
        nh829 = entry_by_number(body, "NH829")
        self.assertIn("スクレイパー", nh829["note"])
        self.assertNotIn("note_en", nh829)
        self.assertNotIn("note_pt", nh829)

    def test_a_malformed_translation_is_an_error_like_any_other_field(self):
        def break_note_en(routes):
            for route in routes:
                for entry in route["entries"]:
                    if entry.get("flight_number") == "NH829":
                        entry["note_en"] = 5

        with tempfile.TemporaryDirectory() as directory:
            path = temp_data_file(directory, break_note_en)

            def lookup(origin, destination, departure_date):
                return real_prices.lookup_response(origin, destination, departure_date, path=path)

            with mock.patch.object(self.module, "lookup_response", side_effect=lookup):
                status, _, body = self.get(NRT_BOM)
        self.assertEqual(status, 500)
        self.assertIn("error", body)


if __name__ == "__main__":
    unittest.main()
