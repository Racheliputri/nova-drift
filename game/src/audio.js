// audio.js — every sound is synthesized with WebAudio, so the game ships
// no audio files at all. Nothing plays until the player first presses a key
// or clicks, which is when browsers allow audio to start.

export function createAudio() {
  let ctx = null;
  let master = null;
  let muted = false;
  let drone = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
      startDrone();
      return true;
    } catch {
      return false;
    }
  }

  function startDrone() {
    if (!ctx || drone) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 55;
    gain.gain.value = 0.035;
    const osc2 = ctx.createOscillator();
    const gain2 = ctx.createGain();
    osc2.type = 'triangle';
    osc2.frequency.value = 82.5;
    gain2.gain.value = 0.015;
    osc.connect(gain).connect(master);
    osc2.connect(gain2).connect(master);
    osc.start();
    osc2.start();
    drone = { osc, osc2 };
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure() || muted) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol || 0.15, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() { return muted; },
    scan() { tone(880, 0.35, 'sine', 0.12, 1320); tone(1320, 0.3, 'sine', 0.08, 1760); },
    harvest() { tone(520, 0.12, 'square', 0.08); setTimeout(() => tone(660, 0.12, 'square', 0.08), 90); },
    pickup() { tone(740, 0.15, 'sine', 0.12, 1180); },
    thud() { tone(120, 0.25, 'sawtooth', 0.18, 60); },
    sell() { tone(660, 0.12, 'sine', 0.12); setTimeout(() => tone(880, 0.18, 'sine', 0.12), 110); },
    complete() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'sine', 0.14), i * 140));
    },
    gameOver() {
      [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.35, 'triangle', 0.12), i * 170));
    },
  };
}
