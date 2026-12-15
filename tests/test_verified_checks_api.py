"""GET /api/verified-checks: the Vercel handler (api/verified-checks/index.py) and the Flask route.

Both call verified_checks_response, so the production handler returns notes_ja / notes_pt the same
way local_server.py does, and falls back to English notes (status 200) when the JSON cannot be read.
The handler is loaded from its file and run through do_GET; `db` is stubbed, so no database is used.
"""
import importlib.util
import io
import json
import os
import sys
import tempfile
import types
import unittest
from datetime import date, datetime
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "api" / "_lib"))
sys.path.insert(0, str(ROOT))

import airline_trust  # noqa: E402
import real_prices  # noqa: E402
import verified_checks  # noqa: E402

HANDLER_FILE = ROOT / "api" / "verified-checks" / "index.py"
URL = "/api/verified-checks"


def file_checks():
    return [c for c in verified_checks.load_check_records() if not c.get("example")]


def table_rows():
    """What db.get_verified_checks returns: the seed records as table rows (date objects, a timestamp)."""
    rows = []
    for index, record in enumerate(file_checks(), start=1):
        row = {k: v for k, v in record.items() if k not in ("notes_ja", "notes_pt")}
        row.update(id=index, check_date=date.fromisoformat(record["check_date"]),
                   flight_date=date.fromisoformat(record["flight_date"]),
                   created_at=datetime(2026, 12, 1, 9, 30, 0))
        rows.append(row)
    return rows


def stub_db(fetch):
    module = types.ModuleType("db")
    module.get_verified_checks = fetch
    return module


class VercelHandlerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location("verified_checks_handler", HANDLER_FILE)
        cls.module = importlib.util.module_from_spec(spec)
        with mock.patch.dict(sys.modules, {"db": stub_db(lambda route, flight_date: [])}):
            spec.loader.exec_module(cls.module)

    def get(self, query="", fetch=None):
        """Run do_GET without a socket. Returns (status, headers, body, fetch mock)."""
        fetch = fetch or mock.Mock(return_value=table_rows())
        handler = self.module.handler.__new__(self.module.handler)
        handler.path = URL + query
        handler.wfile = io.BytesIO()
        handler.send_response = mock.Mock()
        handler.send_header = mock.Mock()
        handler.end_headers = mock.Mock()
        with mock.patch.object(self.module, "get_verified_checks", fetch):
            handler.do_GET()
        status = handler.send_response.call_args.args[0]
        headers = dict(call.args for call in handler.send_header.call_args_list)
        return status, headers, json.loads(handler.wfile.getvalue()), fetch

    def test_the_handler_file_exists(self):
        self.assertTrue(HANDLER_FILE.is_file())

    def test_returns_notes_ja_and_notes_pt_for_every_row(self):
        status, headers, body, _ = self.get()
        self.assertEqual(status, 200)
        self.assertEqual(headers["Content-Type"], "application/json")
        records = file_checks()
        self.assertEqual(len(body["data"]), len(records))
        for row, record in zip(body["data"], records):
            self.assertEqual(row["notes_ja"], record["notes_ja"])
            self.assertEqual(row["notes_pt"], record["notes_pt"])
            self.assertEqual(row["notes"], record["notes"])  # the English note is untouched

    def test_dates_and_timestamps_are_serialised(self):
        _, _, body, _ = self.get()
        row = body["data"][0]
        self.assertEqual(row["flight_date"], file_checks()[0]["flight_date"])
        self.assertEqual(row["check_date"], file_checks()[0]["check_date"])
        self.assertEqual(row["created_at"], "2026-12-01 09:30:00")

    def test_passes_the_query_to_the_table_read(self):
        _, _, _, fetch = self.get("?route=KIX-TPE&flightDate=2026-11-11")
        fetch.assert_called_once_with("KIX-TPE", "2026-11-11")
        _, _, _, fetch = self.get()
        fetch.assert_called_once_with(None, None)

    def test_a_bad_flight_date_is_a_400_without_a_table_read(self):
        status, _, body, fetch = self.get("?flightDate=11-11-2026")
        self.assertEqual(status, 400)
        self.assertIn("flightDate", body["error"])
        fetch.assert_not_called()

    def test_a_failing_table_read_is_a_500_with_a_json_error(self):
        status, headers, body, _ = self.get(fetch=mock.Mock(side_effect=RuntimeError("db down")))
        self.assertEqual(status, 500)
        self.assertEqual(headers["Content-Type"], "application/json")
        self.assertEqual(body, {"error": "照合記録の取得に失敗しました"})

    def test_an_empty_table_is_an_empty_list(self):
        status, _, body, _ = self.get(fetch=mock.Mock(return_value=[]))
        self.assertEqual((status, body), (200, {"data": []}))

    def assertEnglishOnly(self, status, body, records):
        self.assertEqual(status, 200)
        self.assertEqual(len(body["data"]), len(records))
        for row, record in zip(body["data"], records):
            self.assertNotIn("notes_ja", row)
            self.assertNotIn("notes_pt", row)
            self.assertEqual(row["notes"], record["notes"])

    def test_a_missing_data_file_falls_back_to_english_notes_with_status_200(self):
        records, fetch = file_checks(), mock.Mock(return_value=table_rows())  # read before the file is hidden
        with tempfile.TemporaryDirectory() as tmp, \
                mock.patch.object(verified_checks, "DATA_FILE", Path(tmp) / "gone.json"), \
                self.assertLogs("verified_checks", level="WARNING"):
            status, _, body, _ = self.get(fetch=fetch)
        self.assertEnglishOnly(status, body, records)

    def test_an_unreadable_data_file_falls_back_to_english_notes_with_status_200(self):
        records, fetch = file_checks(), mock.Mock(return_value=table_rows())
        with tempfile.TemporaryDirectory() as tmp:
            broken = Path(tmp) / "broken.json"
            broken.write_text("{not json", encoding="utf-8")
            with mock.patch.object(verified_checks, "DATA_FILE", broken), \
                    self.assertLogs("verified_checks", level="WARNING"):
                status, _, body, _ = self.get(fetch=fetch)
        self.assertEnglishOnly(status, body, records)

    def test_a_failure_while_attaching_falls_back_to_english_notes_with_status_200(self):
        with mock.patch.object(verified_checks, "attach_note_translations", side_effect=RuntimeError("boom")), \
                self.assertLogs("verified_checks", level="WARNING"):
            status, _, body, _ = self.get()
        self.assertEnglishOnly(status, body, file_checks())

    def test_finds_the_data_file_from_any_working_directory(self):
        # Vercel's cwd is the project root, not api/verified-checks/.
        previous = os.getcwd()
        with tempfile.TemporaryDirectory() as tmp:
            os.chdir(tmp)
            try:
                status, _, body, _ = self.get()
            finally:
                os.chdir(previous)
        self.assertEqual(status, 200)
        self.assertTrue(all(row.get("notes_ja") and row.get("notes_pt") for row in body["data"]))

    def test_a_table_row_edited_in_neon_stays_english(self):
        rows = table_rows()
        rows[0]["notes"] = rows[0]["notes"] + " (edited)"
        _, _, body, _ = self.get(fetch=mock.Mock(return_value=rows))
        self.assertNotIn("notes_ja", body["data"][0])
        self.assertIn("notes_ja", body["data"][1])


