from tools.places.rules import (
    cap_countries, continent_for, dedupe, merge_append_only, photo_ok, same_place, slugify, trim_fact,
)


def P(id, name="X", country="Japan", lat=0.0, lon=0.0, fame=10, qid=None, classic=False, file=None, fact="f"):
    return {"id": id, "qid": qid or "Q" + id, "name": name, "country": country, "continent": "AS", "lat": lat,
            "lon": lon, "tz": "Asia/Tokyo", "type": "city", "themes": ["temple"], "fame": fame, "fact": fact,
            "photo": {"file": file or id + ".jpg", "url": "u", "artist": "a", "license": "l"}, "classic": classic}


def test_slugify_unique():
    assert slugify("Machu Picchu", {"machu-picchu"}) == "machu-picchu-2"
    assert slugify("Tromsø", set()) == "tromso"
    assert slugify("Machu Picchu", {"machu-picchu", "machu-picchu-2"}) == "machu-picchu-3"


def test_photo_ok():
    assert photo_ok("image/jpeg", 2000, 1300, "Lake_Bled.jpg", "")
    assert not photo_ok("image/png", 2000, 1300, "Lake_Bled.png", "")
    assert not photo_ok("image/jpeg", 1100, 800, "Lake_Bled.jpg", "")
    assert not photo_ok("image/jpeg", 1000, 1500, "Lake_Bled.jpg", "")
    assert not photo_ok("image/jpeg", 2000, 1300, "Bled_location_map.jpg", "")
    assert not photo_ok("image/jpeg", 2000, 1300, "Bled.jpg", "Coats of arms of Slovenia")


def test_trim_fact():
    assert trim_fact("It is big. It is old.") == "It is big. It is old."
    a, b = "A" * 148 + ".", "B" * 99 + "."
    assert trim_fact(a + " " + b) == a
    assert trim_fact("C" * 229 + ".") is None
    assert trim_fact("St. Peter's Basilica is huge. It is old.") == "St. Peter's Basilica is huge. It is old."


def test_dedupe_same_qid_and_nearby_names():
    kept, dropped = dedupe([P("a", "Kiyomizu", fame=5, qid="Q1"), P("b", "Kiyomizu-dera", fame=50, qid="Q1")])
    assert [p["id"] for p in kept] == ["b"] and dropped[0][0]["id"] == "a"
    bled = [P("lake-bled", "Lake Bled", lat=46.3633, lon=14.0938, fame=60),
            P("bled-island", "Bled Island", lat=46.3620, lon=14.0900, fame=30)]
    kept, _ = dedupe(bled)
    assert [p["id"] for p in kept] == ["lake-bled"]
    canada = [P("louise", "Lake Louise", lat=51.4254, lon=-116.1773), P("moraine", "Moraine Lake", lat=51.3217, lon=-116.1860)]
    assert len(dedupe(canada)[0]) == 2
    assert not same_place(P("x", "Grand Palace", lat=13.75, lon=100.49), P("y", "Wat Pho", lat=13.7465, lon=100.4927))


def test_cap_countries_keeps_classics():
    ps = [P("a", fame=90), P("b", fame=50), P("c", fame=10), P("k", fame=5, classic=True), P("f", country="France")]
    kept, dropped = cap_countries(ps, 2)
    assert sorted(p["id"] for p in kept) == ["a", "f", "k"]
    assert sorted(p["id"] for p in dropped) == ["b", "c"]


def test_continent_for():
    assert continent_for(["EU", "AS"], 53.5, 108.0) == "AS"
    assert continent_for(["EU", "AS"], 55.75, 37.6) == "EU"
    assert continent_for(["AF"], 0, 0) == "AF"
    assert continent_for(["AS", "AF"], 28.5, 34.0) == "AS"
    assert continent_for(["AS", "AF"], 29.97, 31.13) == "AF"


def test_merge_append_only():
    a, b, c = P("a"), P("b"), P("c")
    b2 = dict(P("b"), fact="changed")
    d, e, f = P("d", fame=30, lat=10), P("e", fame=20, lat=20), P("f", fame=10, lat=30)
    out = merge_append_only([a, b, c], [b2, d, e, f], {"c"}, 4, 100)
    assert [p["id"] for p in out] == ["a", "b", "d", "e"]
    assert out[1]["fact"] == "f"
    assert [p["id"] for p in merge_append_only([a, b, c], [d], set(), 2, 100)] == ["a", "b", "c"]


def test_merge_blocklist_by_photo_file():
    out = merge_append_only([], [P("d", file="Bad.jpg"), P("e")], {"Bad.jpg"}, 5, 100)
    assert [p["id"] for p in out] == ["e"]


def test_merge_skips_new_duplicates_of_existing_and_respects_cap():
    a = P("a", "Lake Bled", lat=46.3633, lon=14.0938, fame=60)
    near = P("n", "Bled Island", lat=46.3620, lon=14.0900, fame=90)
    j = [P("j%d" % k, "Place%d" % k, lat=k, fame=50 - k) for k in range(5)]
    out = merge_append_only([a], [near] + j, set(), 10, 3)
    ids = [p["id"] for p in out]
    assert "n" not in ids
    assert sum(1 for p in out if p["country"] == "Japan") == 3


