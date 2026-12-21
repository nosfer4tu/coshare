"""English and Portuguese versions of the real-price notes (`note_en`, `note_pt`).

`note` is the Japanese original. The translations are optional siblings in the same entry of
api/_lib/real_prices.json. The outlier note holds numbers that change on every price freeze, so the
number test below fails loudly when only the Japanese note was updated.
"""
import json
import re
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "api" / "_lib"))
sys.path.insert(0, str(ROOT))

from real_prices import (  # noqa: E402
    DATA_FILE,
    NOTE_TRANSLATION_FIELDS,
    validate_entry,
    validate_route,
)

DIGITS = re.compile(r"\d+")
URL = re.compile(r"https?://[^\s)」”’]+")
JAPANESE = re.compile(r"[぀-ヿ一-鿿]")


def digit_runs(text):
    """Every run of digits, in order and with repeats: 103,759 and 30% give ['103', '759', '30']."""
    return DIGITS.findall(text)


def urls(text):
    return URL.findall(text)


def mismatches(original, translation):
    """What differs between the Japanese note and a translation: an empty list means they agree."""
    problems = []
    if digit_runs(original) != digit_runs(translation):
        problems.append(f"numbers: ja {digit_runs(original)} vs translation {digit_runs(translation)}")
    if urls(original) != urls(translation):
        problems.append(f"urls: ja {urls(original)} vs translation {urls(translation)}")
    return problems


def data_entries():
    with open(DATA_FILE, encoding="utf-8") as f:
        routes = json.load(f)["routes"]
    return [(route, entry) for route in routes for entry in route["entries"]]


def make_entry(**extra):
    entry = {
        "kind": "full_service", "airline": "ANA", "marketing_code": "NH", "flight_number": "NH829",
        "dep": "11:15", "arr": "18:35", "stops": 0, "price_jpy": 299980, "seller": "ANA公式サイト",
        "note": "販売元は1社のみ",
    }
    entry.update(extra)
    return entry


class NoteTranslationValidationTest(unittest.TestCase):
    def assertInvalid(self, entry, fragment):
        errors = validate_entry(entry)
        self.assertTrue(any(fragment in e for e in errors), f"expected '{fragment}' in {errors}")

    def test_an_entry_with_only_the_japanese_note_is_valid(self):
        self.assertEqual(validate_entry(make_entry()), [])

    def test_an_entry_without_any_note_is_valid(self):
        entry = make_entry()
        del entry["note"]
        self.assertEqual(validate_entry(entry), [])

    def test_translations_are_accepted(self):
        self.assertEqual(validate_entry(make_entry(note_en="Only 1 seller", note_pt="Apenas 1 vendedor")), [])
        self.assertEqual(validate_entry(make_entry(note_en="Only 1 seller")), [])
        self.assertEqual(validate_entry(make_entry(note_pt="Apenas 1 vendedor")), [])

    def test_a_translation_must_be_a_non_empty_string(self):
        for field in NOTE_TRANSLATION_FIELDS:
            for bad in (5, ["x"], {"a": 1}, True, "", "   "):
                with self.subTest(field=field, bad=bad):
                    self.assertInvalid(make_entry(**{field: bad}), f"{field} must be a non-empty string when present")

    def test_a_translation_needs_the_japanese_note(self):
        for field in NOTE_TRANSLATION_FIELDS:
            entry = make_entry(**{field: "Only 1 seller"})
            del entry["note"]
            with self.subTest(field=field):
                self.assertInvalid(entry, f"{field} needs a note")

    def test_a_malformed_translation_rejects_the_route_like_any_other_field(self):
        route = {
            "origin": "NRT", "destination": "BOM", "flight_date": "2027-02-22", "captured_on": "2026-12-15",
            "source": "Skyscanner(手動確認)", "cabin": "economy", "passengers": 1, "trip": "one-way",
            "entries": [make_entry(note_en=5)],
        }
        errors = validate_route(route)
        self.assertTrue(any("note_en must be a non-empty string when present" in e for e in errors), errors)


