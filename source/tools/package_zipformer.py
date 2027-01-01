"""Build static KeyFlow assets, offline given the official model files and sherpa-onnx@1.12.25 npm archive."""
from pathlib import Path
import hashlib,sys,tarfile,json,base64
out=Path(__file__).resolve().parents[1]/'dist/speech/zip-v1';out.mkdir(parents=True,exist_ok=True)
weights=Path(sys.argv[1]);npm=Path(sys.argv[2]); md=lambda b:hashlib.sha256(b).hexdigest()
assert base64.b64encode(hashlib.sha512(npm.read_bytes()).digest()).decode()=='7+S1cIPVmcnYD754qeuMvSYwDg+4XkOV0BVCTQjbn5ghS48v4wrvzSfh9BaopIM4ceWYUBwqA9L3n/4NfS0ZaA=='
f={}
def chunk(n,data):
 parts=[]
 for i in range(0,len(data),7000000):
  b=data[i:i+7000000];name=n+'-'+str(i//7000000).zfill(2)+'.bin';(out/name).write_bytes(b);parts.append(dict(name=name,size=len(b),sha256=md(b)))
 f[n]=dict(size=len(data),sha256=md(data),parts=parts)
pathpkg=Path(sys.argv[3]);assert md(pathpkg.read_bytes())=='74ad6965c6f8cb61d17b1798d48095c3238eca5707b517640a12150f17b8f93d'
with tarfile.open(pathpkg) as t:
 js_path=t.extractfile('package/index.js').read()
 license=t.extractfile('package/LICENSE').read()
 assert js_path.count(b'process.cwd()')>=1
 js_path=b'(function(){ const module={exports:{}}; const process={cwd:()=>"/"};\n'+js_path+b'\nreturn module.exports})()'
 (out/'path-LICENSE.txt').write_bytes(license)
with tarfile.open(npm) as t:
 def extract(n):return t.extractfile('package/'+n).read()
 js=extract('sherpa-onnx-wasm-nodejs.js');old=b'else{throw new Error("NODERAWFS is currently only supported on Node.js environment.")}'
 assert js.count(old)==1
 # Browser uses built-in Emscripten MEMFS, never host Node FS. Native WASM unchanged.
 assert js.count(b'var PATH=')==1;js=js.replace(b'var PATH=',b'if(!ENVIRONMENT_IS_NODE)nodePath='+js_path+b';var PATH=');
 (out/'runtime.js').write_bytes(b'/* KeyFlow browser port: keep Emscripten MEMFS in workers, omit Node host FS check. */\n'+js.replace(old,b''))
 (out/'api.js').write_bytes(extract('sherpa-onnx-asr.js'));chunk('wasm',extract('sherpa-onnx-wasm-nodejs.wasm'))
for n,sha in {'encoder':'e56efb02f33c6b050dacace54d262ffe40487fc18b4e8139a5c5a52baa12d8a9','decoder':'3e666f0938879bb931dfb8216942270f8148a24ce23e8b555915e16d5139255a','joiner':'e83d53ba61442128c165d001946ffebdb4580aa14d280e58899f006046f5593d','tokens':'8b294db9045d6e5f94647f4c1eec1af4da143a75053c399611444b378ff966ac'}.items():
 p=next(weights.glob(n+'*'));b=p.read_bytes();assert md(b)==sha,p;chunk(n,b)
(out/'manifest.json').write_text(json.dumps({'version':'kf-zip-0615-ms1','files':f},indent=2)+'\n');print({k:v['size'] for k,v in f.items()})
