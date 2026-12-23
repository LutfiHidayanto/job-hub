from jobhub_ingest.backfill import read_unread


class Store:
    def __init__(self, rows):
        self.rows, self.saved = rows, []

    def unread_jobs(self):
        return self.rows

    def save_requirements(self, found):
        self.saved += found


def test_unread_rows_are_read_from_their_title_and_stored_text():
    store = Store([
        {"id": 1, "title": "Python Developer", "description_snippet": "2+ years",
         "seniority": None},
        {"id": 2, "title": "Barista", "description_snippet": None, "seniority": "intern"},
    ])
    assert read_unread(store) == 2
    first, second = store.saved
    assert (first["id"], first["category"], first["min_years"], first["skills"]) == (
        1, "backend", 2, ["Python"])
    # "other" still marks the row as read, so it is not processed on every run.
    assert (second["category"], second["fresh_grad"]) == ("other", True)
