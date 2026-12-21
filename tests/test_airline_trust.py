"""Airline trust data: the loader, its validator and the real hand-collected file.

Fixtures are small and synthetic; the real file is checked for shape and coverage.
"""
import json
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "api" / "_lib"))

import airline_trust  # noqa: E402
from airline_trust import get_airline_trust, load_airline_trust  # noqa: E402

ALL_CODES = {
    "6E", "AI", "AK", "BR", "CA", "CI", "CX", "EY", "GK", "HX", "IT", "JL", "JX", "KE",
    "MH", "MM", "MU", "NH", "NX", "OZ", "PR", "SQ", "TG", "TK", "VJ", "VN", "VZ", "W2",
}
CHECKED_CODES = {"AI", "BR", "CI", "CX", "JL", "JX", "MM", "NH"}
LOGGER = "airline_trust"


def airline(**overrides):
    entry = {
        "name_en": "Test Air",
        "alliance": "star",
        "iosa": {"status": "registered", "expires": "2027-01-16"},
        "airlineratings": {
            "safety": 7, "safety_plus": True, "product": 3.5,
            "url": "https://www.airlineratings.com/airlines/test-air",
        },
    }
    entry.update(overrides)
    return entry


def document(**overrides):
    data = {"schema_version": 1, "checked_on": "2026-12-01", "airlines": {"AA": airline()}}
    data.update(overrides)
    return data


class DataFileTestCase(unittest.TestCase):
    """Clears the loader cache around each test, so no test sees another one's data."""

    def setUp(self):
        load_airline_trust.cache_clear()
        self.addCleanup(load_airline_trust.cache_clear)


class TempFileTestCase(DataFileTestCase):
    """The loader points at a file in a temp directory for the duration of a test."""

    def setUp(self):
        super().setUp()
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "airline_trust.json"
        patcher = mock.patch.object(airline_trust, "DATA_FILE", self.path)
        patcher.start()
        self.addCleanup(patcher.stop)

    def write(self, data):
        text = data if isinstance(data, str) else json.dumps(data)
        self.path.write_text(text, encoding="utf-8")


class RealFileTest(DataFileTestCase):
    def test_loads_without_warnings(self):
        with mock.patch.object(airline_trust.logger, "warning") as warning:
            data = load_airline_trust()
        warning.assert_not_called()
        self.assertEqual(data["schema_version"], 1)
        self.assertEqual(data["checked_on"], "2026-12-01")

    def test_validation_drops_nothing(self):
        raw = json.loads(airline_trust.DATA_FILE.read_text(encoding="utf-8"))
        self.assertEqual(load_airline_trust(), raw)

    def test_all_28_codes_present(self):
        self.assertEqual(len(ALL_CODES), 28)
        self.assertEqual(set(load_airline_trust()["airlines"]), ALL_CODES)

    def test_only_the_checked_airlines_have_iosa_and_ratings(self):
        airlines = load_airline_trust()["airlines"]
        for key in ("iosa", "airlineratings"):
            self.assertEqual({code for code, entry in airlines.items() if key in entry}, CHECKED_CODES, key)

    def test_iosa_status_is_registered_except_peach(self):
        airlines = load_airline_trust()["airlines"]
        self.assertEqual(airlines["MM"]["iosa"], {"status": "not_found"})
        for code in CHECKED_CODES - {"MM"}:
            self.assertEqual(airlines[code]["iosa"]["status"], "registered", code)

    def test_passenger_ratings_are_not_stored(self):
        for code, entry in load_airline_trust()["airlines"].items():
            self.assertLessEqual(set(entry), {"name_en", "alliance", "iosa", "airlineratings"}, code)
            self.assertLessEqual(
                set(entry.get("airlineratings", {})), {"safety", "safety_plus", "product", "url"}, code
            )


class LookupTest(DataFileTestCase):
    def test_known_code(self):
        self.assertEqual(get_airline_trust("BR")["name_en"], "EVA Air")

    def test_lookup_is_case_insensitive(self):
        for code in ("br", "Br", "bR"):
            self.assertEqual(get_airline_trust(code), get_airline_trust("BR"), code)
        self.assertEqual(get_airline_trust("6e")["name_en"], "IndiGo")

    def test_unknown_code_returns_none(self):
        for code in ("XX", "", "BR1", None):
            self.assertIsNone(get_airline_trust(code), repr(code))

    def test_null_alliance_is_kept_as_none(self):
        entry = get_airline_trust("6E")
        self.assertIn("alliance", entry)
        self.assertIsNone(entry["alliance"])


class MissingOrInvalidFileTest(TempFileTestCase):
    def assert_no_data(self):
        with self.assertLogs(LOGGER, level="WARNING"):
            self.assertEqual(load_airline_trust(), {})
        self.assertIsNone(get_airline_trust("AA"))

    def test_missing_file(self):
        self.assert_no_data()

    def test_malformed_json(self):
        self.write("{not json")
        self.assert_no_data()

    def test_not_utf8(self):
        self.path.write_bytes(b"\xff\xfe\x00")
        self.assert_no_data()

    def test_top_level_not_an_object(self):
        self.write([document()])
        self.assert_no_data()

    def test_wrong_schema_version(self):
        for version in (2, "1", True, None):
            load_airline_trust.cache_clear()
            self.write(document(schema_version=version))
            self.assert_no_data()

    def test_bad_checked_on(self):
        for value in ("2026-13-01", "20261201", "yesterday", 20261201, None):
            load_airline_trust.cache_clear()
            self.write(document(checked_on=value))
            self.assert_no_data()

    def test_airlines_not_an_object(self):
        for value in ([], "AA", None):
            load_airline_trust.cache_clear()
            self.write(document(airlines=value))
            self.assert_no_data()


