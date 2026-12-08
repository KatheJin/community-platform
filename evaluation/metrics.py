"""Retrieval metrics over graded document IDs and nearest-rank latency percentiles."""
import math

def percentile(values,p):
    ordered=sorted(values)
    return round(ordered[max(0,math.ceil(len(ordered)*p)-1)],3)
def metrics(ranked,grades):
    if not grades:
        return {"false_hit":int(bool(ranked))}
    def dcg(gains):
        return sum((2**grade-1)/math.log2(i+2) for i,grade in enumerate(gains[:10]))
    rank=next((i+1 for i,x in enumerate(ranked[:10]) if x in grades),None)
    return dict(recall5=len(set(ranked[:5])&grades.keys())/len(grades),recall10=len(set(ranked[:10])&grades.keys())/len(grades),
                mrr10=1/rank if rank else 0,ndcg10=dcg([grades.get(x,0) for x in ranked])/dcg(sorted(grades.values(),reverse=True)))
