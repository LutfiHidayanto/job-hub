import jobhub_ingest


def test_package_exposes_entry_point():
    assert callable(jobhub_ingest.main)
