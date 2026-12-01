"""GET /api/airline-trust: the Flask route in local_server.py and the Vercel handler."""
import importlib.util
import io
import json
import sys
import unittest
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "api" / "_lib"))
sys.path.insert(0, str(ROOT))

import airline_trust  # noqa: E402
from airline_trust import load_airline_trust  # noqa: E402

HANDLER_FILE = ROOT / "api" / "airline-trust" / "index.py"
URL = "/api/airline-trust"


class FlaskRouteTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import local_server
        cls.client = local_server.app.test_client()

    def test_returns_the_whole_document_with_28_airlines(self):
        response = self.client.get(URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.mimetype, "application/json")
        body = response.get_json()
        self.assertEqual(body, load_airline_trust())
        self.assertEqual(len(body["airlines"]), 28)
        self.assertEqual(body["checked_on"], "2026-12-01")

    def test_empty_loader_returns_an_empty_object(self):
        with mock.patch.object(airline_trust, "load_airline_trust", return_value={}):
            response = self.client.get(URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json(), {})


class VercelHandlerTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        spec = importlib.util.spec_from_file_location("airline_trust_handler", HANDLER_FILE)
        cls.module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(cls.module)

    def get(self):
        """Run do_GET without a socket. Returns (status, headers, body)."""
        handler = self.module.handler.__new__(self.module.handler)
        handler.path = URL
        handler.wfile = io.BytesIO()
        handler.send_response = mock.Mock()
        handler.send_header = mock.Mock()
        handler.end_headers = mock.Mock()
        handler.do_GET()
        status = handler.send_response.call_args.args[0]
        headers = dict(call.args for call in handler.send_header.call_args_list)
        return status, headers, json.loads(handler.wfile.getvalue())

    def test_returns_the_whole_document_with_28_airlines(self):
        status, headers, body = self.get()
        self.assertEqual(status, 200)
        self.assertEqual(headers["Content-Type"], "application/json")
        self.assertEqual(body, load_airline_trust())
        self.assertEqual(len(body["airlines"]), 28)

    def test_empty_loader_returns_an_empty_object(self):
        with mock.patch.object(self.module, "load_airline_trust", return_value={}):
            status, _, body = self.get()
        self.assertEqual((status, body), (200, {}))


if __name__ == "__main__":
    unittest.main()
