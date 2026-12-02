// Synthesised sound for Cinder Circuit: no audio files, everything is
// built with WebAudio oscillators and filtered noise. The context is made
// on the first key press, so a headless screenshot run stays silent.
export function makeSynth() {
  const synth = {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineFilter: null,
    engineGain: null,
    skidSrc: null,
    skidGain: null,
    muted: false,
  };

  synth.ensure = function ensure() {
    if (synth.ctx) {
      if (synth.ctx.state === 'suspended') synth.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    synth.ctx = ctx;
    synth.master = ctx.createGain();
    synth.master.gain.value = 0.5;
    synth.master.connect(ctx.destination);

    // Engine: two detuned saws through a low-pass, pitched by speed.
    synth.engineOsc = ctx.createOscillator();
    synth.engineOsc.type = 'sawtooth';
    synth.engineOsc.frequency.value = 55;
    synth.engineOsc2 = ctx.createOscillator();
    synth.engineOsc2.type = 'square';
    synth.engineOsc2.frequency.value = 82;
    synth.engineFilter = ctx.createBiquadFilter();
    synth.engineFilter.type = 'lowpass';
    synth.engineFilter.frequency.value = 700;
    synth.engineGain = ctx.createGain();
    synth.engineGain.gain.value = 0;
    synth.engineOsc.connect(synth.engineFilter);
    synth.engineOsc2.connect(synth.engineFilter);
    synth.engineFilter.connect(synth.engineGain);
    synth.engineGain.connect(synth.master);
    synth.engineOsc.start();
    synth.engineOsc2.start();

    // Skid: looped white noise through a band-pass.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    synth.skidSrc = ctx.createBufferSource();
    synth.skidSrc.buffer = buffer;
    synth.skidSrc.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 900;
    skidFilter.Q.value = 0.8;
    synth.skidGain = ctx.createGain();
    synth.skidGain.gain.value = 0;
    synth.skidSrc.connect(skidFilter);
    skidFilter.connect(synth.skidGain);
    synth.skidGain.connect(synth.master);
    synth.skidSrc.start();
  };

  synth.setEngine = function setEngine(speed01, drifting, racing) {
    if (!synth.ctx || synth.muted) return;
    const t = synth.ctx.currentTime;
    const target = racing ? 0.05 + speed01 * 0.075 : 0;
    synth.engineGain.gain.setTargetAtTime(target, t, 0.08);
    const freq = 52 + speed01 * 165;
    synth.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
    synth.engineOsc2.frequency.setTargetAtTime(freq * 1.494, t, 0.06);
    synth.engineFilter.frequency.setTargetAtTime(500 + speed01 * 1800, t, 0.1);
    synth.skidGain.gain.setTargetAtTime(drifting ? 0.11 : 0, t, 0.05);
  };

  synth.blip = function blip(freq, dur, type, vol) {
    if (!synth.ctx || synth.muted) return;
    const ctx = synth.ctx;
    const osc = ctx.createOscillator();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol || 0.22, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(gain);
    gain.connect(synth.master);
    osc.start();
    osc.stop(ctx.currentTime + dur);
  };

  synth.countdownBeep = function countdownBeep(final) {
    synth.blip(final ? 880 : 440, final ? 0.45 : 0.16, 'square', 0.18);
  };

  synth.lapBeep = function lapBeep() {
    synth.blip(660, 0.12, 'sine', 0.22);
    setTimeout(() => synth.blip(990, 0.18, 'sine', 0.22), 110);
  };

  synth.fanfare = function fanfare() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((freq, i) => {
      setTimeout(() => synth.blip(freq, 0.3, 'triangle', 0.25), i * 130);
    });
  };

  synth.setMuted = function setMuted(muted) {
    synth.muted = muted;
    if (synth.master) synth.master.gain.value = muted ? 0 : 0.5;
  };

  return synth;
}
