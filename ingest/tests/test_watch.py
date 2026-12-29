import httpx
import pytest
from feeds import client

from jobhub_ingest import watch
from jobhub_ingest.watch import Watch, changed_lines, commit, extract_text, messages, run_watches

PAGE = Watch("sscasn", "https://sscasn.test/", None)


class Store:
    def __init__(self):
        self.snapshots, self.saved, self.runs = {}, [], []

    def get_snapshot(self, url):
        return self.snapshots.get(url)

    def save_snapshot(self, watch, content_hash, text, changed):
        self.snapshots[watch.url] = (content_hash, text)
        self.saved.append(changed)

    def record_run(self, run):
        self.runs.append(run)


def site(*pages):
    """A fake site that serves the given bodies one after the other."""
    bodies = iter(pages)
    return client(lambda request: httpx.Response(200, text=next(bodies)))


def html(*lines, menu="Home | About"):
    items = "".join(f"<p>{line}</p>" for line in lines)
    return (
        f"<html><body><nav>{menu}</nav><script>var x=1</script>{items}"
        "<footer>© 2026</footer></body></html>"
    )


def test_extract_text_keeps_the_visible_lines_only():
    text = extract_text(html("Pendaftaran  CPNS", "dibuka   hari ini"))
    assert text == "Pendaftaran CPNS\ndibuka hari ini"


def test_extract_text_can_use_a_part_of_the_page():
    page = "<body><div id='a'>noise</div><section class='news'><p>Info</p></section></body>"
    assert extract_text(page, "section.news") == "Info"
    with pytest.raises(ValueError, match="layout changed"):
        extract_text(page, "section.gone")


def test_a_page_too_long_to_compare_fails_loudly(monkeypatch):
    # Cutting it would hide new lines at the bottom.
    monkeypatch.setattr(watch, "MAX_TEXT", 10)
    with pytest.raises(ValueError, match="too long"):
        extract_text(html("x" * 100))


def test_changed_lines_are_the_new_ones_only():
    assert changed_lines("a\nb\nc", "a\nc\nd\ne") == ["d", "e"]
    assert changed_lines("a\nb", "a") == []


def test_first_look_is_silent_then_a_new_line_is_reported():
    store = Store()
    http = site(html("Periode 1"), html("Periode 1"), html("Periode 1", "Formasi 2027 dibuka"))
    assert run_watches(http, store, [PAGE]) == []  # first sight, stored
    assert run_watches(http, store, [PAGE]) == []  # same text
    [change] = run_watches(http, store, [PAGE])
    assert change.new_lines == ["Formasi 2027 dibuka"]
    # A change is stored only once its alert went out (commit), so it is still pending here.
    assert store.saved == [False, False]
    commit(store, [change])
    assert store.saved == [False, False, True]
    assert store.snapshots[PAGE.url][1].endswith("Formasi 2027 dibuka")
    assert [r.status for r in store.runs] == ["success"] * 3
    assert [r.new_jobs_added for r in store.runs] == [0, 0, 1]
    assert store.runs[0].source == "watch-sscasn"


def test_a_removed_line_is_not_news_but_is_remembered():
    store = Store()
    http = site(html("a", "b"), html("a"), html("a"))
    run_watches(http, store, [PAGE])
    assert run_watches(http, store, [PAGE]) == []
    assert run_watches(http, store, [PAGE]) == []


def test_menu_changes_do_not_count():
    store = Store()
    http = site(html("a", menu="One"), html("a", menu="Two"))
    run_watches(http, store, [PAGE])
    assert run_watches(http, store, [PAGE]) == []


def test_a_failing_page_is_recorded_and_the_others_still_run():
    store = Store()
    other = Watch("fhci", "https://fhci.test/", None)

    def handler(request):
        if request.url.host == "sscasn.test":
            return httpx.Response(503)
        return httpx.Response(200, text=html("ok"))

    run_watches(client(handler), store, [PAGE, other])
    assert [(r.source, r.status) for r in store.runs] == [
        ("watch-sscasn", "failed"), ("watch-fhci", "success")]
    assert "503" in store.runs[0].error_message
    assert store.runs[0].jobs_found == 0


def test_messages_name_the_page_link_and_new_lines():
    change = watch.Change(PAGE, [f"line {n}" for n in range(10)])
    [message] = messages([change])
    text = message["content"]
    assert "__sscasn__ <https://sscasn.test/>" in text
    assert "• line 0" in text and "• line 7" in text and "line 8" not in text
    assert "…and 2 more" in text


def test_changes_go_to_the_channel_and_a_missing_webhook_keeps_them_pending(caplog):
    from jobhub_ingest import alert_changes

    change = watch.Change(PAGE, ["Formasi 2027 dibuka"])
    posted = []

    def handler(request):
        posted.append(str(request.url))
        return httpx.Response(204)

    assert alert_changes(client(handler), "https://discord.test/cpns", [change]) is True
    assert posted == ["https://discord.test/cpns"]

    # Nothing went out, so the caller keeps the change pending.
    assert alert_changes(client(lambda r: httpx.Response(500)), None, [change]) is False
    assert "DISCORD_WEBHOOK_CPNS_BUMN is not set" in caplog.text
    assert alert_changes(client(lambda r: httpx.Response(500)), "https://x.test/", []) is True


def test_a_refused_alert_is_reported():
    from jobhub_ingest import alert_changes

    change = watch.Change(PAGE, ["x"])
    refused = client(lambda r: httpx.Response(400))
    assert alert_changes(refused, "https://x.test/", [change]) is False


def test_a_change_that_could_not_be_sent_is_found_again_next_run():
    store = Store()
    http = site(html("a"), html("a", "new"), html("a", "new"))
    run_watches(http, store, [PAGE])
    [change] = run_watches(http, store, [PAGE])  # the alert fails, so no commit
    [again] = run_watches(http, store, [PAGE])
    assert again.new_lines == change.new_lines == ["new"]
    commit(store, [again])
    assert run_watches(site(html("a", "new")), store, [PAGE]) == []


def test_a_repeated_label_that_appears_once_more_is_news():
    # BNI opens, but "Dibuka" was already on the page for PLN.
    before = "PLN\nDibuka\nBNI\nDitutup"
    assert changed_lines(before, "PLN\nDibuka\nBNI\nDibuka") == ["Dibuka"]
    assert changed_lines(before, "BNI\nDitutup\nPLN\nDibuka") == []


def test_an_empty_page_fails_and_keeps_what_was_known():
    store = Store()
    http = site(html("Periode 1"), "<div id='root'></div>", html("Periode 1"))
    for _ in range(3):
        assert run_watches(http, store, [PAGE]) == []
    assert [r.status for r in store.runs] == ["success", "failed", "success"]
    assert store.snapshots[PAGE.url][1] == "Periode 1"
