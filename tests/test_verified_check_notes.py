"""The Japanese and Portuguese notes of the verification page (notes_ja / notes_pt).

The English `notes` field is the original; the translations are optional siblings that live only in
api/_lib/verified_checks_data.json and are attached to the API rows at read time.
"""
import copy
import json
import re
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "api" / "_lib"))
sys.path.insert(0, str(ROOT))

from verified_checks import (  # noqa: E402
    DATA_FILE,
    TRANSLATED_NOTE_FIELDS,
    attach_note_translations,
    load_check_records,
    validate_check,
)
import seed_verified_checks  # noqa: E402
from test_verified_checks import make_record  # noqa: E402

# Numbers, times, dates, percentages, flight numbers and fare amounts: a digit run, joined to the next
# digit run by . , : / - (so 91,682 / 12:57-13:14 / 2026-10-05 / +4.1% are one token each).
NUMBER_TOKEN = re.compile(r"[+\-−]?\d+(?:[.,:/\-]\d+)*%?")
URL = re.compile(r"https?://[^\s)」”’]+")
JAPANESE = re.compile(r"[぀-ヿ一-鿿]")


# The one documented exception to the strict number check. A Japanese date puts the month in the
# number ("8月", "11月23日", "12月1日"), where the English note spells it ("August", "Nov 23", "Dec 1").
# So the Iberia ja note holds the month digits 8, 11 and 12 that the English note has no digit for.
# The allowance is exact: this record, this field, these digits. The note may not hold fewer or
# more, every digit of the English note must still be there, and every other note stays strict.
EXTRA_DIGITS_ALLOWED = {
    ("NRT-GRU", "Iberia", "notes_ja"): {"8", "11", "12"},
}


def number_tokens(text):
    return set(NUMBER_TOKEN.findall(text))


def urls(text):
    return set(URL.findall(text))


def data_checks():
    with open(DATA_FILE, encoding="utf-8") as f:
        return json.load(f)["checks"]


class TranslatedNoteValidationTest(unittest.TestCase):
    def assertInvalid(self, record, fragment):
        errors = validate_check(record)
        self.assertTrue(any(fragment in e for e in errors), f"expected '{fragment}' in {errors}")

    def test_records_with_only_the_english_note_are_still_valid(self):
        self.assertEqual(validate_check(make_record(notes="English only")), [])
        self.assertEqual(validate_check(make_record(notes=None)), [])

    def test_translations_are_accepted(self):
        self.assertEqual(validate_check(make_record(notes="Hello", notes_ja="こんにちは", notes_pt="Olá")), [])
        self.assertEqual(validate_check(make_record(notes="Hello", notes_ja=None, notes_pt=None)), [])

    def test_translation_must_be_a_string_or_null(self):
        for field in TRANSLATED_NOTE_FIELDS:
            for bad in (5, ["x"], {"a": 1}, True):
                with self.subTest(field=field, bad=bad):
                    self.assertInvalid(make_record(notes="Hello", **{field: bad}), f"{field} must be a string or null")

    def test_translation_needs_the_english_note(self):
        for field in TRANSLATED_NOTE_FIELDS:
            for notes in (None, "", "  "):
                with self.subTest(field=field, notes=notes):
                    self.assertInvalid(make_record(notes=notes, **{field: "訳"}), f"{field} needs a non-empty notes")

    def test_not_comparable_translation_must_not_imply_a_verdict(self):
        base = dict(verdict="not_comparable", sandbox_price_jpy=None, real_price_jpy=None, notes="Not compared")
        cases = {
            "notes_ja": ("価格は一致していた", "ほぼ同額", "照合済みです"),
            "notes_pt": ("Os preços são iguais", "O preço confere", "Há divergência", "Mesmo preço"),
        }
        for field, texts in cases.items():
            for text in texts:
                with self.subTest(field=field, text=text):
                    self.assertInvalid(make_record(**base, **{field: text}), f"{field} for 'not_comparable'")

    def test_portuguese_check_date_word_is_not_a_verdict(self):
        # 'conferência' (the date of the check) contains 'confere' but is not the verdict word.
        record = make_record(verdict="not_comparable", sandbox_price_jpy=None, real_price_jpy=None,
                             notes="Check date inferred", notes_pt="Data da conferência inferida do relógio")
        self.assertEqual(validate_check(record), [])

    def test_the_english_note_is_checked_as_before(self):
        self.assertInvalid(make_record(verdict="not_comparable", sandbox_price_jpy=None, real_price_jpy=None,
                                       notes="Prices match"), "notes for 'not_comparable'")


