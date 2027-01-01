export function finalizeStream(rec,stream){
 stream.acceptWaveform(16000,new Float32Array(16000));stream.inputFinished()
 while(rec.isReady(stream))rec.decode(stream)
 return (rec.getResult(stream).text||'').trim()
}
// Ignore only digital silence for a new hypothesis, never alter samples fed to
// the network. A real sample above one signed-16-bit quantization step counts.
export function signalSinceEndpoint(){let signal=false;return {
 observe(samples){if(signal)return;for(let i=0;i<samples.length;i++){if(Math.abs(samples[i])>1/32768){signal=true;return}}},
 audible:()=>signal,reset(){signal=false}
}}
