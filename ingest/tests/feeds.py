import httpx

from jobhub_ingest.normalize import normalize

RATES = {"USD": 16000.0, "IDR": 1.0}


def client(handler) -> httpx.Client:
    return httpx.Client(transport=httpx.MockTransport(handler))


def jobs(source, handler):
    return [normalize(parse(), RATES) for parse in source.fetch(client(handler))]
