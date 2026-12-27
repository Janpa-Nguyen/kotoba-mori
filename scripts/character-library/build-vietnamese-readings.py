#!/usr/bin/env python3
"""Build pinned Vietnamese-reading reference supplement; no network or provider calls.
Exact scalar keys only; never replace or merge glyph identities. Sources/license notices
are distributed with derived output. Only one explicitly attested variant reference.
"""
import argparse,ast,collections,csv,gzip,hashlib,json,pathlib,re,unicodedata as U,xml.etree.ElementTree as ET
p=argparse.ArgumentParser();p.add_argument("--kanjidic",type=pathlib.Path,required=True);p.add_argument("--catalog",type=pathlib.Path,required=True);p.add_argument("--sources",type=pathlib.Path,required=True);p.add_argument("--out",type=pathlib.Path,required=True);p.add_argument("--verify",action="store_true");a=p.parse_args()
H=lambda b:hashlib.sha256(b).hexdigest()
def read(path,pin):
 b=path.read_bytes();assert H(b)==pin,(path.name,H(b));return b
def blob(b):return hashlib.sha1(f"blob {len(b)}\0".encode()+b).hexdigest()
def jbytes(x):return (json.dumps(x,ensure_ascii=False,separators=(",",":"))+"\n").encode("utf8")
def put(path,b):
 if a.verify:assert path.is_file() and path.read_bytes()==b,path.name
 else:assert not path.exists(),path.name;path.write_bytes(b)
def unique(xs):return list(dict.fromkeys(xs))
def norm(v):
 s=U.normalize("NFC",v.strip()).lower()
 assert s and len(s)<=40 and all(c.isalpha() and "LATIN" in U.name(c,"") for c in s),repr(v)
 return s
kgz=read(a.kanjidic,"049f3117a8e3f03d06260e2c0ad9db3a4e29ee5b4e5bf16ed104de0dfad93afe")
cat=read(a.catalog,"e75c03f3bceb9f5aacea5803820d41de94c372dc9f531d9912b1b4ee5bdc18b7")
kr={x[0]:x for x in json.loads(cat)};assert len(kr)==13108 and all(len(g)==1 for g in kr)
joyo={g for g,v in kr.items() if v[1] in (1,2,3,4,5,6,8)};assert len(joyo)==2136
unihan={g for g,v in kr.items() if v[9]};assert len(unihan)==3583
raw=gzip.decompress(kgz);xml=raw[raw.index(b"<kanjidic2>"):];assert b"<!DOCTYPE" not in xml and b"<!ENTITY" not in xml
root=ET.fromstring(xml);header=root.find("header");assert header.findtext("date_of_creation")=="2026-12-27"
k={};nodes={};rawCount=0
for e in root.findall("character"):
 g=e.findtext("literal");assert g in kr and g not in nodes;nodes[g]=e
 vals=[x.text for x in e.findall(".//reading[@r_type='vietnam']")]
 if vals:
  rawCount+=len(vals);k[g]=unique(norm(v) for v in vals)
assert set(nodes)==set(kr) and len(k)==11068 and rawCount==18714 and len(set(k)&joyo)==2134
tab=read(a.sources/"TudienThienChuu.tab","6266861966039b984126d0fb2852c918727b7e4930888c7ed2a31e66e0f68f28");assert blob(tab)=="448ebbaaf3200778ec1f7ce4c5b0e6620a1b1d88"
toml=read(a.sources/"TudienThienChuu.toml","bff0b466d96dae4bb11c21430115e04b462c912fbaef22c70d9b28843f2e6be1");assert b"Num_entries = 9897" in toml
cc0=read(a.sources/"LICENSE","6a1ee543e5282cd9061881edf462e6fdab181f328da71fc2c9a6950a80e94d01");assert b"CC0 1.0 Universal" in cc0
tc={};rawDef={};annotations=[]
for line in tab.decode("utf-8-sig").splitlines():
 g,tail=line.split("\t");assert len(g)==1 and g not in tc
 prefix=U.normalize("NFC",tail.split("<br>",1)[0]).strip().lower()
 cleaned=re.sub(r" \(\d+ n\)$","",prefix).removesuffix(".")
 if cleaned!=prefix:annotations.append(g)
 tc[g]=unique(norm(x) for x in cleaned.split("|"));rawDef[g]=tail
