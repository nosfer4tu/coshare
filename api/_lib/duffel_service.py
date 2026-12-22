import requests
from normalizer import normalize_offers
from codeshare_service import get_codeshare_offers
from config import DUFFEL_ACCESS_TOKEN

# (connect, read) seconds. Fits, with the database calls around it, inside the 60 s maxDuration in
# vercel.json. A timeout raises: search_offers then serves a saved snapshot, or the route answers 504.
SEARCH_TIMEOUT = (5, 40)

def search_flights(origin, destination, departure_date, passengers, cabin_class):
    response = requests.post(
        "https://api.duffel.com/air/offer_requests?return_offers=true",
        headers={
            "Authorization": f"Bearer {DUFFEL_ACCESS_TOKEN}",
            "Content-Type": "application/json",
            "Duffel-Version": "v2",
            "Accept": "application/json"
        },
        json={
            "data":{
                "slices":[
                    {
                        "origin": origin,
                        "destination": destination,
                        "departure_date": departure_date
                    }
                ],
                "passengers": [{"type": p} for p in passengers],
                "cabin_class": cabin_class,
            }
        },
        timeout=SEARCH_TIMEOUT,
    )
    return response.json()