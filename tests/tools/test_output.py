from tools.places.output import read_places_js, write_classics_js, write_credits, write_places_js


def P(id, name):
    return {"id": id, "qid": "Q1", "name": name, "country": "Norway", "continent": "EU", "lat": 69.6, "lon": 18.9,
            "tz": "Europe/Oslo", "type": "ice", "themes": ["city"], "fame": 40, "fact": "Cold.",
            "photo": {"file": f"{name}_view.jpg", "url": "https://upload.wikimedia.org/x/1280px-y.jpg",
                      "artist": "Ann", "license": "CC BY-SA 4.0"}, "classic": id == "a"}


def test_places_js_round_trip(tmp_path):
    ps = [P("a", "Tromsø"), P("b", "Bergen"), P("c", "Ålesund")]
    f = tmp_path / "places.js"
    write_places_js(ps, f)
    text = f.read_text(encoding="utf-8")
    assert text.startswith("window.WANDER_PLACES=[") and text.endswith("];\n")
    assert "Tromsø" in text
    assert read_places_js(f) == ps


def test_read_missing_file_is_empty(tmp_path):
    assert read_places_js(tmp_path / "nope.js") == []


def test_classics_js_holds_only_classics(tmp_path):
    f = tmp_path / "classics.js"
    write_classics_js([P("a", "Tromsø"), P("b", "Bergen")], f)
    text = f.read_text(encoding="utf-8")
    assert text.startswith("window.WANDER_CLASSICS=[") and "Bergen" not in text and "Tromsø" in text


def test_credits_lists_every_place(tmp_path):
    f = tmp_path / "CREDITS.md"
    write_credits([P("a", "Tromsø"), P("b", "Bergen")], f)
    text = f.read_text(encoding="utf-8")
    for s in ("Tromsø", "Bergen", "https://commons.wikimedia.org/wiki/File:Bergen_view.jpg", "Ann", "CC BY-SA 4.0"):
        assert s in text


def test_contact_sheet_thumbnails_use_a_width_wikimedia_serves():
    from tools.places.output import thumb
    url = thumb(P("b", "Bergen"))
    width = int(url.rsplit("/", 1)[-1].split("px-")[0])
    assert width in (250, 330, 500, 960, 1280)   # Wikimedia refuses other widths (HTTP 400)
