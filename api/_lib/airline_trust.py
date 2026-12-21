"""Hand-collected airline trust facts (alliance, IOSA registry, AirlineRatings): loader.

Pure stdlib (json, logging, pathlib, datetime, functools), no DB and no network, so the tests
can import it without credentials. The data lives in airline_trust.json next to this file.

Read by: GET /api/airline-trust (local_server.py and api/airline-trust/index.py), which feeds the
frontend hook useAirlineTrust, then buildTrustView and AirlineTrustBlock.

Rules:
- Trust facts belong to the OPERATING carrier, never the marketing carrier.
- Connecting offers and unknown carriers get no block.
- Restart Flask after editing airline_trust.json: the loader caches the file per process.

A key that is absent means "unknown". "alliance": null is a collected fact (on none of the three
member lists), so an invalid value is dropped, never replaced by null.
"""
import json
import logging
import re
from datetime import date
from functools import lru_cache
from pathlib import Path

logger = logging.getLogger(__name__)

# Absolute path from __file__: Vercel's cwd is the project root, not this directory.
DATA_FILE = Path(__file__).resolve().parent / "airline_trust.json"

SCHEMA_VERSION = 1
ALLIANCES = ("star", "skyteam", "oneworld", None)

_ISO_DATE = re.compile(r"\d{4}-\d{2}-\d{2}")


def _is_int(value):
    return isinstance(value, int) and not isinstance(value, bool)


def _is_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _is_iso_date(value):
    if not isinstance(value, str) or not _ISO_DATE.fullmatch(value):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def _today():
    """The loader's current date (the server's local date). Tests patch it."""
    return date.today()


def _checked_on_errors(value):
    if not _is_iso_date(value):
        return ["checked_on must be an ISO date"]
    if date.fromisoformat(value) > _today():
        return ["checked_on must not be in the future"]
    return []


def _alliance_errors(value):
    return [] if value in ALLIANCES else ['must be "star", "skyteam", "oneworld" or null']


def _iosa_errors(value):
    if not isinstance(value, dict):
        return ["must be an object"]
    status = value.get("status")
    if status not in ("registered", "not_found"):
        return ['status must be "registered" or "not_found"']
    errors = []
    if status == "registered" and not _is_iso_date(value.get("expires")):
        errors.append("expires must be an ISO date")
    if "checked_on" in value:
        errors += _checked_on_errors(value["checked_on"])
    return errors


def _airlineratings_errors(value):
    if not isinstance(value, dict):
        return ["must be an object"]
    errors = []
    safety, product, url = value.get("safety"), value.get("product"), value.get("url")
    if not (_is_int(safety) and 1 <= safety <= 7):
        errors.append("safety must be an integer from 1 to 7")
    if not isinstance(value.get("safety_plus"), bool):
        errors.append("safety_plus must be true or false")
    if not (_is_number(product) and 0 <= product <= 7):
        errors.append("product must be a number from 0 to 7")
    if not (isinstance(url, str) and url.startswith("https://")):
        errors.append("url must start with https://")
    return errors


_FIELD_VALIDATORS = {
    "alliance": _alliance_errors,
    "iosa": _iosa_errors,
    "airlineratings": _airlineratings_errors,
}


def _clean_airline(code, entry):
    """The entry without its invalid fields (each logged), or None if it is not an object."""
    if not isinstance(entry, dict):
        logger.warning("Airline trust entry %s dropped: it must be an object", code)
        return None
    cleaned = dict(entry)
    for field, validator in _FIELD_VALIDATORS.items():
        if field not in cleaned:
            continue
        errors = validator(cleaned[field])
        if errors:
            logger.warning("Airline trust %s.%s dropped: %s", code, field, "; ".join(errors))
            del cleaned[field]
    return cleaned


def _file_errors(data):
    """Errors that make the whole file unusable."""
    if not isinstance(data, dict):
        return ["the file must hold an object"]
    errors = []
    version = data.get("schema_version")
    if not (_is_int(version) and version == SCHEMA_VERSION):
        errors.append(f"schema_version must be {SCHEMA_VERSION}")
    if not _is_iso_date(data.get("checked_on")):
        errors.append("checked_on must be an ISO date")
    if not isinstance(data.get("airlines"), dict):
        errors.append("airlines must be an object")
    return errors


@lru_cache(maxsize=None)
def load_airline_trust():
    """The validated file content, or {} when the file is missing or invalid (logged, never raised).

    Read once per process. The same object is returned on every call: treat it as read-only.
    """
    try:
        with open(DATA_FILE, encoding="utf-8") as f:
            data = json.load(f)
    except (OSError, ValueError) as exc:
        logger.warning("Airline trust file %s could not be read: %s", DATA_FILE.name, exc)
        return {}
    errors = _file_errors(data)
    if errors:
        logger.warning("Airline trust file %s is invalid: %s", DATA_FILE.name, "; ".join(errors))
        return {}
    cleaned = {code: _clean_airline(code, entry) for code, entry in data["airlines"].items()}
    return {**data, "airlines": {code: entry for code, entry in cleaned.items() if entry is not None}}


def get_airline_trust(code):
    """The entry for an IATA airline code (case-insensitive), or None when there is none."""
    if not isinstance(code, str):
        return None
    return load_airline_trust().get("airlines", {}).get(code.upper())
