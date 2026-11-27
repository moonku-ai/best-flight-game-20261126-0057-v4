// Sound: WebAudio synth engine hum + wind, plus real earshot SFX files.
// Audio starts on the first user gesture; screenshot mode stays muted.
const SFX = {
  gate: 'sounds/gate.ogg',
  drop: 'sounds/drop.ogg',
  thud: 'sounds/thud.ogg',
  pickup: 'sounds/pickup.ogg',
  alarm: 'sounds/alarm.ogg',
  win: 'sounds/win.ogg',
};

export function createSound() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windSrc = null;
  let windGain = null;
  let muted = false;
  const players = {};

  function ensure() {
    if (ctx) return;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      windSrc = ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 500;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter).connect(windGain).connect(ctx.destination);
      windSrc.start();
    } catch {
      ctx = null;
    }
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') void ctx.resume(); },
    setMuted(m) {
      muted = m;
      if (engineGain) engineGain.gain.value = 0;
      if (windGain) windGain.gain.value = 0;
    },
    get muted() { return muted; },
    update(sim) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      engineOsc.frequency.setTargetAtTime(55 + sim.speed * 1.1 + sim.throttle * 25, t, 0.1);
      engineGain.gain.setTargetAtTime(sim.airborne ? 0.05 + sim.throttle * 0.05 : 0.03, t, 0.1);
      windGain.gain.setTargetAtTime(sim.airborne ? Math.min(0.09, sim.speed * 0.0012) : 0, t, 0.2);
    },
    play(name) {
      if (muted) return;
      ensure();
      if (!ctx) return;
      try {
        if (!players[name]) {
          const audio = new Audio(SFX[name]);
          audio.preload = 'auto';
          players[name] = audio;
        }
        const a = players[name];
        a.currentTime = 0;
        void a.play().catch(() => {});
      } catch { /* sound is optional */ }
    },
  };
}
