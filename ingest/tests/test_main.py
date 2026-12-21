import httpx
from feeds import client

from jobhub_ingest import SOURCES, current_rates


class RateStore:
    saved = None

    def load_rates(self):
        return {"USD": 1.0}

    def save_rates(self, rates):
        self.saved = rates


def test_saved_rates_are_used_when_the_fetch_fails():
    store = RateStore()
    assert current_rates(client(lambda request: httpx.Response(500)), store) == {"USD": 1.0}
    assert store.saved is None


def test_source_names_match_the_seeded_preferences():
    # 0001 seeds the remote sources; 0003 and 0004 add the Indonesian ones.
    assert [s.name for s in SOURCES] == [
        "himalayas", "jobicy", "remotive", "remoteok", "weworkremotely",
        "glints", "kalibrr", "dealls", "kitalulus", "linkedin"]


def test_slow_sources_run_only_in_the_daily_run():
    assert [s.name for s in SOURCES if s.daily] == ["kitalulus", "linkedin"]
