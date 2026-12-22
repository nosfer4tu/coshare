from flask import Flask, request, Response
import sys
import os
import json

sys.path.insert(0, os.path.join(os.path.dirname(__file__), 'api', '_lib'))

import api_routes

app = Flask(__name__)

def respond(route):
    status, body = route(request.args)
    return Response(body, status=status, mimetype='application/json')

# Search, trends and suggestions: api/_lib/api_routes.py, shared with the Vercel handlers.
@app.route('/api/flights/search')
def flights_search():
    return respond(api_routes.flights_search)

@app.route('/api/codeshare/detect')
def codeshare_detect():
    return respond(api_routes.codeshare_detect)

@app.route('/api/trends/annual')
def trends_annual():
    return respond(api_routes.trends_annual)

@app.route('/api/trends/recommend')
def trends_recommend():
    return respond(api_routes.trends_recommend)

@app.route('/api/verified-checks')
def verified_checks():
    from db import get_verified_checks
    from verified_checks import verified_checks_response

    # Shared with api/verified-checks/index.py: the same validation, the same notes_ja / notes_pt
    # attached from verified_checks_data.json (see attach_note_translations).
    status, body = verified_checks_response(
        request.args.get('route'), request.args.get('flightDate'), get_verified_checks)
    return Response(json.dumps(body, default=str), status=status, mimetype='application/json')

@app.route('/api/real-prices')
def real_prices():
    from real_prices import lookup_response

    status, body = lookup_response(
        request.args.get('origin'),
        request.args.get('destination'),
        request.args.get('departureDate'),
    )
    return Response(json.dumps(body, ensure_ascii=False), status=status, mimetype='application/json')

@app.route('/api/airline-trust')
def airline_trust_document():
    from airline_trust import load_airline_trust

    # The whole document (it is small); {} when the data file is missing or invalid.
    return Response(json.dumps(load_airline_trust(), ensure_ascii=False), status=200, mimetype='application/json')

@app.route('/api/places/suggestions')
def places_suggestions():
    return respond(api_routes.places_suggestions)

if __name__ == '__main__':
    app.run(port=8000, debug=True)