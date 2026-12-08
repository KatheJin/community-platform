"""Local CPU-only E5 inference. No Hub client, remote code, text logging or request cache."""
import json
import os
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

LOCK=json.loads(Path(__file__).with_name("model.lock.json").read_text())
WINDOW=192
OVERLAP=32

class Encoder:
    def __init__(self, directory):
        self.tokenizer=Tokenizer.from_file(str(directory/"tokenizer.json"))
        self.tokenizer.no_padding()
        self.tokenizer.no_truncation()
        self.bos,self.eos=self.tokenizer.encode("").ids
        self.pad=self.tokenizer.token_to_id("<pad>")
        if self.pad is None:
            self.pad=self.tokenizer.token_to_id("[PAD]")
        options=ort.SessionOptions()
        options.intra_op_num_threads=int(os.environ.get("E5_THREADS","2"))
        options.inter_op_num_threads=1
        self.session=ort.InferenceSession(str(directory/"model.onnx"),options,providers=["CPUExecutionProvider"])
        self.input_names={item.name for item in self.session.get_inputs()}

    def encode(self, kind, text):
        if kind not in ("query","passage") or not isinstance(text,str) or not text.strip() or len(text)>17000:
            raise ValueError("Invalid input")
        prefix=self.tokenizer.encode(kind+":",add_special_tokens=False).ids
        ids=self.tokenizer.encode(kind+": "+text.strip(),add_special_tokens=False).ids
        if ids[:len(prefix)]!=prefix:
            raise ValueError("Prefix contract mismatch")
        content=ids[len(prefix):]
        capacity=WINDOW-len(prefix)-2
        segments=[]
        start=0
        while True:
            segments.append([self.bos,*prefix,*content[start:start+capacity],self.eos])
            if kind=="query" or start+capacity>=len(content):
                break
            start+=capacity-OVERLAP
        result=[]
        for offset in range(0,len(segments),8):
            batch=segments[offset:offset+8]
            width=max(map(len,batch))
            tokens=np.full((len(batch),width),self.pad,dtype=np.int64)
            mask=np.zeros_like(tokens)
            for row,segment in enumerate(batch):
                tokens[row,:len(segment)]=segment
                mask[row,:len(segment)]=1
            inputs={"input_ids":tokens,"attention_mask":mask,"token_type_ids":np.zeros_like(tokens)}
            hidden=self.session.run(None,{k:inputs[k] for k in self.input_names})[0]
            pooled=(hidden*mask[:,:,None]).sum(axis=1)/mask.sum(axis=1)[:,None]
            vectors=pooled/np.linalg.norm(pooled,axis=1,keepdims=True)
            if vectors.shape!=(len(batch),LOCK["dimensions"]) or not np.isfinite(vectors).all():
                raise ValueError("Invalid model output")
            result.extend(vectors.astype(np.float32).tolist())
        return result

class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def do_POST(self):
        if self.path!="/encode" or self.headers.get("X-Local-Encoder")!="1" or self.headers.get("Origin"):
            self.send_error(403)
            return
        try:
            length=int(self.headers.get("Content-Length","0"))
            if not 0<length<=160000:
                raise ValueError()
            data=json.loads(self.rfile.read(length))
            result={"model":LOCK["contract"],"vectors":self.server.encoder.encode(data["kind"],data["text"])}
            encoded=json.dumps(result,separators=(",",":"),allow_nan=False).encode()
        except (ValueError,KeyError,TypeError,RuntimeError):
            self.send_error(400)
            return
        self.send_response(200)
        self.send_header("Content-Type","application/json")
        self.send_header("Content-Length",str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

if __name__=="__main__":
    server=HTTPServer(("127.0.0.1",18394),Handler)
    server.encoder=Encoder(Path(sys.argv[1]))
    server.serve_forever()