assert len(tc)==9897 and len(annotations)==16
tcExact={g:v for g,v in tc.items() if g in kr};assert len(tcExact)==7892
ph=read(a.sources/"phong-hanviet.csv","dd90d59db1265a47317477c9f741baeff7cb4dfed58d9a0c2be5f69b9ed14d66");assert blob(ph)=="40bfbae0e26189a5dec8ef5bc3dd54c4b0e04724"
phReadme=read(a.sources/"phong-README.md","b89cd7c4b99c50514dab742850c1b4500e070bedd67a7f8cc4e634d59dba670b")
mit=read(a.sources/"phong-LICENSE","4c88b09e549ab516a6a7acb5b2091fb664dba39dd73e3530199c59783a819d25");assert b"Copyright (c) 2024 Phong Phan" in mit
rawPhong=collections.defaultdict(list);skipped=[]
for row in csv.DictReader(ph.decode("utf-8-sig").splitlines()):
 g=row["char"];assert len(g)==1
 vals=ast.literal_eval(row["hanviet"]);assert isinstance(vals,list) and all(isinstance(x,str) for x in vals)
 for v in vals:
  try:rd=norm(v)
  except AssertionError:skipped.append([g,v]);continue
  if rd not in rawPhong[g]:rawPhong[g].append(rd)
