"""Smoke-test the page in headless Microsoft Edge: load it, run a scenario, and check for script errors.

    python tools/smoke.py                 # every scenario, against index.html
    python tools/smoke.py links hide      # some scenarios
    python tools/smoke.py --page "dist/The Wander Door (offline).html" fresh links-place

Each scenario loads a copy of the page with an error probe injected, optionally sets saved progress first,
waits for the door to open, and writes RESULT lines that are checked here. Exit code 1 on any failure.
"""
import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile
from html import unescape
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
EDGE_PATHS = [r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe", r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"]


def base36(n: int) -> str:
    s = ""
    while n:
        n, r = divmod(n, 36)
        s = "0123456789abcdefghijklmnopqrstuvwxyz"[r] + s
    return s or "0"


def code(id: str) -> str:
    """Same as challengeCode() in js/rules.js: FNV-1a 32-bit, base36, 7 characters."""
    h = 0x811C9DC5
    for ch in id.encode("utf-16-le")[::2]:
        h = ((h ^ ch) * 0x01000193) & 0xFFFFFFFF
    return base36(h).rjust(7, "0")


OLD_PETRA = base36((26 + 1) * 7919)   # a challenge link made by the 38-place version

# name: hash, pre-script (runs before the page's scripts), post-script (returns a list of RESULT strings), checks
SCENARIOS = {
    "fresh": dict(post="['PL='+PL.length, 'find='+!!document.getElementById('find'), 'intro='+document.querySelector('#info .empty').textContent.includes(PL.length.toLocaleString())]",
                  checks=["PL=", "find=true", "intro=true"]),
    "migrate": dict(pre="localStorage.setItem('wander-stamps','[7,0,23]')",
                    post="['stamps='+[...stamps].join(','), 'saved='+localStorage.getItem('wander-stamps')]",
                    checks=["stamps=coxs-bazar,kyoto,tromso", 'saved=["coxs-bazar","kyoto","tromso"]']),
    "links-place": dict(hash="kyoto", post="['cur='+(PL[cur]&&PL[cur].id)]", checks=["cur=kyoto"]),
    "links-old": dict(hash="guess-" + OLD_PETRA, post="['quiz='+(quiz&&PL[quiz.i].id)]", checks=["quiz=petra"]),
    "links-new": dict(hash="guess-" + code("venice"), post="['quiz='+(quiz&&PL[quiz.i].id)]", checks=["quiz=venice"]),
    "links-gone": dict(hash="nowhere", post="['open='+(cur>=0), 'note='+document.getElementById('toasts').textContent.includes(\"isn't behind the door\")]",
                       checks=["open=true", "note=true"]),
    "hide": dict(hash="kyoto", click="[data-hide]",
                 post="['hidden='+localStorage.getItem('wander-hidden'), 'moved='+(PL[cur].id!=='kyoto'), 'stamped='+stamps.has('kyoto')]",
                 checks=['hidden=["kyoto"]', "moved=true", "stamped=false"]),
    "bad-zone": dict(hash="kyoto", pre="(window.WANDER_PLACES||WANDER_CLASSICS).find(p=>p.id==='kyoto').tz='Mars/Olympus_Mons'",
                     post="['cur='+(PL[cur]&&PL[cur].id), 'clock='+!!(document.getElementById('clock')||{}).textContent]",
                     checks=["cur=kyoto", "clock=true"]),
    "no-data": dict(drop="data/places.js", post="['PL='+PL.length]", checks=["PL=38"]),
    "passport": dict(pre="localStorage.setItem('wander-stamps',JSON.stringify(window.__ids.slice(0,120)));localStorage.setItem('wander-game',JSON.stringify({badges:['all'],rankFloor:5}))",
                     post="['rank='+document.getElementById('rankName').textContent, 'summary='+document.getElementById('passSummary').textContent, "
                          "'countryRows='+document.querySelectorAll('#countries .row').length, 'm100='+!!document.querySelector('.badge.got[data-b=m100]')]",
                     checks=["rank=Legend of the Door", "summary=120 stamps", "countryRows=12", "m100=true"]),
    "legacy-rank": dict(pre="localStorage.setItem('wander-stamps',JSON.stringify([...Array(38).keys()]));localStorage.setItem('wander-game',JSON.stringify({badges:['first','all','half','home','poles','set-AS','set-EU']}))",
                        post="['rank='+document.getElementById('rankName').textContent]", checks=["rank=Voyager"]),   # 520 old XP
    "quiz": dict(hash="@lowfame", post="['heading='+document.querySelector('#info h2').textContent, 'choices='+document.querySelectorAll('[data-g]').length]",
                 checks=["heading=Which country is this?", "choices=4"]),
    "search": dict(post="(()=>{const f=document.getElementById('find');f.value='kyo';f.dispatchEvent(new Event('input'));const first=document.querySelector('#findList li');"
                        "const t=first?first.textContent:'';f.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));return ['first='+t]})()",
                   post2="['cur='+(PL[cur]&&PL[cur].id)]", checks=["first=Kyoto", "cur=kyoto"]),
    # keys, themed doors, hints, the daily door, rare places and the day streak
    "daily": dict(hash="daily", post="['daily='+!!(quiz&&quiz.daily), 'where='+document.querySelector('#info .where').textContent.startsWith('Daily door no.'), 'fame='+(quiz&&isFamous(PL[quiz.i]))]",
                  checks=["daily=true", "where=true", "fame=true"]),
    "hints": dict(hash="guess-" + code("venice"), post="(()=>{useHint();useHint();return ['hints='+quiz.hints, 'struck='+document.querySelectorAll('.choices .struck').length, 'clue='+document.querySelectorAll('.hintlist li').length]})()",
                  post2="(()=>{answer(quiz.answer);return ['bonus='+G.bonus]})()", checks=["hints=2", "struck=2", "clue=2", "bonus=0"]),
    "unlock": dict(pre="localStorage.setItem('wander-game',JSON.stringify({keys:4}))",
                   post="(()=>{pickDoor('volcano');const r=['doors='+G.doors.join(), 'keys='+G.keys, 'paint='+stage.dataset.door];surprise();return r})()",
                   post2="['volcano='+DOORS[0].test(PL[cur]), 'badge='+G.badges.includes('keys')]",
                   checks=["doors=volcano", "keys=1", "paint=volcano", "volcano=true", "badge=true"]),
    "rare": dict(hash="mcmurdo", post="['rare='+isRare(PL[cur]), 'badge='+G.badges.includes('rare'), 'bonus='+(G.bonus>=15), 'stamp='+!!document.querySelector('.mystamp .stampb.rare'), 'dated='+!!dates.mcmurdo]",
                 checks=["rare=true", "badge=true", "bonus=true", "stamp=true", "dated=true"]),
    "streak": dict(pre="(()=>{const d=new Date();d.setDate(d.getDate()-2);const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');"
                       "localStorage.setItem('wander-game',JSON.stringify({days:{last:k,count:5,best:5,pass:null}}))})()",
                   hash="kyoto", post="['count='+G.days.count, 'quests='+G.day.quests.length, 'open3='+(G.day.quests.includes('open3')?G.day.prog.open3===1:true)]",
                   checks=["count=6", "quests=3", "open3=true"]),
    # the room: a thing on the wall opens its page of the book, the book closes again, and a new rank shows the level-up
    "room": dict(post="(()=>{const $=id=>document.getElementById(id);$('oPass').click();const a=!$('sheet').hidden&&!$('tp-passport').hidden&&$('room').inert;"
                      "tabGo('place');const b=$('sheet').hidden&&!$('room').inert;G.keys=2;G.bonus+=500;hudDraw();"
                      "return ['open='+a,'closed='+b,'level='+!$('levelup').hidden,'rack='+document.querySelectorAll('#rack .hkey').length,'cal='+$('calNo').textContent]})()",
                 checks=["open=true", "closed=true", "level=true", "rack=2", "cal="]),
}
# scenarios that only make sense with the full list (not the offline file's 38 Classics)
FULL_ONLY = {"passport", "quiz", "no-data"}


