"""Runs one server (the Flask app, or ONE Vercel handler file) over a list of stubbed requests.

Used by test_vercel_parity.py, which starts it as a separate process from an empty directory:

    python vercel_harness.py flask                      # cases as JSON on stdin, results on stdout
    python vercel_harness.py /abs/path/api/x/index.py

A process per handler file is how Vercel runs them: the file has to set up its own import path,
and nothing another handler imported is there to help it. `config` (which reads .env.local) and
`db` are replaced before anything can import them, `requests` is stubbed, and sockets are blocked,
so no database, credential or external API is ever touched.
"""
import contextlib
import importlib.util
import io
import json
import logging
import os
import socket
import sys
import types
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
TOKEN = "stub-duffel-token"
GOOGLE_KEY = "stub-google-key"

case = {}
log = {"calls": [], "db": []}


def _blocked(*args, **kwargs):
    raise AssertionError("a test tried to open a network connection")


def _db_call(name, *args):
    log["db"].append([name, *args])
    if case.get("db_error"):
        raise RuntimeError("could not connect to server: host db.internal.example")


def _rows():
    rows = []
    for row in case.get("rows", []):
        row = dict(row)
        for field in ("departure_date", "check_date", "flight_date"):
            if field in row:
                row[field] = date.fromisoformat(row[field])
        for field in ("recorded_at", "created_at"):
            if row.get(field):
                row[field] = datetime.fromisoformat(row[field])
        rows.append(row)
    return rows


def _stub_db():
    db = types.ModuleType("db")

    def get_cached_search(*args):
        _db_call("get_cached_search", *args)
        return {"result_json": case["cached"]} if "cached" in case else None

    def get_verified_checks(*args):
        _db_call("get_verified_checks", *args)
        return _rows()

    @contextlib.contextmanager
    def get_db():
        cursor = types.SimpleNamespace(
            execute=lambda sql, params=None: _db_call("execute", *(params or [])),
            fetchall=_rows,
        )
        yield None, cursor

    def get_cached_destinations(code):
        _db_call("get_cached_destinations", code)
        return None

    db.get_cached_search = get_cached_search
    db.get_verified_checks = get_verified_checks
    db.get_db = get_db
    db.get_cached_destinations = get_cached_destinations
    db.save_destination_cache = lambda code, activities: _db_call("save_destination_cache", code)
    db.save_search_cache = lambda *args: _db_call("save_search_cache", args[0], args[1])
    db.save_price_history_batch = lambda rows: _db_call("save_price_history_batch", len(rows))
    return db


def _stub_config():
    config = types.ModuleType("config")
    config.DUFFEL_ACCESS_TOKEN = TOKEN
    config.GOOGLE_PLACES_API_KEY = GOOGLE_KEY
    config.DATABASE_URL = None
    config.EXCHANGE_API_KEY = None
    return config


def _install_requests_stub():
    import requests

    def fake(method):
        def send(url, **kwargs):
            log["calls"].append({
                "method": method, "url": url, "params": kwargs.get("params"),
                "json": kwargs.get("json"), "timeout": kwargs.get("timeout"),
            })
            upstream = case.get("upstream")
            if upstream is None:
                raise AssertionError(f"unexpected outgoing request: {method} {url}")
            if "raise" in upstream:
                # The real messages carry the URL, and Google's URL carries the key.
                raise getattr(requests, upstream["raise"])(f"failed for url: {url}?key={GOOGLE_KEY}")
            response = requests.Response()
            response.status_code = upstream.get("status", 200)
            response.encoding = "utf-8"
            response._content = upstream["text"].encode("utf-8")
            return response
        return send

    requests.post = fake("POST")
    requests.get = fake("GET")


def _flask_client():
    sys.path.insert(0, str(ROOT))
    import local_server
    client = local_server.app.test_client()

    def send(url):
        response = client.get(url)
        return response.status_code, response.headers.get("Content-Type"), response.get_data(as_text=True)

    return send


def _handler_client(handler_file):
    spec = importlib.util.spec_from_file_location("vercel_function", handler_file)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    def send(url):
        handler = module.handler.__new__(module.handler)
        handler.path = url
        handler.wfile = io.BytesIO()
        sent = {"headers": {}}
        handler.send_response = lambda status, *a: sent.__setitem__("status", status)
        handler.send_header = lambda name, value: sent["headers"].__setitem__(name, value)
        handler.end_headers = lambda: None
        handler.do_GET()
        return sent["status"], sent["headers"].get("Content-Type"), handler.wfile.getvalue().decode("utf-8")

    return send


def main():
    target = sys.argv[1]
    sys.path = [p for p in sys.path if Path(p or ".").resolve() != Path(__file__).resolve().parent]
    cases = json.load(sys.stdin)

    socket.socket.connect = _blocked
    socket.create_connection = _blocked
    sys.modules["db"] = _stub_db()
    sys.modules["config"] = _stub_config()
    _install_requests_stub()
    captured = io.StringIO()
    logging.basicConfig(stream=captured)

    send = _flask_client() if target == "flask" else _handler_client(target)
    results = []
    for one in cases:
        case.clear()
        case.update(one)
        log["calls"], log["db"] = [], []
        os.environ["DEMO_SNAPSHOT"] = one.get("demo_snapshot", "")
        captured.seek(0)
        captured.truncate()
        try:
            status, content_type, body = send(one["url"])
            result = {"status": status, "content_type": content_type, "body": body}
        except Exception as exc:  # what Vercel would turn into FUNCTION_INVOCATION_FAILED
            result = {"status": None, "content_type": None, "body": f"CRASH {type(exc).__name__}: {exc}"}
        results.append({**result, "calls": log["calls"], "db": log["db"], "log": captured.getvalue()})
    json.dump(results, sys.stdout)


if __name__ == "__main__":
    main()
