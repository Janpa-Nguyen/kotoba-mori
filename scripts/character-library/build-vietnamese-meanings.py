#!/usr/bin/env python3
"""Generate Vietnamese meanings overlay from exact, licensed, public snapshots.

Usage: python build-vietnamese-meanings.py --base kanjidic.json --sources source-dir --output output-dir [--download]
No user files, model inference, auth, or network except the explicit public GETs.
"""
import argparse, hashlib, json, re, unicodedata
from pathlib import Path
from urllib.request import Request,urlopen
H=lambda b:hashlib.sha256(b).hexdigest()
BASE="e75c03f3bceb9f5aacea5803820d41de94c372dc9f531d9912b1b4ee5bdc18b7"
COMMIT="32fd9e8a962d3060676f1bb96ab22dbc6cf0758a"
ORME="https://raw.githubusercontent.com/orme-jp/jlpt-kanji/"+COMMIT+"/"
FILES={
 "dino-search-vi.json":("https://dino-kids.com/assets/kanji/search-vi.json",164569,"c0e92c843973c3f49fdb2238a01b4cd0e64842bcc643c1700fdd379130994471"),
 "orme-jlpt-kanji.json":(ORME+"jlpt-kanji.json",9184475,"7b02dc894d8cc52da3c4e233eb713cecf85b83653e54b2e757fa0e5efcdb5f05"),
 "orme-LICENSE.txt":(ORME+"LICENSE",20138,"28a9529c7d0bb4dc51f4bf5c116a3d16ef247a052f7591466768ddf563fd1cf5"),
 "orme-README.md":(ORME+"README.md",4459,"11ca131f97bc19a2b24275c8b2b8c0fec266027fee3202bf05628fb0900cf182")
}
def verified(path,n,h):
 b=path.read_bytes();assert len(b)==n and H(b)==h,path.name;return b
def download(path,url,n,h):
 if path.exists():return verified(path,n,h)
 with urlopen(Request(url,headers={"User-Agent":"Kotoba Mori open-data source verification"}),timeout=50) as r:
  assert r.status==200 and r.geturl()==url,url
  b=r.read(n+1)
 assert len(b)==n and H(b)==h,url
 path.write_bytes(b);return b
def gloss(x):
 assert isinstance(x,str) and 0<len(x)<=256
 assert not any(ord(c)<32 or ord(c)==127 or unicodedata.category(c)=="Cf" for c in x),repr(x)
 assert not any(c in x for c in "<>"),repr(x)
 z=unicodedata.normalize("NFC",x.strip())
 assert z and any(c.isalpha() for c in z)
 return z
def dump(obj):
 return (json.dumps(obj,ensure_ascii=False,separators=(",",":"))+"\n").encode("utf8")
def put(path,b):
 if path.exists():assert path.read_bytes()==b,path.name
 else:path.write_bytes(b)
ap=argparse.ArgumentParser()
ap.add_argument("--base",required=True,type=Path)
ap.add_argument("--sources",required=True,type=Path)
ap.add_argument("--output",required=True,type=Path)
ap.add_argument("--download",action="store_true")
ap.add_argument("--missing-map",type=Path)
args=ap.parse_args()
base=args.base.read_bytes();assert H(base)==BASE
data=json.loads(base);assert len(data)==13108 and len({x[0] for x in data})==13108
catalog={x[0]:x for x in data};joyo={x[0] for x in data if x[1] in {1,2,3,4,5,6,8}};assert len(joyo)==2136
args.sources.mkdir(parents=True,exist_ok=True);args.output.mkdir(parents=True,exist_ok=True)
src={}
for name,(url,n,h) in FILES.items():src[name]=download(args.sources/name,url,n,h) if args.download else verified(args.sources/name,n,h)
d=json.loads(src["dino-search-vi.json"]);assert d["v"]==1 and d["lang"]=="vi" and "nghĩa: Dino Kids (CC0)" in d["license"] and d["cols"]==["char","level","meaning","han_viet","kana","romaji","alt"] and len(d["rows"])==2141
dino={}
for row in d["rows"]:
 assert len(row)==7 and isinstance(row[0],str) and len(row[0])==1 and row[0] not in dino
 dino[row[0]]=gloss(row[2])
assert len(dino)==2141 and len(dino.keys()&catalog.keys())==2140 and joyo<=dino.keys()
o=json.loads(src["orme-jlpt-kanji.json"]);orme={}
for row in o:
 g=row["kanji"];assert isinstance(g,str) and len(g)==1 and g not in orme and g in catalog
 orme[g]=gloss(row["meanings"]["vi"])
