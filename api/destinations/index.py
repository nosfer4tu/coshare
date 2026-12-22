import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '_lib'))
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import json
import logging
import requests
from api_routes import FAILURE_MESSAGE, TIMEOUT_MESSAGE, UPSTREAM_MESSAGE
from recommendation_service import get_recommendation

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        params = parse_qs(urlparse(self.path).query)
        destination = params.get('destination', [None])[0]
        travel_date = params.get('travel_date', [None])[0]
        
        if not destination or not travel_date:
            self.send_response(400)
            self.send_header('Content-Type', 'application/json')
            self.end_headers()
            self.wfile.write(json.dumps({"error": "destinationとtravel_dateは必須項目です。"}).encode())
            return
        
        try:
            status, body = 200, {"data": get_recommendation(destination, travel_date)}
        except Exception as exc:
            if isinstance(exc, requests.Timeout):
                status, message = 504, TIMEOUT_MESSAGE
            elif isinstance(exc, requests.RequestException):
                status, message = 502, UPSTREAM_MESSAGE
            else:
                status, message = 500, FAILURE_MESSAGE
            # Type only: a requests error message holds the request URL, which carries the Google key.
            logging.getLogger(__name__).error("destinations failed (%d): %s", status, type(exc).__name__)
            body = {"error": message}
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())