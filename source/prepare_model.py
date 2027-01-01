"""Repackage an extracted Vosk small Chinese model and vosk-browser 0.0.8 from npm."""
import re,base64,sys
from pathlib import Path
src=Path(sys.argv[1]).read_text()
rx=r"(var WorkerFactory = createBase64WorkerFactory\(')([^']+)"
w=base64.b64decode(re.search(rx,src)[2]).decode().replace('\r\n','\n')
for old,new in [('this.Vosk.FS.mount(this.Vosk.IDBFS, {}, storagePath);',''),('return this.Vosk.syncFilesystem(true);','return true;'),('return this.Vosk.syncFilesystem(false);','return true;'),('new URL(modelUrl, location.href.replace(/^blob:/, ""))','new URL(URL.createObjectURL(modelUrl))'),(r'modelUrl.replace(/[\W]/g, "_")','"cn"'),('this.logger.debug(JSON.stringify(message));',''),('result: JSON.parse(finalResult),','completed: true, result: JSON.parse(finalResult),')]:
    assert old in w,old
    w=w.replace(old,new)
src=re.sub(rx,lambda m:m.group(1)+base64.b64encode(w.encode()).decode(),src)
Path('dist/speech/engine.js').write_text('/* vosk-browser 0.0.8 • Apache 2.0 • modified for local Blob input and explicit end-of-stream */\n'+src)
