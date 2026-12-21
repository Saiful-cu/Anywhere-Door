import pytest

from tools.places import wiki


class FakeResponse:
    status_code = 200
    headers = {}

    def __init__(self, data):
        self.data = data

    def json(self):
        return self.data


def test_answers_are_saved_and_reused_without_the_network(tmp_path, monkeypatch):
    monkeypatch.setattr(wiki, "CACHE_DIR", tmp_path)
    calls = []
    monkeypatch.setattr(wiki._session, "get", lambda url, params=None, timeout=0: calls.append(1) or FakeResponse({"ok": 1}))
    assert wiki.get(wiki.COMMONS, {"b": 2, "a": 1}, gap=0) == {"ok": 1}
    monkeypatch.setattr(wiki._session, "get", lambda *a, **k: pytest.fail("went to the network"))
    assert wiki.get(wiki.COMMONS, {"a": 1, "b": 2}, gap=0) == {"ok": 1}   # same question, other order
    assert len(calls) == 1


def test_no_cache_dir_means_always_online(monkeypatch):
    monkeypatch.setattr(wiki, "CACHE_DIR", None)
    calls = []
    monkeypatch.setattr(wiki._session, "get", lambda url, params=None, timeout=0: calls.append(1) or FakeResponse({"ok": 1}))
    wiki.get(wiki.COMMONS, {"a": 1}, gap=0)
    wiki.get(wiki.COMMONS, {"a": 1}, gap=0)
    assert len(calls) == 2


def test_depicts_reads_what_each_photo_shows():
    data = {"entities": {
        "M11": {"statements": {"P180": [
            {"mainsnak": {"datavalue": {"value": {"id": "Q1"}}}},
            {"mainsnak": {"snaktype": "somevalue"}},
            {"mainsnak": {"datavalue": {"value": {"id": "Q2"}}}}]}},
        "M12": {"statements": []},          # Commons sends [] for a file with no statements
        "M13": {"missing": ""}}}
    assert wiki.depicts_from(data) == {11: ["Q1", "Q2"]}
