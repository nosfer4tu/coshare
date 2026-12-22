import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', '_lib'))
from http.server import BaseHTTPRequestHandler
from api_routes import places_suggestions, serve

class handler(BaseHTTPRequestHandler):
    def do_GET(self):
        serve(self, places_suggestions)
