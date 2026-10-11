// Original, self-contained percussion: no downloads or microphone access.
export const BOOM_DURATION = 0.74;
export const BOOM_BEAT_GAP = 0.18;

export function synthesizeBoomBoom(sampleRate = 44100) {
  if (!Number.isFinite(sampleRate) || sampleRate < 8000 || sampleRate > 192000) {
    throw new RangeError('Unsupported audio sample rate');
  }
  const pcm = new Float32Array(Math.ceil(sampleRate * BOOM_DURATION));
  let seed = 0x426f6f6d;
  const random = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 0x100000000 * 2 - 1;
  };

  for (let beat = 0; beat < 2; beat += 1) {
    const offset = Math.round(beat * BOOM_BEAT_GAP * sampleRate);
    let bodyPhase = 0;
    let texture = 0;
    for (let i = 0; offset + i < pcm.length; i += 1) {
      const t = i / sampleRate;
      // Fast downward pitch gives a soft comic-book punch instead of a sharp beep.
      const pitch = 57 + 103 * Math.exp(-t * 35);
      bodyPhase += 2 * Math.PI * pitch / sampleRate;
      const attack = Math.min(1, t / 0.003);
      const release = Math.min(1, Math.max(0, (0.54 - t) / 0.05));
      texture += (random() - texture) * (1 - Math.exp(-2 * Math.PI * 1600 / sampleRate));
      const body = Math.sin(bodyPhase) * Math.exp(-t * 15) * 0.58;
      const knock = Math.sin(bodyPhase * 2.37) * Math.exp(-t * 40) * 0.09;
      const air = texture * Math.exp(-t * 28) * 0.18;
      pcm[offset + i] += (body + knock + air) * attack * release * (beat ? 0.95 : 1);
    }
  }

  let peak = 0;
  for (const value of pcm) peak = Math.max(peak, Math.abs(value));
  const scale = peak ? 0.56 / peak : 1;
  for (let i = 0; i < pcm.length; i += 1) pcm[i] *= scale;
  return pcm;
}

/** play() is called directly by the pointer/keyboard gesture; resolves to success. */
export function createBoomSound({ AudioContext = globalThis.AudioContext || globalThis.webkitAudioContext } = {}) {
  let context;
  let gain;
  let buffer;
  let source;
  let muted = false;
  let disposed = false;
  let generation = 0;

  function stop() {
    if (!source) return;
    const previous = source;
    source = undefined;
    try { previous.stop(); } catch { /* Already ended. */ }
    try { previous.disconnect(); } catch { /* Context may have closed. */ }
  }

  return {
    async play() {
      const request = ++generation;
      stop();
      if (muted || disposed || !AudioContext) return false;
      try {
        if (!context) {
          context = new AudioContext();
          gain = context.createGain();
          gain.gain.value = 0.48;
          gain.connect(context.destination);
        }
        // Call resume before the first await so browser gesture authorization is kept.
        if (context.state === 'suspended' || context.state === 'interrupted') await context.resume();
        if (request !== generation || muted || disposed || context.state !== 'running') return false;
        if (!buffer) {
          const pcm = synthesizeBoomBoom(context.sampleRate);
          buffer = context.createBuffer(1, pcm.length, context.sampleRate);
          buffer.copyToChannel(pcm, 0);
        }
        gain.gain.value = 0.48;
        const next = context.createBufferSource();
        next.buffer = buffer;
        next.connect(gain);
        next.onended = () => {
          next.disconnect();
          if (source === next) source = undefined;
        };
        source = next;
        next.start();
        return true;
      } catch {
        if (request === generation) stop();
        return false;
      }
    },
    setMuted(value) {
      muted = Boolean(value);
      if (muted) {
        generation += 1;
        if (gain) gain.gain.value = 0;
        stop();
      }
    },
    dispose() {
      disposed = true;
      generation += 1;
      stop();
      if (gain) {
        try { gain.disconnect(); } catch { /* Already disconnected. */ }
      }
      try { context?.close()?.catch(() => {}); } catch { /* No active context. */ }
    },
  };
}