def test_photo_ok_rejects_pictures_taken_from_space():
    for f in ["Danube_Delta_ESA23450088.jpeg", "Funen,_Denmark_by_Sentinel-2.jpg", "ISS-36_Lake_Ontario_(horizontal).jpg",
              "ISS066-E-103300_-_View_of_Nicaragua.jpg", "Landsat_art_-_Great_Sandy_Desert,_Australia.jpg",
              "Scoresby_Sund_2003-08-21_Terra_MODIS.jpg", "Tirari_Desert_-_NASA_-_satellite_2006.jpg",
              "Gozo_from_space_via_laser_ESA378503_(cropped).jpg"]:
        assert not photo_ok("image/jpeg", 2000, 1300, f, ""), f
    assert not photo_ok("image/jpeg", 2000, 1300, "Heard_Island.jpg", "Satellite pictures of Heard Island")
    for f in ["Ca'Pesaro_facciata.jpg", "Mississippi_River_bend.jpg", "51714-Terracota-Army.jpg", "Puerto_Princesa_Underground_River.jpg"]:
        assert photo_ok("image/jpeg", 2000, 1300, f, ""), f


def test_trim_fact_drops_pronunciation_and_foreign_script_notes():
    cases = {
        "Brasília ( brə-ZIL-ee-ə; Brazilian Portuguese: [bɾaˈziliɐ, bɾaˈziljɐ] ) is the capital city of Brazil and the Federal District.":
            "Brasília is the capital city of Brazil and the Federal District.",
        "The Taj Mahal ( TAHJ mə-HAHL, TAHZH -⁠; Hindustani: [t̪ɑːd͡ʒ ˈmɛɦ(ɛ)l]; lit. 'Crown of the Palace') is an ivory-white marble mausoleum.":
            "The Taj Mahal is an ivory-white marble mausoleum.",
        "Pompeii ( ; Latin: [pɔmˈpei̯.iː]) was a city near Naples, in the Campania region of Italy.":
            "Pompeii was a city near Naples, in the Campania region of Italy.",
        "Ur ( or ) was a major Sumerian city-state in ancient Mesopotamia.": "Ur was a major Sumerian city-state in ancient Mesopotamia.",
        "Axum, also spelled Aksum ( ), is a town in the Tigray Region of Ethiopia.": "Axum, also spelled Aksum, is a town in the Tigray Region of Ethiopia.",
        "Babylon ( BAB-il-on) was an ancient city on the lower Euphrates river.": "Babylon was an ancient city on the lower Euphrates river.",
        "Yosemite National Park ( yoh-SEM-ih-tee) is a national park in California.": "Yosemite National Park is a national park in California.",
        "Samarra (Arabic: سَامَرَّاء, Sāmarrāʾ) is a city in Iraq.": "Samarra is a city in Iraq.",
        "The Camino de Santiago (Latin: Peregrinatio Compostellana, lit. 'Pilgrimage of Compostela') is a network of pilgrims' ways.":
            "The Camino de Santiago is a network of pilgrims' ways.",
        # plain parentheses stay
        "Stonehenge is a prehistoric structure on Salisbury Plain, two miles (3 km) west of Amesbury.":
            "Stonehenge is a prehistoric structure on Salisbury Plain, two miles (3 km) west of Amesbury.",
        "Agra Fort (Qila Agra) is a historic fort in the city of Agra.": "Agra Fort (Qila Agra) is a historic fort in the city of Agra.",
    }
    for raw, want in cases.items():
        assert trim_fact(raw) == want, raw


def test_trim_fact_does_not_stop_at_lit_or_transl():
    assert trim_fact("Alamut, lit. 'Eagle's Nest', is a fortress. It is in Iran.") == "Alamut, lit. 'Eagle's Nest', is a fortress. It is in Iran."
    assert trim_fact("The Palazzo, transl. 'Royal Palace', is old. It is in Sicily.") == "The Palazzo, transl. 'Royal Palace', is old. It is in Sicily."


def test_blocking_a_renamed_id_sticks_when_the_place_comes_back_under_its_first_name():
    first = P("old-town", "Old Town", qid="Q1", lat=10)
    second = P("old-town-2", "Old Town", qid="Q2", lat=20, file="Second.jpg")
    again = P("old-town", "Old Town", qid="Q2", lat=20, file="Second.jpg")   # what the next run finds for Q2
    out = merge_append_only([first, second], [again, P("x", lat=40)], {"old-town-2"}, 3, 100)
    assert [(p["id"], p["qid"]) for p in out] == [("old-town", "Q1"), ("x", "Qx")]


def test_time_zones_use_names_every_browser_knows():
    from tools.places.rules import browser_zone
    assert browser_zone("Europe/Kyiv") == "Europe/Kiev"
    assert browser_zone("America/Nuuk") == "America/Godthab"
    assert browser_zone("Asia/Yangon") == "Asia/Rangoon"
    assert browser_zone("Asia/Tokyo") == "Asia/Tokyo"
