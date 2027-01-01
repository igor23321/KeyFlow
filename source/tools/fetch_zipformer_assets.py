"""Release-stage helper. Only authorized build hosts fetch these pinned inputs; no third-party requests from a user's browser. Run from extracted project root."""
from pathlib import Path
import argparse,urllib.request,shutil,tempfile,subprocess,sys
p=argparse.ArgumentParser();p.add_argument('--cache',type=Path);args=p.parse_args()
model='https://huggingface.co/pkufool/icefall-asr-zipformer-streaming-wenetspeech-20230615/resolve/25585345e5c2d0e243996d99162b453905d3738d/'
with tempfile.TemporaryDirectory() as td:
 root=args.cache or Path(td);root.mkdir(exist_ok=True,parents=True);w=root/'weights';w.mkdir(exist_ok=True)
 urls={'exp/encoder-epoch-12-avg-4-chunk-16-left-128.int8.onnx','exp/decoder-epoch-12-avg-4-chunk-16-left-128.onnx','exp/joiner-epoch-12-avg-4-chunk-16-left-128.int8.onnx','data/lang_char/tokens.txt'}
 assets=[(model+u,w/u.split('/')[-1]) for u in sorted(urls)];npm=root/'sherpa.tgz';path=root/'path-browserify.tgz';assets += [('https://registry.npmjs.org/sherpa-onnx/-/sherpa-onnx-1.12.25.tgz',npm),('https://registry.npmjs.org/path-browserify/-/path-browserify-1.0.1.tgz',path)]
 for url,dst in assets:
  if dst.exists():continue
  with urllib.request.urlopen(url,timeout=120) as resp,dst.with_suffix('.partial').open('wb') as f:shutil.copyfileobj(resp,f)
  dst.with_suffix('.partial').replace(dst)
 subprocess.run([sys.executable,str(Path(__file__).with_name('package_zipformer.py')),str(w),str(npm),str(path)],check=True)