def edge() -> str:
    for p in EDGE_PATHS:
        if os.path.exists(p):
            return p
    sys.exit("Microsoft Edge not found")


def build(page: Path, s: dict) -> str:
    html = page.read_text(encoding="utf-8")
    pre = "window.__ids=(window.WANDER_PLACES||[]).map(p=>p.id);" if "__ids" in s.get("pre", "") else ""
    probe = ('<pre id="probe"></pre><script>(()=>{const P=document.getElementById("probe");'
             'window.onerror=(m,u,l)=>{P.textContent+="ERR "+m+" @"+String(u).split("/").pop()+":"+l+"\\n"};'
             'addEventListener("unhandledrejection",e=>{P.textContent+="ERR promise "+e.reason+"\\n"});'
             'addEventListener("error",e=>{if(e.target&&e.target.src&&!/upload\\.wikimedia/.test(e.target.src))P.textContent+="ERR load "+e.target.src.split("/").pop()+"\\n"},true)})()</script>')
    if s.get("drop"):
        html, n = re.subn(rf'<script src="{re.escape(s["drop"])}[^"]*"></script>\n?', "", html)
        assert n == 1, f"could not drop {s['drop']}"
    if s.get("pre"):
        # the page data is needed by some pre-scripts, so they run right after data/places.js
        hook = (re.search(r'<script src="js/rules\.js[^"]*"></script>', html)
                or re.search(r"<script>\n/\* The Wander Door: game rules", html) or re.search(r"<script", html))
        html = html[:hook.start()] + f"<script>{pre}{s['pre']}</script>\n" + html[hook.start():]
    html = html.replace("<body>", "<body>\n" + probe, 1)
    out = 'const R=a=>{document.getElementById("probe").textContent+=a.map(x=>"RESULT "+x+"\\n").join("")};'
    if s.get("click"):
        out += f'setTimeout(()=>{{const b=document.querySelector({s["click"]!r});if(b)b.click();else R(["no {s["click"]}"])}},3500);'
        out += f"setTimeout(()=>R({s['post']}),7000);"
    else:
        out += f"setTimeout(()=>R({s['post']}),3500);"
        if s.get("post2"):
            out += f"setTimeout(()=>R({s['post2']}),7000);"
    return html.replace("</body>", f"<script>{out}</script>\n</body>", 1)