assert len(orme)==2383 and len(orme.keys()-dino.keys())==247
rows=[[g,dino[g],0] if g in dino else [g,orme[g],1] for g in sorted((dino.keys()|orme.keys())&catalog.keys(),key=ord)]
assert len(rows)==2387 and sum(x[2]==0 for x in rows)==2140 and sum(x[2]==1 for x in rows)==247
assert all(catalog[x[0]][8] for x in rows)
meaningSet={x[0] for x in rows}
missing=[[x[0],x[8]] for x in data if x[8] and x[0] not in meaningSet]
assert len(missing)==7997 and len({x for _,v in missing for x in v})==9593
english_parallel=["row","and","besides","as well as","line up","rank with","rival","equal"]
assert catalog["並"][8]==english_parallel and dino["並"]=="xếp hàng, dãy"
full_parallel="hàng, dãy; và, ngoài ra, cũng như; xếp hàng; đứng ngang hàng, sánh với; cạnh tranh; ngang bằng"
asset={"schema":"km-vietnamese-meanings-v1","baseKanjidicSHA256":BASE,"license":"CC-BY-SA-4.0","fields":["literal","meaningVi","source"],"sources":[
 {"id":0,"name":"Dino Kids","url":FILES["dino-search-vi.json"][0],"sha256":FILES["dino-search-vi.json"][2],"bytes":FILES["dino-search-vi.json"][1],"license":"CC0-1.0","attribution":"https://dino-kids.com/licenses"},
 {"id":1,"name":"Kanji Key (orme-jp/jlpt-kanji)","url":FILES["orme-jlpt-kanji.json"][0],"sha256":FILES["orme-jlpt-kanji.json"][2],"bytes":FILES["orme-jlpt-kanji.json"][1],"license":"CC-BY-SA-4.0","attribution":"https://github.com/orme-jp/jlpt-kanji","translation":"LLM translation from KANJIDIC2 English; not reviewed by Vietnamese native speakers"}],
 "counts":{"total":2387,"dino":2140,"orme":247,"joyo":2136,"englishRemaining":7997,"noEnglish":2724},"rows":rows,"additionalTranslations":[["並",english_parallel,full_parallel]]}
notice="""Kotoba Mori Vietnamese kanji meanings supplement
License of combined derivative dataset: CC BY-SA 4.0, https://creativecommons.org/licenses/by-sa/4.0/
Original data licenses remain as stated below.

Dino Kids, Vietnamese meanings (CC0 1.0), https://dino-kids.com/licenses
Public machine-readable source: https://dino-kids.com/assets/kanji/search-vi.json
Source SHA-256: c0e92c843973c3f49fdb2238a01b4cd0e64842bcc643c1700fdd379130994471
Only literal and Vietnamese meaning fields are used; excludes Kanjium, Unihan and reading fields.
2,140 exact Kotoba glyphs from source (all 2,136 Joyo; one source glyph is outside the catalog).
CC0 legal code: https://creativecommons.org/publicdomain/zero/1.0/

Kanji Key / orme-jp: https://github.com/orme-jp/jlpt-kanji
Commit: 32fd9e8a962d3060676f1bb96ab22dbc6cf0758a
Source SHA-256: 7b02dc894d8cc52da3c4e233eb713cecf85b83653e54b2e757fa0e5efcdb5f05
CC BY-SA 4.0; full license in VI-MEANINGS-CC-BY-SA-4.0.txt.
Includes 247 literal/meaning_vi entries not in the Dino Kids overlap.
Source authors describe Vietnamese glosses as LLM translations from KANJIDIC2 English,
not reviewed by Vietnamese native speakers. Presented as reference translations; English retained.
Credits: EDRDG/KANJIDIC2, https://www.edrdg.org/wiki/KANJIDIC_Project.html
EDRDG license: https://www.edrdg.org/edrdg/licence.html
Source also credits JMdict, Jonathan Waller (tanos.co.uk) and kanji-data.
No example words, levels, or other source columns are imported.

Transformations: exact raw Unicode-character join (no folding or variant guessing),
NFC/trim on Vietnamese gloss only, prefer Dino Kids and use Kanji Key only for unmatched characters,
sort by codepoint and package compact JSON. Kotoba curated study meanings retain priority.
A single additional full Vietnamese translation for 並 is an original Kotoba translation
from that exact pinned KANJIDIC2 English meaning array (CC BY-SA 4.0), not a Dino Kids or Kanji Key translation.
The existing short Dino gloss is retained. English meanings remain available.
No Vietnamese meanings are fabricated for absent glyphs.
"""
put(args.output/"vietnamese-meanings.json",dump(asset))
put(args.output/"VIETNAMESE-MEANINGS-NOTICE.txt",notice.encode("utf8"))
put(args.output/"VI-MEANINGS-CC-BY-SA-4.0.txt",src["orme-LICENSE.txt"])
if args.missing_map:
 put(args.missing_map,dump({"schema":"km-public-kanjidic-remaining-en-glosses-v1","baseKanjidicSHA256":BASE,"license":"CC-BY-SA-4.0","source":"https://www.edrdg.org/wiki/KANJIDIC_Project.html","rows":missing}))
for path in sorted(args.output.iterdir()):
 if path.is_file():print(path.name,len(path.read_bytes()),H(path.read_bytes()))
if args.missing_map:print("PUBLIC EN MAP",len(args.missing_map.read_bytes()),H(args.missing_map.read_bytes()))