class BundlingTest(unittest.TestCase):
    """The data file ships with the functions like the other data files: next to its loader in api/_lib."""

    def test_the_data_file_sits_with_the_other_bundled_data_files(self):
        data_file = verified_checks.DATA_FILE
        self.assertTrue(data_file.is_file(), data_file)
        self.assertEqual(data_file.parent, real_prices.DATA_FILE.parent)
        self.assertEqual(data_file.parent, airline_trust.DATA_FILE.parent)
        self.assertEqual(data_file.parent, ROOT / "api" / "_lib")

    def test_vercel_json_does_not_exclude_it(self):
        config = json.loads((ROOT / "vercel.json").read_text(encoding="utf-8"))
        excluded = json.dumps(config.get("functions", {}))
        self.assertNotIn("excludeFiles", excluded)
        self.assertNotIn("verified_checks_data", excluded)

    def test_the_seed_script_reads_the_same_file(self):
        import seed_verified_checks
        self.assertEqual(seed_verified_checks.DATA_FILE, verified_checks.DATA_FILE)


class FlaskRouteTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import local_server
        cls.client = local_server.app.test_client()

    def get(self, query="", fetch=None):
        fetch = fetch or mock.Mock(return_value=table_rows())
        with mock.patch.dict(sys.modules, {"db": stub_db(fetch)}):
            response = self.client.get(URL + query)
        return response, fetch

    def test_returns_notes_ja_and_notes_pt(self):
        response, _ = self.get()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, "application/json")
        for row, record in zip(response.get_json()["data"], file_checks()):
            self.assertEqual(row["notes_ja"], record["notes_ja"])
            self.assertEqual(row["notes_pt"], record["notes_pt"])

    def test_bad_date_and_failing_read(self):
        response, fetch = self.get("?flightDate=nope")
        self.assertEqual(response.status_code, 400)
        fetch.assert_not_called()
        response, _ = self.get(fetch=mock.Mock(side_effect=RuntimeError("db down")))
        self.assertEqual(response.status_code, 500)

    def test_a_missing_data_file_gives_english_notes_with_status_200(self):
        fetch = mock.Mock(return_value=table_rows())  # read before the file is hidden
        with tempfile.TemporaryDirectory() as tmp, \
                mock.patch.object(verified_checks, "DATA_FILE", Path(tmp) / "gone.json"), \
                self.assertLogs("verified_checks", level="WARNING"):
            response, _ = self.get(fetch=fetch)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.get_json()["data"]), 5)
        self.assertTrue(all("notes_ja" not in row for row in response.get_json()["data"]))

    def test_the_flask_route_and_the_vercel_handler_return_the_same_body(self):
        response, _ = self.get("?route=KIX-TPE")
        spec = importlib.util.spec_from_file_location("verified_checks_handler_parity", HANDLER_FILE)
        module = importlib.util.module_from_spec(spec)
        with mock.patch.dict(sys.modules, {"db": stub_db(lambda route, flight_date: table_rows())}):
            spec.loader.exec_module(module)
        handler = module.handler.__new__(module.handler)
        handler.path = URL + "?route=KIX-TPE"
        handler.wfile = io.BytesIO()
        handler.send_response = handler.send_header = handler.end_headers = mock.Mock()
        handler.do_GET()
        self.assertEqual(response.get_json(), json.loads(handler.wfile.getvalue()))


if __name__ == "__main__":
    unittest.main()