class DataFileTranslationTest(unittest.TestCase):
    def test_every_record_is_valid(self):
        for record in data_checks():
            with self.subTest(route=record.get("route"), carrier=record.get("carrier_checked")):
                self.assertEqual(validate_check(record), [])

    def test_every_row_with_a_note_has_ja_and_pt(self):
        rows = [c for c in data_checks() if c.get("notes")]
        self.assertGreaterEqual(len(rows), 5)
        for record in rows:
            for field in TRANSLATED_NOTE_FIELDS:
                with self.subTest(carrier=record["carrier_checked"], field=field):
                    value = record.get(field)
                    self.assertIsInstance(value, str)
                    self.assertTrue(value.strip(), f"{field} is empty")
                    self.assertNotEqual(value, record["notes"], f"{field} is a copy of the English note")

    def test_ja_is_japanese_and_pt_is_not(self):
        for record in data_checks():
            if not record.get("notes"):
                continue
            with self.subTest(carrier=record["carrier_checked"]):
                self.assertRegex(record["notes_ja"], JAPANESE)
                self.assertNotRegex(record["notes_pt"], JAPANESE)

    def test_numbers_match_the_english_note(self):
        for record in data_checks():
            english = number_tokens(record.get("notes") or "")
            for field in TRANSLATED_NOTE_FIELDS:
                if not record.get(field):
                    continue
                with self.subTest(carrier=record["carrier_checked"], field=field):
                    found = number_tokens(record[field])
                    allowed = EXTRA_DIGITS_ALLOWED.get((record["route"], record["carrier_checked"], field), set())
                    self.assertEqual(found - allowed, english,
                                     f"only in English: {sorted(english - found)}; only in {field}: {sorted(found - english - allowed)}")
                    self.assertEqual(found & allowed, allowed, f"the allowed digits {sorted(allowed)} must all appear")

    def test_the_month_digit_allowance_is_one_note_and_only_month_digits(self):
        self.assertEqual(list(EXTRA_DIGITS_ALLOWED), [("NRT-GRU", "Iberia", "notes_ja")])
        record = next(c for c in data_checks() if c.get("carrier_checked") == "Iberia")
        english, japanese = number_tokens(record["notes"]), number_tokens(record["notes_ja"])
        self.assertEqual(japanese - english, {"8", "11", "12"})
        self.assertEqual(english - japanese, set())
        # Without the allowance the same note fails the strict comparison (so it is really needed).
        self.assertNotEqual(japanese, english)
        # The pt note of that row, and the other rows' ja notes, are strict.
        self.assertEqual(number_tokens(record["notes_pt"]), english)

    def test_urls_match_the_english_note(self):
        for record in data_checks():
            english = urls(record.get("notes") or "")
            for field in TRANSLATED_NOTE_FIELDS:
                if record.get(field):
                    with self.subTest(carrier=record["carrier_checked"], field=field):
                        self.assertEqual(urls(record[field]), english)

    def test_number_tokens_catch_a_changed_number(self):
        english = "JPY 91,682 against 88,630 at 12:45 (+3.4%) on 2026-10-05"
        self.assertEqual(number_tokens(english), {"91,682", "88,630", "12:45", "+3.4%", "2026-10-05"})
        self.assertNotEqual(number_tokens(english.replace("91,682", "91,628")), number_tokens(english))
        self.assertNotEqual(number_tokens(english.replace("+3.4%", "3.4%")), number_tokens(english))
        self.assertNotEqual(number_tokens(english.replace("12:45", "12:54")), number_tokens(english))

    def test_quoted_text_stays_quoted(self):
        # 'displayed fare, seats left' is a quotation in the English note.
        row = next(c for c in data_checks() if "'displayed fare, seats left'" in (c.get("notes") or ""))
        self.assertRegex(row["notes_ja"], r"「[^」]+」")
        self.assertRegex(row["notes_pt"], r"“[^”]+”")

    def test_the_seed_script_still_inserts_only_table_columns(self):
        for field in TRANSLATED_NOTE_FIELDS:
            self.assertNotIn(field, seed_verified_checks.INSERT_FIELDS)


def table_row(**overrides):
    row = {
        "id": 1,
        "route": "KIX-TPE",
        "check_date": "2026-10-05",
        "flight_date": "2026-11-11",
        "carrier_checked": "JAL",
        "sandbox_source": "duffel",
        "sandbox_price_jpy": 91682,
        "real_price_jpy": 88630,
        "real_source_url": "https://www.jal.co.jp",
        "verdict": "match",
        "notes": "English note",
    }
    row.update(overrides)
    return row


def record_for(row, **overrides):
    record = {k: v for k, v in row.items() if k not in ("id", "created_at")}
    record.update({"notes_ja": "日本語のメモ", "notes_pt": "Nota em português"})
    record.update(overrides)
    return record


