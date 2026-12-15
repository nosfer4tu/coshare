import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '_lib'))
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import json
from db import get_verified_checks
from verified_checks import verified_checks_response

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        params = parse_qs(urlparse(self.path).query)
        route = params.get('route', [None])[0]
        flight_date = params.get('flightDate', [None])[0]

        # The same function as local_server.py: validation, the table rows, and notes_ja / notes_pt
        # from verified_checks_data.json (English notes when that file cannot be read).
        status, body = verified_checks_response(route, flight_date, get_verified_checks)
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(body, default=str).encode())
