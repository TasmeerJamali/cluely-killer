// Small mono frames reduce the time between a pause and a draft question.
class EarsTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(960);
    this.n = 0;
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input.length) {
      const a = input[0], b = input[1] || a;
      for (let i = 0; i < a.length; i++) {
        this.block[this.n++] = (a[i] + b[i]) / 2;
        if (this.n === this.block.length) {
          this.port.postMessage(this.block, [this.block.buffer]);
          this.block = new Float32Array(960);
          this.n = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor("neo-ears-tap", EarsTap);
