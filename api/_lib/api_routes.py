"""The search, trend and airport-suggestion routes, written once.

local_server.py (Flask) and the Vercel handlers in api/<area>/ both call these, so the two cannot
drift apart. A route takes the query parameters (anything with .get) and returns (status, JSON text).

A failure returns {"error": <plain Japanese sentence>}: 504 when an outside service did not answer
in time, 502 when it could not be reached or answered garbage, 500 for anything else. The frontend
shows its own message for any non-200 status; the exception goes to the server log only.
"""
import json
import logging
from functools import wraps
from urllib.parse import parse_qs, urlparse

import requests

logger = logging.getLogger(__name__)

# (connect, read) seconds. The search timeout is in duffel_service.
PLACES_TIMEOUT = (3, 7)

TIMEOUT_MESSAGE = "応答に時間がかかっています。しばらくしてからもう一度お試しください。"
UPSTREAM_MESSAGE = "外部サービスに接続できませんでした。しばらくしてからもう一度お試しください。"
FAILURE_MESSAGE = "エラーが発生しました。しばらくしてからもう一度お試しください。"


def _json(body, status=200, **dumps_options):
    return status, json.dumps(body, **dumps_options)


def _route(function):
    def failed(status, message):
        logger.exception("%s failed (%d)", function.__name__, status)  # only inside an except block
        return _json({"error": message}, status)

    @wraps(function)
    def guarded(params):
        try:
            return function(params)
        except requests.Timeout:  # before RequestException: ConnectTimeout is both
            return failed(504, TIMEOUT_MESSAGE)
        except requests.RequestException:
            return failed(502, UPSTREAM_MESSAGE)
        except Exception:
            return failed(500, FAILURE_MESSAGE)
    return guarded


def _search(params, filter_offers):
    from search_service import search_payload

    origin = params.get('origin')
    destination = params.get('destination')
    # The frontend sends camelCase; snake_case is accepted too.
    departure_date = params.get('departureDate', params.get('departure_date'))
    cabin_class = params.get('cabinClass', params.get('cabin_class', 'economy'))
    passengers = params.get('passengers', 'adult').split(',')

    if not origin or not destination or not departure_date:
        return _json({"error": "必須項目が不足しています"}, 400)

    # The cache holds the full list; the mode filter runs here, on every request. A saved demo
    # snapshot goes through the same filter (see snapshot_service).
    return _json(search_payload(origin, destination, departure_date, passengers, cabin_class, filter_offers))


@_route
def flights_search(params):
    return _search(params, None)


@_route
def codeshare_detect(params):
    from codeshare_service import filter_codeshare_offers

    return _search(params, filter_codeshare_offers)


@_route
def trends_annual(params):
    from trend_service import get_annual_price_trend

    origin = params.get('origin')
    destination = params.get('destination')
    if not origin or not destination:
        return _json({"error": "originとdestinationは必須項目です"}, 400)

    return _json({"data": get_annual_price_trend(f"{origin}-{destination}")}, default=str)


@_route
def trends_recommend(params):
    from trend_service import get_price_recommendation

    origin = params.get('origin')
    destination = params.get('destination')
    if not origin or not destination:
        return _json({"error": "必須項目が不足しています"}, 400)

    # Not wrapped in "data": TrendPage reads the fields at the top level.
    return _json(get_price_recommendation(f"{origin}-{destination}"), default=str)


@_route
def places_suggestions(params):
    query = params.get('query', '')
    if len(query) < 2:
        return _json({"data": []})

    from config import DUFFEL_ACCESS_TOKEN

    response = requests.get(
        "https://api.duffel.com/places/suggestions",
        params={"query": query},
        headers={
            "Authorization": f"Bearer {DUFFEL_ACCESS_TOKEN}",
            "Duffel-Version": "v2",
            "Accept": "application/json",
        },
        timeout=PLACES_TIMEOUT,
    )
    # Duffel's own body and status, unchanged.
    return response.status_code, response.text


def serve(handler, route):
    """Answer a Vercel BaseHTTPRequestHandler GET with `route`."""
    # keep_blank_values: "passengers=" reaches the route as "", as it does through Flask.
    query = parse_qs(urlparse(handler.path).query, keep_blank_values=True)
    status, body = route({name: values[0] for name, values in query.items()})
    handler.send_response(status)
    handler.send_header('Content-Type', 'application/json')
    handler.end_headers()
    handler.wfile.write(body.encode())
