import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '_lib'))
from http.server import BaseHTTPRequestHandler
import json
from airline_trust import load_airline_trust

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        # The whole document (it is small); {} when the data file is missing or invalid.
        body = load_airline_trust()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())