def run(page: Path, name: str, full: bool) -> tuple[list[str], list[str]]:
    s = dict(SCENARIOS[name])
    if s.get("hash") == "@lowfame":   # a little-known place, found in the data
        from tools.places.output import read_places_js
        low = next(p for p in read_places_js(ROOT / "data" / "places.js") if not p.get("classic") and p["fame"] < 40)
        s["hash"] = "guess-" + code(low["id"])
    tmp = page.parent / "_smoke.html"
    tmp.write_text(build(page, s), encoding="utf-8")
    profile = tempfile.mkdtemp(prefix="wander-smoke-")
    try:
        url = tmp.resolve().as_uri() + ("#" + s["hash"] if s.get("hash") else "")
        dom = subprocess.run([edge(), "--headless=new", "--disable-gpu", f"--user-data-dir={profile}", "--virtual-time-budget=10000",
                              "--dump-dom", url], capture_output=True, text=True, encoding="utf-8", timeout=120).stdout
    finally:
        tmp.unlink(missing_ok=True)
        shutil.rmtree(profile, ignore_errors=True)
    m = re.search(r'<pre id="probe">(.*?)</pre>', dom, re.S)
    text = unescape(m.group(1)) if m else "ERR no probe in page"
    problems = [l for l in text.splitlines() if l.startswith("ERR")]
    results = [l[7:] for l in text.splitlines() if l.startswith("RESULT ")]
    if name == "fresh":
        n = next((int(r[3:]) for r in results if r.startswith("PL=")), 0)
        if (n < 950) if full else (n != 38):
            problems.append(f"expected {'at least 950' if full else '38'} places, got {n}")
    for c in s["checks"]:
        if not any(r.startswith(c) for r in results):
            problems.append(f"missing {c!r}")
    return problems, results


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("scenarios", nargs="*")
    ap.add_argument("--page", default="index.html")
    args = ap.parse_args()
    page = (ROOT / args.page).resolve()
    offline = page.suffix == ".html" and page.name != "index.html"   # the single offline file holds only the Classics
    names = args.scenarios or [n for n in SCENARIOS if not (offline and n in FULL_ONLY)]
    failed = 0
    for name in names:
        problems, results = run(page, name, not offline)
        ok = not problems
        failed += not ok
        print(f"{'PASS' if ok else 'FAIL'} {name}: {'; '.join(results)}" + ("" if ok else "\n     " + "\n     ".join(problems)))
    print(f"{len(names) - failed}/{len(names)} scenarios passed")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))
    main()