class AttachNoteTranslationsTest(unittest.TestCase):
    def test_translations_are_added_to_the_matching_row(self):
        row = table_row()
        [result] = attach_note_translations([row], [record_for(row)])
        self.assertEqual(result["notes_ja"], "日本語のメモ")
        self.assertEqual(result["notes_pt"], "Nota em português")
        self.assertEqual(result["notes"], "English note")

    def test_date_objects_from_the_table_match_iso_strings(self):
        from datetime import date
        row = table_row(check_date=date(2026, 10, 5), flight_date=date(2026, 11, 11))
        record = record_for(table_row())
        [result] = attach_note_translations([row], [record])
        self.assertEqual(result["notes_ja"], "日本語のメモ")
        self.assertEqual(result["flight_date"], date(2026, 11, 11))  # the row's own values stay

    def test_the_input_rows_are_not_changed(self):
        row = table_row()
        before = copy.deepcopy(row)
        attach_note_translations([row], [record_for(row)])
        self.assertEqual(row, before)

    def test_no_other_key_is_added(self):
        row = table_row()
        [result] = attach_note_translations([row], [record_for(row)])
        self.assertEqual(set(result) - set(row), {"notes_ja", "notes_pt"})

    def test_a_row_without_a_record_is_returned_as_it_was(self):
        row = table_row()
        other = record_for(table_row(carrier_checked="China Airlines"))
        [result] = attach_note_translations([row], [other])
        self.assertEqual(result, row)
        self.assertNotIn("notes_ja", result)

    def test_an_edited_english_note_in_the_table_gets_no_translation(self):
        # The file's translation belongs to the older English text.
        row = table_row(notes="English note, edited in the table")
        [result] = attach_note_translations([row], [record_for(table_row())])
        self.assertEqual(result, row)

    def test_one_language_alone_is_attached(self):
        row = table_row()
        [result] = attach_note_translations([row], [record_for(row, notes_pt=None)])
        self.assertIn("notes_ja", result)
        self.assertNotIn("notes_pt", result)

    def test_blank_translations_are_not_attached(self):
        row = table_row()
        [result] = attach_note_translations([row], [record_for(row, notes_ja="  ", notes_pt="")])
        self.assertEqual(result, row)

    def test_example_and_invalid_records_are_ignored(self):
        row = table_row()
        example = record_for(row, example=True)
        invalid = record_for(row, notes_ja=5)
        for record in (example, invalid):
            with self.subTest(record=record):
                [result] = attach_note_translations([row], [record])
                self.assertEqual(result, row)

    def test_odd_input_does_not_break(self):
        row = table_row()
        self.assertEqual(attach_note_translations([row], None), [row])
        self.assertEqual(attach_note_translations([row], ["x", None, 3]), [row])
        self.assertEqual(attach_note_translations([], [record_for(row)]), [])

    def test_the_real_file_translates_its_own_rows(self):
        records = [c for c in data_checks() if not c.get("example")]
        rows = [table_row(**{k: r[k] for k in ("route", "check_date", "flight_date", "carrier_checked",
                                               "sandbox_source", "notes")}, id=i) for i, r in enumerate(records)]
        result = attach_note_translations(rows, data_checks())
        for row, record in zip(result, records):
            self.assertEqual(row["notes_ja"], record["notes_ja"])
            self.assertEqual(row["notes_pt"], record["notes_pt"])


class LoadCheckRecordsTest(unittest.TestCase):
    def test_reads_the_checks_list(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "data.json"
            path.write_text(json.dumps({"checks": [{"route": "AAA-BBB"}]}), encoding="utf-8")
            self.assertEqual(load_check_records(path), [{"route": "AAA-BBB"}])

    def test_a_missing_or_broken_file_gives_no_records(self):
        with tempfile.TemporaryDirectory() as tmp:
            broken = Path(tmp) / "broken.json"
            broken.write_text("{not json", encoding="utf-8")
            wrong = Path(tmp) / "wrong.json"
            wrong.write_text(json.dumps({"checks": "nope"}), encoding="utf-8")
            listy = Path(tmp) / "listy.json"
            listy.write_text(json.dumps([1, 2]), encoding="utf-8")
            with self.assertLogs("verified_checks", level="WARNING") as logged:
                self.assertEqual(load_check_records(Path(tmp) / "missing.json"), [])
                self.assertEqual(load_check_records(broken), [])
                self.assertEqual(load_check_records(listy), [])
            self.assertEqual(len(logged.records), 3)
            self.assertEqual(load_check_records(wrong), [])  # a readable file with a bad list: no warning needed


if __name__ == "__main__":
    unittest.main()
