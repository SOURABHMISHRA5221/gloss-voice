// AudioWorklet for the Wispr Flow engine: downsamples mic audio to 16 kHz mono floats and posts
// 100 ms batches to the main thread, which converts them to int16 PCM packets (see wispr.js).
// On "flush" it posts whatever is left, then "flushed".

const TARGET_RATE = 16000;
const BATCH = 1600; // 100 ms at 16 kHz

class GlossPcm16k extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = Math.max(1, sampleRate / TARGET_RATE);
    this.phase = 0;
    this.sum = 0;
    this.count = 0;
    this.batch = new Float32Array(BATCH);
    this.filled = 0;
    this.port.onmessage = (event) => {
      if (event.data !== "flush") return;
      if (this.filled) this.post(this.batch.slice(0, this.filled));
      this.batch = new Float32Array(BATCH);
      this.filled = 0;
      this.port.postMessage("flushed");
    };
  }

  post(samples) {
    this.port.postMessage(samples, [samples.buffer]);
  }

  // Box-filter decimation: average the input samples that fall in each output sample's window.
  process(inputs) {
    const channel = inputs[0] && inputs[0][0];
    if (!channel) return true;
    for (let i = 0; i < channel.length; i += 1) {
      this.sum += channel[i];
      this.count += 1;
      this.phase += 1;
      if (this.phase < this.step) continue;
      this.phase -= this.step;
      this.batch[this.filled] = this.sum / this.count;
      this.filled += 1;
      this.sum = 0;
      this.count = 0;
      if (this.filled === BATCH) {
        this.post(this.batch);
        this.batch = new Float32Array(BATCH);
        this.filled = 0;
      }
    }
    return true;
  }
}

registerProcessor("gloss-pcm16k", GlossPcm16k);
