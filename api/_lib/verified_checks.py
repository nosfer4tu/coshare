"""Validation for manual ground-truth price checks (the `verified_checks` table).

Pure functions only: no DB, no network, so the seed script and the unit tests can
import this without credentials.
"""
import json
import logging
import re
from datetime import date
from pathlib import Path

logger = logging.getLogger(__name__)

ALLOWED_SANDBOX_SOURCES = {"duffel", "flightlabs"}
ALLOWED_VERDICTS = {"match", "mismatch", "not_comparable"}

# 'match' means abs(sandbox - real) / real <= MATCH_TOLERANCE. The frontend mirrors this
# in frontend/src/utils/verifiedChecks.js (MATCH_TOLERANCE_PERCENT); change both together.
MATCH_TOLERANCE = 0.05

ROUTE_PATTERN = re.compile(r"^[A-Z]{3}-[A-Z]{3}$")
ISO_DATE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}$")

# A 'not_comparable' row says the itinerary could not be matched, so its note must not
# claim the prices agreed or differed. Heuristic substring check, case-insensitive.
VERDICT_IMPLYING_PHRASES = (
    "一致", "相違", "差異", "同額", "同じ価格", "照合済",
    "mismatch", "identical", "same price", "prices match", "verified", "within 5",
)

# Portuguese words that would say the prices agreed or differed. Whole words only: 'conferência'
# (the date of the check) must stay allowed.
VERDICT_IMPLYING_PT = re.compile(
    r"\b(confere|conferem|diverge|divergem|divergência|divergencia|mesmo preço|mesmos preços|preços (?:são )?iguais)\b",
    re.IGNORECASE,
)

REQUIRED_FIELDS = (
    "route", "check_date", "flight_date", "carrier_checked",
    "sandbox_source", "real_source_url", "verdict",
)

# `notes` is the English note. `notes_ja` / `notes_pt` are optional translations of it, kept in
# verified_checks_data.json only (the table has no such columns; see attach_note_translations).
TRANSLATED_NOTE_FIELDS = ("notes_ja", "notes_pt")

# The fields that identify one check: the seed script's duplicate key.
CHECK_KEY_FIELDS = ("route", "flight_date", "carrier_checked", "sandbox_source", "check_date")

# Next to this module, like real_prices.json and airline_trust.json, so it ships with the Vercel
# functions the same way. Absolute from __file__: Vercel's cwd is the project root, not this directory.
DATA_FILE = Path(__file__).resolve().parent / "verified_checks_data.json"


def _is_int(value):
    return isinstance(value, int) and not isinstance(value, bool)


def _is_iso_date(value):
    if not isinstance(value, str) or not ISO_DATE_PATTERN.match(value):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def price_difference_ratio(sandbox_price, real_price):
    """abs(sandbox - real) / real. The caller guarantees real_price > 0."""
    return abs(sandbox_price - real_price) / real_price