class CacheTest(TempFileTestCase):
    def test_file_is_read_once(self):
        self.write(document())
        first = load_airline_trust()
        self.path.unlink()
        self.assertIs(load_airline_trust(), first)
        self.assertIsNotNone(get_airline_trust("AA"))


class BadEntryTest(TempFileTestCase):
    def load_entry(self, entry):
        """Load AA = entry beside a good BB; expect a warning and an untouched BB."""
        load_airline_trust.cache_clear()
        self.write(document(airlines={"AA": entry, "BB": airline()}))
        with self.assertLogs(LOGGER, level="WARNING") as logs:
            airlines = load_airline_trust()["airlines"]
        self.assertIn("AA", "\n".join(logs.output))
        self.assertEqual(airlines["BB"], airline())
        return airlines.get("AA")

    def assert_only_dropped(self, key, bad_value):
        expected = airline()
        del expected[key]
        self.assertEqual(self.load_entry(airline(**{key: bad_value})), expected, repr(bad_value))

    def test_valid_values_are_kept(self):
        airlines = {
            "AA": airline(alliance=None, iosa={"status": "not_found"}),
            "BB": airline(alliance="skyteam"),
            "CC": airline(alliance="oneworld", airlineratings={
                "safety": 1, "safety_plus": False, "product": 0, "url": "https://example.com"}),
            "DD": {"name_en": "Unknown Air", "alliance": None},
        }
        self.write(document(airlines=airlines))
        with mock.patch.object(airline_trust.logger, "warning") as warning:
            self.assertEqual(load_airline_trust()["airlines"], airlines)
        warning.assert_not_called()

    def test_bad_alliance_is_dropped_not_turned_into_null(self):
        for value in ("Star Alliance", "", False, ["star"]):
            self.assert_only_dropped("alliance", value)

    def test_bad_iosa_is_dropped(self):
        for value in (
            None,
            "registered",
            {},
            {"status": "expired"},
            {"status": "registered"},
            {"status": "registered", "expires": "2027-02-30"},
            {"status": "registered", "expires": 2027},
        ):
            self.assert_only_dropped("iosa", value)

    def iosa_checked(self, checked_on, status="registered"):
        iosa = {"status": status, "checked_on": checked_on}
        if status == "registered":
            iosa["expires"] = "2027-01-16"
        return iosa

    def test_valid_or_missing_iosa_checked_on_is_kept(self):
        airlines = {
            "AA": airline(iosa=self.iosa_checked("2026-12-01")),
            "BB": airline(iosa=self.iosa_checked("2026-12-21")),  # today is not in the future
            "CC": airline(iosa=self.iosa_checked("2026-12-21", status="not_found")),
            "DD": airline(),  # no checked_on
        }
        self.write(document(airlines=airlines))
        with mock.patch.object(airline_trust, "_today", return_value=date(2026, 12, 21)):
            with mock.patch.object(airline_trust.logger, "warning") as warning:
                self.assertEqual(load_airline_trust()["airlines"], airlines)
        warning.assert_not_called()

    def test_bad_iosa_checked_on_drops_iosa(self):
        values = (
            "2026-13-01", "2026-02-30", "20261201", "2026/12/01", "yesterday", "",  # malformed
            20261201, True, None, ["2026-12-01"],  # wrong type
            "2026-12-22", "2999-01-01",  # later than today
        )
        with mock.patch.object(airline_trust, "_today", return_value=date(2026, 12, 21)):
            for status in ("registered", "not_found"):
                for value in values:
                    self.assert_only_dropped("iosa", self.iosa_checked(value, status))

    def test_iosa_checked_on_is_compared_with_the_current_date_by_default(self):
        self.assert_only_dropped("iosa", self.iosa_checked("2999-01-01"))

    def test_bad_airlineratings_is_dropped(self):
        good = airline()["airlineratings"]
        bad_fields = {
            "safety": (0, 8, 6.5, 7.0, "7", True, None),
            "safety_plus": (1, "false", None),
            "product": (-0.5, 7.5, "6", True, None, float("nan")),
            "url": ("http://www.airlineratings.com", "www.airlineratings.com", "", None),
        }
        for field, values in bad_fields.items():
            for value in values:
                self.assert_only_dropped("airlineratings", {**good, field: value})
            missing = {k: v for k, v in good.items() if k != field}
            self.assert_only_dropped("airlineratings", missing)
        for value in (None, [], "7"):
            self.assert_only_dropped("airlineratings", value)

    def test_several_bad_fields_leave_the_rest(self):
        entry = self.load_entry(airline(iosa={"status": "?"}, airlineratings={}))
        self.assertEqual(entry, {"name_en": "Test Air", "alliance": "star"})

    def test_entry_that_is_not_an_object_is_dropped(self):
        for value in (None, "EVA Air", []):
            self.assertIsNone(self.load_entry(value), repr(value))


if __name__ == "__main__":
    unittest.main()
