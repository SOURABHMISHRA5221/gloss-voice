// Downsamples mic audio to 16 kHz mono floats (box filter) and posts 100 ms batches.
// Wispr Flow wants 16 kHz, 16-bit, single-channel PCM; the int16 step happens on the main thread.

const TARGET_RATE = 16000;
const BATCH = 1600;

class Pcm16k extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / TARGET_RATE;
    this.pos = 0;
    this.acc = 0;
    this.count = 0;
    this.out = new Float32Array(BATCH);
    this.n = 0;
    this.port.onmessage = (event) => {
      if (event.data === "flush") {
        this.port.postMessage(this.out.slice(0, this.n));
        this.n = 0;
        this.port.postMessage("flushed");
      }
    };
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    for (let i = 0; i < channel.length; i += 1) {
      this.acc += channel[i];
      this.count += 1;
      this.pos += 1;
      if (this.pos >= this.ratio) {
        this.pos -= this.ratio;
        this.out[this.n] = this.acc / this.count;
        this.n += 1;
        this.acc = 0;
        this.count = 0;
        if (this.n === BATCH) {
          this.port.postMessage(this.out.slice(0));
          this.n = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor("pcm16k", Pcm16k);