assert len(skipped)==4 and len(rawPhong)==10523
# Secondary list only fills literal glyphs without a direct source from KANJIDIC,
# Thiều Chửu or Unihan. No inferred traditional/simplified conversion.
phExact={g:v for g,v in rawPhong.items() if g in kr and g not in k and g not in tcExact and g not in unihan};assert len(phExact)==121
direct=set(k)|set(tcExact)|set(phExact)|unihan
missing=joyo-direct;assert missing=={"𠮟"}
# Explicit KANJIDIC2 ucs variant link, exact matching meanings and the Agency's
# accepted variant usage (2015 typography report p.54). Not a direct reading.
v=next(x for x in nodes["𠮟"].findall(".//variant") if x.attrib.get("var_type")=="ucs");assert v.text=="53F1"
assert [x.text for x in nodes["𠮟"].findall(".//meaning") if not x.attrib]==[x.text for x in nodes["叱"].findall(".//meaning") if not x.attrib]
assert k["叱"]==["sất"];variants={"𠮟":["叱",k["叱"]]}
# Three deliberately small Vietnamese search glosses, source-backed in both
# the Japanese KANJIDIC English meaning and the Thiều Chửu Vietnamese definition.
# These are not a wholesale translation of a Chinese dictionary into Japanese.
gloss={"馬":["ngựa","con ngựa"],"酒":["rượu"],"休":["nghỉ","nghỉ ngơi"]}
assert "horse" in kr["馬"][8] and "Con ngựa." in rawDef["馬"]
assert "alcohol" in kr["酒"][8] and "Rượu," in rawDef["酒"]
assert "rest" in kr["休"][8] and "Nghỉ ngơi," in rawDef["休"]
rows=[[g,k.get(g,[]),tcExact.get(g,[]),phExact.get(g,[]),variants.get(g),gloss.get(g,[])] for g in sorted(set(k)|set(tcExact)|set(phExact)|set(variants)|set(gloss),key=ord)]
union=direct|set(variants)
assert len(union)==11379 and len(joyo&union)==2136
counts={"catalogKanji":len(kr),"unihan":len(unihan),"kanjidic":len(k),"kanjidicReadingNodes":rawCount,"thieuChuu":len(tcExact),"phongSupplement":len(phExact),"variantReferences":len(variants),"unionDirect":len(direct),"unionWithVariant":len(union),"remaining":len(kr)-len(union),"joyoTotal":len(joyo),"joyoDirect":len(joyo&direct),"joyoWithVariant":len(joyo&union),"sourceRows":len(rows),"glossAliases":len(gloss)}
data={"schema":"km-vietnamese-readings-v1","baseKanjidicSHA256":H(cat),"license":"CC-BY-SA-4.0","fields":["glyph","kanjidicVietnamese","thieuChuuHanViet","phongPhanSupplement","variantReference","vietnameseGlossAliases"],"counts":counts,"sources":[{"name":"KANJIDIC2","url":"https://www.edrdg.org/wiki/KANJIDIC_Project.html","dataSha256":H(kgz),"license":"CC-BY-SA-4.0","field":"reading r_type=vietnam; Vietnamese readings in Quốc ngữ, not necessarily exclusively Hán-Việt"},{"name":"Thiều Chửu (catusf/tudien)","url":"https://github.com/catusf/tudien/tree/a7dd918ecc67de8c2d15034f885d919b9295eba4","file":"dict/TudienThienChuu.tab","dataSha256":H(tab),"license":"CC0-1.0","field":"explicit reading prefix only"},{"name":"Phong Phan (hanviet-pinyin-wordlist)","url":"https://github.com/ph0ngp/hanviet-pinyin-wordlist/tree/b9923df92c8b55f013001390e37cddd35e986dc1","file":"hanviet.csv","dataSha256":H(ph),"license":"MIT","field":"literal character, explicit single-syllable readings; missing-only supplement"},{"name":"Agency for Cultural Affairs (Japan)","url":"https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/kokugo/kokugo_59/pdf/shiryo_2.pdf#page=54","field":"attested variant usage 𠮟/叱; source reading from KANJIDIC2 叱"}],"rows":rows}
notice="""Vietnamese reading reference supplement, Kotoba Mori.
Derived dataset distributed under CC BY-SA 4.0 for KANJIDIC2 readings:
Copyright James William Breen and the Electronic Dictionary Research and Development Group.
https://www.edrdg.org/wiki/KANJIDIC_Project.html
https://www.edrdg.org/edrdg/licence.html
The exact source KANJIDIC2 snapshot is already identified by the base manifest (2026-12-27).
The r_type=vietnam field denotes Vietnamese readings in Quốc ngữ, not necessarily exclusively Hán-Việt.
Thiều Chửu Hán-Việt dictionary, catusf/tudien digitization, CC0 1.0:
https://github.com/catusf/tudien/tree/a7dd918ecc67de8c2d15034f885d919b9295eba4
Only explicit reading prefixes were extracted; 16 printed stroke-count/punctuation annotations removed.
Phong Phan, hanviet-pinyin-wordlist, MIT license, only missing direct single-syllable readings:
https://github.com/ph0ngp/hanviet-pinyin-wordlist/tree/b9923df92c8b55f013001390e37cddd35e986dc1
The complete CC0 and MIT texts are included alongside this notice.
𠮟 references the attested variant 叱, not a direct Hán-Việt reading of the separate historical form:
KANJIDIC2 ucs variant 53F1 and Japanese Agency for Cultural Affairs glyph report p.54.
https://www.bunka.go.jp/seisaku/bunkashingikai/kokugo/kokugo/kokugo_59/pdf/shiryo_2.pdf#page=54
Three limited Vietnamese gloss aliases are validated against both KANJIDIC English and Thiều Chửu:
馬 (horse), 酒 (alcohol), 休 (rest). No generated glosses for the remaining catalog.
Original glyph identities are never normalized or merged. Missing readings remain unavailable.
"""
a.out.mkdir(parents=True,exist_ok=True)
for name,b in [("vietnamese-readings.json",jbytes(data)),("VIETNAMESE-READINGS-NOTICE.txt",notice.encode("utf8")),("THIEU-CHUU-CC0.txt",cc0),("PHONG-PHAN-MIT.txt",mit)]:put(a.out/name,b);print(name,len(b),H(b))
print(json.dumps(counts,ensure_ascii=False))
