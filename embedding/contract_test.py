import sys
from pathlib import Path
import numpy as np
from runtime import Encoder

encoder=Encoder(Path(sys.argv[1]))
q=np.array(encoder.encode("query","How can I fix a punctured bicycle tyre?"))
p=np.array(encoder.encode("passage","パンクした自転車のタイヤを修理する方法"))
negative=np.array(encoder.encode("passage","烤苹果派时先把面团冷藏。"))
assert q.shape==p.shape==negative.shape==(1,384)
assert np.allclose(np.linalg.norm(q,axis=1),1,atol=1e-5)
assert (q@p.T).item()>(q@negative.T).item()
chunks=np.array(encoder.encode("passage","Bicycle repair. "*320))
assert len(chunks)>1 and np.allclose(np.linalg.norm(chunks,axis=1),1,atol=1e-5)
print("Real ONNX contract passed: 384 dimensions, unit norm, cross-language ordering and multiple chunks.")
