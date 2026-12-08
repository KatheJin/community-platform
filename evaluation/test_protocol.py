import math
import unittest
from corpus import dataset
from metrics import metrics, percentile

class EvaluationProtocol(unittest.TestCase):
    def test_perfect_and_incomplete_rankings(self):
        grades={"a":2,"b":1}
        self.assertEqual(metrics(["a","b"],grades),dict(recall5=1,recall10=1,mrr10=1,ndcg10=1))
        partial=metrics(["noise","b"],grades)
        self.assertEqual(partial["recall10"],0.5)
        self.assertEqual(partial["mrr10"],0.5)
        self.assertAlmostEqual(partial["ndcg10"],(1/math.log2(3))/(3+1/math.log2(3)))
        self.assertEqual(metrics(["x"],{}),{"false_hit":1})
        self.assertEqual(metrics([],{}),{"false_hit":0})
        self.assertEqual(percentile(range(1,101),.95),95)
    def test_corpus_splits_and_cross_language_labels(self):
        docs,queries=dataset()
        self.assertEqual(len(docs),72)
        self.assertEqual(len(queries),150)
        self.assertEqual(len(set(q["id"] for q in queries)),150)
        self.assertEqual(sum(q["split"]=="test" for q in queries),111)
        topics={}
        for q in queries:
            self.assertTrue(set(q["grades"])<=docs.keys())
            if q["kind"]=="unrelated": continue
            topic=q["id"].rsplit("-",1)[0]
            self.assertEqual(topics.setdefault(topic,q["split"]),q["split"])
        self.assertEqual({(q["source"],q["target"]) for q in queries if q["kind"]=="cross-language"},
                         {(s,t) for s in ("en","zh","ja") for t in ("en","zh","ja") if s!=t})

if __name__=="__main__":
    unittest.main()
