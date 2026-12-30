// Mono input, 16 kHz. Send only 50 ms blocks to the main thread, never monitor the mic.
class PCMRecorder extends AudioWorkletProcessor {
  constructor() {
    super();
    this.port.onmessage = () => {
      this.stopped = true;
    };
    this.samples = new Int16Array(800);
    this.index = 0;
    this.phase = this.sum = this.count = 0;
  }
  process(inputs) {
    if (this.stopped) return false;
    const channel = inputs[0]?.[0];
    if (channel)
      for (const sample of channel) {
        this.sum += sample;
        this.count++;
        this.phase += 16000;
        if (this.phase < sampleRate) continue;
        this.phase -= sampleRate;
        this.samples[this.index++] = Math.round(
          Math.max(-1, Math.min(1, this.sum / this.count)) * 32767,
        );
        this.sum = this.count = 0;
        if (this.index === 800) {
          this.port.postMessage(this.samples, [this.samples.buffer]);
          this.samples = new Int16Array(800);
          this.index = 0;
        }
      }
    return true;
  }
}
registerProcessor("nexo-pcm", PCMRecorder);
