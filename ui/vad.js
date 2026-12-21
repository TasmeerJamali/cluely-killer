// Cuts a stream of sound into stretches of speech for Whisper, by loudness alone: a stretch starts
// when a 30 ms frame rises above startDb, and ends once the sound has stayed under stopDb for hangMs.
// Two frames before the start are kept, so the first sound of a word is not clipped. A stretch
// shorter than minMs is a click, not speech; one longer than maxMs is closed and the next one carries
// on. Plain code with no browser APIs, so the ears page and the tests share it.
//   createSegmenter({ onPiece }) -> { push(samples, atMs), flush() }
//   onPiece({ samples: Float32Array, start: ms, end: ms })
export function createSegmenter({ rate = 16000, frameMs = 30, startDb = -45, stopDb = -52, hangMs = 700, minMs = 600, maxMs = 15000, prerollFrames = 2, onPreview, onPiece = () => {} } = {}) {
  const frameLen = Math.round(rate * frameMs / 1000);
  let carry = new Float32Array(0); // samples not yet a whole frame
  let carryAt = null;              // the time of carry[0], or of the next sample when carry is empty
  let before = [];                 // the last few quiet frames, kept for the start of the next stretch
  let cur = null;                  // { frames: [Float32Array], start, lastVoiced }

  const level = (f) => {
    let sum = 0;
    for (let i = 0; i < f.length; i++) sum += f[i] * f[i];
    const rms = Math.sqrt(sum / f.length);
    return rms > 0 ? 20 * Math.log10(rms) : -Infinity;
  };

  function snapshot(endMs) {
    const keep = Math.round((endMs - cur.start) / frameMs);
    const frames = cur.frames.slice(0, keep), samples = new Float32Array(frames.length * frameLen);
    frames.forEach((f, i) => samples.set(f, i * frameLen));
    return { samples, start: cur.start, end: cur.start + frames.length * frameMs };
  }

  function close(endMs, carryOn) {
    if (endMs - cur.start >= minMs) onPiece(cur.preview || snapshot(endMs));
    cur = carryOn ? { frames: [], start: endMs, lastVoiced: endMs } : null;
  }

  function frame(f, at) {
    const db = level(f), end = at + frameMs;
    if (!cur) {
      if (db >= startDb) {
        cur = { frames: [...before.map((b) => b.f), f], start: before.length ? before[0].at : at, lastVoiced: end };
        before = [];
      } else {
        before.push({ f, at });
        if (before.length > prerollFrames) before.shift();
      }
      return;
    }
    cur.frames.push(f);
    if (db >= stopDb) {
      cur.lastVoiced = end;
      cur.preview = null;
    }
    // Overlap local recognition with silence. Only close() publishes a
    // question. A new voiced frame invalidates that exact audio snapshot.
    if (onPreview && !cur.preview && end - cur.lastVoiced >= 120
        && cur.lastVoiced - cur.start >= minMs) {
      cur.preview = snapshot(cur.lastVoiced);
      onPreview(cur.preview);
    }
    if (end - cur.lastVoiced >= hangMs) close(cur.lastVoiced, false);
    else if (end - cur.start >= maxMs && db >= stopDb) close(end, true);
  }

  return {
    push(samples, atMs) {
      if (carryAt === null || !carry.length) carryAt = atMs - (carry.length * 1000) / rate;
      const all = carry.length ? new Float32Array(carry.length + samples.length) : samples;
      if (carry.length) { all.set(carry); all.set(samples, carry.length); }
      let i = 0;
      for (; i + frameLen <= all.length; i += frameLen) frame(all.slice(i, i + frameLen), carryAt + (i * 1000) / rate);
      carry = all.slice(i);
      carryAt += (i * 1000) / rate;
    },
    flush() {
      if (cur) close(cur.lastVoiced, false);
      before = [];
      carry = new Float32Array(0);
      carryAt = null;
    },
  };
}