def validate_check(record):
    """Return a list of error strings for one check record; an empty list means valid."""
    if not isinstance(record, dict):
        return ["record must be an object"]

    errors = []
    for field in REQUIRED_FIELDS:
        if record.get(field) in (None, ""):
            errors.append(f"{field} is required")

    route = record.get("route")
    if route not in (None, "") and not (isinstance(route, str) and ROUTE_PATTERN.match(route)):
        errors.append("route must match AAA-AAA (uppercase IATA codes)")

    for field in ("check_date", "flight_date"):
        value = record.get(field)
        if value not in (None, "") and not _is_iso_date(value):
            errors.append(f"{field} must be an ISO date (YYYY-MM-DD)")

    carrier = record.get("carrier_checked")
    if carrier not in (None, ""):
        if not isinstance(carrier, str) or not carrier.strip():
            errors.append("carrier_checked must be a non-empty string")
        elif len(carrier) > 100:
            errors.append("carrier_checked must be at most 100 characters")

    source = record.get("sandbox_source")
    if source not in (None, "") and source not in ALLOWED_SANDBOX_SOURCES:
        errors.append(f"sandbox_source must be one of {sorted(ALLOWED_SANDBOX_SOURCES)}")

    url = record.get("real_source_url")
    if url not in (None, ""):
        if not isinstance(url, str) or not url.startswith("https://"):
            errors.append("real_source_url must start with https://")
        elif len(url) > 255:
            errors.append("real_source_url must be at most 255 characters")

    notes = record.get("notes")
    if notes is not None and not isinstance(notes, str):
        errors.append("notes must be a string or null")

    for field in TRANSLATED_NOTE_FIELDS:
        translated = record.get(field)
        if translated is None:
            continue
        if not isinstance(translated, str):
            errors.append(f"{field} must be a string or null")
        elif translated.strip() and not (isinstance(notes, str) and notes.strip()):
            errors.append(f"{field} needs a non-empty notes (the English note)")

    verdict = record.get("verdict")
    if verdict not in (None, "") and verdict not in ALLOWED_VERDICTS:
        errors.append(f"verdict must be one of {sorted(ALLOWED_VERDICTS)}")

    sandbox_price = record.get("sandbox_price_jpy")
    real_price = record.get("real_price_jpy")

    if verdict in ("match", "mismatch"):
        prices_ok = True
        for field, value in (("sandbox_price_jpy", sandbox_price), ("real_price_jpy", real_price)):
            if not _is_int(value) or value <= 0:
                errors.append(f"{field} must be a positive integer for verdict '{verdict}'")
                prices_ok = False
        if prices_ok:
            within = price_difference_ratio(sandbox_price, real_price) <= MATCH_TOLERANCE
            if verdict == "match" and not within:
                errors.append(f"verdict 'match' requires a difference of at most {MATCH_TOLERANCE:.0%}")
            if verdict == "mismatch" and within:
                errors.append(f"verdict 'mismatch' requires a difference above {MATCH_TOLERANCE:.0%}")
    elif verdict == "not_comparable":
        # Prices may be null or 0 (nothing to compare); any other value must be a positive integer.
        for field, value in (("sandbox_price_jpy", sandbox_price), ("real_price_jpy", real_price)):
            if value is not None and (not _is_int(value) or value < 0):
                errors.append(f"{field} must be null, 0 or a positive integer for verdict 'not_comparable'")
        for field in ("notes",) + TRANSLATED_NOTE_FIELDS:
            text = record.get(field)
            if isinstance(text, str):
                lowered = text.lower()
                if any(phrase in lowered for phrase in VERDICT_IMPLYING_PHRASES) or VERDICT_IMPLYING_PT.search(text):
                    errors.append(f"{field} for 'not_comparable' must not imply a verdict (match/mismatch)")
    else:
        # Unknown or missing verdict is already reported; still reject malformed prices.
        for field, value in (("sandbox_price_jpy", sandbox_price), ("real_price_jpy", real_price)):
            if value is not None and (not _is_int(value) or value < 0):
                errors.append(f"{field} must be a non-negative integer or null")

    return errors


def load_check_records(path=None):
    """The 'checks' list of verified_checks_data.json, re-read on every call (no restart after an edit).

    A missing or unreadable file logs a warning and gives []: the translations are optional, so the
    API must keep working without them. `path` defaults to DATA_FILE, looked up at call time.
    """
    path = DATA_FILE if path is None else path
    try:
        with open(path, encoding="utf-8") as f:
            checks = json.load(f).get("checks", [])
    except (OSError, ValueError, AttributeError) as error:
        logger.warning("verified_checks: cannot read %s (%s); notes stay English", path, error)
        return []
    return checks if isinstance(checks, list) else []


def _check_key(record):
    # Table rows carry date objects, the file ISO strings: compare as text.
    return tuple(str(record.get(field)) for field in CHECK_KEY_FIELDS)


def attach_note_translations(rows, records):
    """Add notes_ja / notes_pt from the data file to the table rows they belong to.

    The `verified_checks` table has no translation columns (adding them is DDL, which is reviewed
    by hand), so the translations live in the file next to the English note the seed script wrote.
    A row gets them only when (1) a valid, non-example record has the same check key and (2) the
    record's English `notes` equals the row's `notes`. If someone edited the English note in the
    table, the file's translation describes older text, so the row is left English. Rows are never
    changed in place and no key other than notes_ja / notes_pt is added.
    """
    by_key = {}
    for record in records or []:
        if not isinstance(record, dict) or record.get("example") is True:
            continue
        if validate_check(record):
            continue
        by_key[_check_key(record)] = record

    result = []
    for row in rows:
        record = by_key.get(_check_key(row))
        if record is not None and record.get("notes") == row.get("notes"):
            extra = {
                field: record[field]
                for field in TRANSLATED_NOTE_FIELDS
                if isinstance(record.get(field), str) and record[field].strip()
            }
            if extra:
                row = {**row, **extra}
        result.append(row)
    return result


def verified_checks_response(route, flight_date, fetch):
    """(status, body) of GET /api/verified-checks, for local_server.py and api/verified-checks/index.py.

    `fetch(route, flight_date)` returns the table rows (db.get_verified_checks); it is passed in so
    this module stays free of the database. Both servers call this one function, so they cannot
    drift apart. The translations are optional: if they cannot be read or attached, the rows go out
    with their English notes and the status is still 200.
    """
    if flight_date:
        try:
            date.fromisoformat(flight_date)
        except ValueError:
            return 400, {"error": "flightDateはYYYY-MM-DD形式で指定してください"}

    try:
        rows = fetch(route, flight_date)
    except Exception:
        return 500, {"error": "照合記録の取得に失敗しました"}

    try:
        rows = attach_note_translations(rows, load_check_records())
    except Exception:
        logger.warning("verified_checks: cannot attach note translations; notes stay English", exc_info=True)
    return 200, {"data": rows}
