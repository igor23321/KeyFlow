class Capture extends AudioWorkletProcessor {
  constructor(){super();this.buf=new Float32Array(2048);this.count=0}
  process(inputs){
    const data=inputs[0]?.[0]
    if(data){
      for(const x of data){
        this.buf[this.count++]=x
        if(this.count===this.buf.length){this.port.postMessage(this.buf);this.count=0}
      }
    }
    return true
  }
}
registerProcessor('keyflow-capture',Capture)
