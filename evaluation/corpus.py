"""Versioned synthetic judgements. No production records or human relevance assessments."""
import csv
from pathlib import Path

NEGATIVES=[
    ("en","Which moons orbit Neptune?"),("zh","哪种矿石可以提炼钨？"),("ja","平安時代の和歌の特徴は？"),
    ("en","How is a violin bow rehaired?"),("zh","如何分辨沉积岩和变质岩？"),("ja","木版画の版木を彫るには？")]
def dataset():
    docs={}; queries=[]
    with Path(__file__).with_name("topics.tsv").open(encoding="utf8") as stream:
        topics=list(csv.DictReader(stream,delimiter="|"))
    for i,r in enumerate(topics):
        topic=r["topic"]; lang=r["target"]; split="dev" if i%4==0 else "test"
        main,partial=topic+"-main",topic+"-partial"
        docs[main]=(r["title"],r["body"],lang)
        docs[partial]=(r["partial_title"],r["partial_body"],lang)
        for src in ("en","zh","ja"):
            queries.append(dict(id=topic+"-"+src,text=r[src],source=src,target=lang,split=split,
                                kind="same-paraphrase" if src==lang else "cross-language",grades={main:2,partial:1}))
        queries.append(dict(id=topic+"-term",text=r["extra"],source=lang,target=lang,split=split,
                            kind=r["type"],grades={}))
    for q in queries:
        if q["kind"] in ("exact","substring"):
            q["grades"]={key:2 for key,(title,body,_) in docs.items() if q["text"].casefold() in (title+" "+body).casefold()}
            assert q["grades"],q["id"]
    for i,(src,text) in enumerate(NEGATIVES):
        queries.append(dict(id=f"unrelated-{i}",text=text,source=src,target="none",split="dev" if i<3 else "test",kind="unrelated",grades={}))
    return docs,queries