class DataFileTranslationTest(unittest.TestCase):
    def test_every_entry_is_valid(self):
        for route, entry in data_entries():
            with self.subTest(flight=entry.get("flight_number"), date=route["flight_date"]):
                self.assertEqual(validate_entry(entry), [])

    def test_the_file_holds_notes_to_check(self):
        self.assertGreaterEqual(len([e for _, e in data_entries() if e.get("note")]), 2)

    def test_every_note_has_an_english_and_a_portuguese_version(self):
        for route, entry in data_entries():
            if not entry.get("note"):
                continue
            for field in NOTE_TRANSLATION_FIELDS:
                with self.subTest(flight=entry["flight_number"], date=route["flight_date"], field=field):
                    value = entry.get(field)
                    self.assertIsInstance(value, str)
                    self.assertTrue(value.strip(), f"{field} is empty")
                    self.assertNotEqual(value, entry["note"], f"{field} is a copy of the Japanese note")

    def test_the_original_is_japanese_and_the_translations_are_not(self):
        for route, entry in data_entries():
            if not entry.get("note"):
                continue
            with self.subTest(flight=entry["flight_number"], date=route["flight_date"]):
                self.assertRegex(entry["note"], JAPANESE)
                for field in NOTE_TRANSLATION_FIELDS:
                    self.assertNotRegex(entry[field], JAPANESE, field)

    def test_digit_sequences_and_urls_equal_the_japanese_note(self):
        """Fails when only one of the three notes was edited, e.g. after a price freeze."""
        for route, entry in data_entries():
            for field in NOTE_TRANSLATION_FIELDS:
                if not entry.get(field):
                    continue
                with self.subTest(flight=entry["flight_number"], date=route["flight_date"], field=field):
                    problems = mismatches(entry["note"], entry[field])
                    self.assertEqual(problems, [], f"{field} is stale: update it with the Japanese note")

    def test_the_outlier_note_carries_its_figures_in_all_three_languages(self):
        entry = next(e for _, e in data_entries() if e.get("flight_number") == "NH829")
        for field in ("note", "note_en", "note_pt"):
            with self.subTest(field=field):
                self.assertEqual(digit_runs(entry[field]), ["103", "759", "30"])


class StaleTranslationIsCaughtTest(unittest.TestCase):
    """The checker itself: a translation that drifted from the Japanese note must be reported."""

    def setUp(self):
        self.entry = next(e for _, e in data_entries() if e.get("flight_number") == "NH829")

    def test_matching_notes_pass(self):
        for field in NOTE_TRANSLATION_FIELDS:
            self.assertEqual(mismatches(self.entry["note"], self.entry[field]), [])

    def test_a_changed_price_in_the_japanese_note_is_reported(self):
        newer = self.entry["note"].replace("103,759", "98,120")
        for field in NOTE_TRANSLATION_FIELDS:
            self.assertNotEqual(mismatches(newer, self.entry[field]), [], field)

    def test_a_changed_percentage_is_reported(self):
        newer = self.entry["note"].replace("30%", "40%")
        for field in NOTE_TRANSLATION_FIELDS:
            self.assertNotEqual(mismatches(newer, self.entry[field]), [], field)

    def test_a_changed_price_in_the_translation_is_reported(self):
        for field in NOTE_TRANSLATION_FIELDS:
            stale = self.entry[field].replace("103,759", "103,760")
            self.assertNotEqual(mismatches(self.entry["note"], stale), [], field)

    def test_a_dropped_or_extra_number_is_reported(self):
        self.assertNotEqual(mismatches("A 30% B", "A B"), [])
        self.assertNotEqual(mismatches("A B", "A 30% B"), [])
        self.assertNotEqual(mismatches("1 and 2", "2 and 1"), [])

    def test_a_url_that_differs_is_reported(self):
        self.assertNotEqual(mismatches("See https://a.example/x", "See https://a.example/y"), [])
        self.assertEqual(mismatches("See https://a.example/x", "Veja https://a.example/x"), [])


if __name__ == "__main__":
    unittest.main()
