/* Subtle Web Audio game foley (zero external audio files needed) */
window.QuizAudio = (() => {
  let ctx = null;
  let enabled = true;

  try {
    const saved = localStorage.getItem('rq_sound');
    if (saved === '0') enabled = false;
  } catch {}

  function ensure() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, type = 'triangle', vol = 0.08, delay = 0, endFreq = null) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  return {
    isEnabled: () => enabled,
    toggle() {
      enabled = !enabled;
      try { localStorage.setItem('rq_sound', enabled ? '1' : '0'); } catch {}
      if (enabled) this.click();
      return enabled;
    },
    click() {
      tone(520, 0.045, 'triangle', 0.045, 0, 410);
    },
    flip() {
      tone(280, 0.06, 'sine', 0.04, 0, 460);
    },
    correct() {
      tone(523.25, 0.14, 'triangle', 0.075, 0);
      tone(659.25, 0.22, 'triangle', 0.075, 0.075);
    },
    perfect() {
      tone(523.25, 0.12, 'triangle', 0.075, 0);
      tone(659.25, 0.14, 'triangle', 0.075, 0.07);
      tone(783.99, 0.16, 'triangle', 0.08, 0.14);
      tone(1046.5, 0.28, 'sine', 0.07, 0.21);
    },
    partial() {
      tone(440, 0.12, 'triangle', 0.065, 0);
      tone(523.25, 0.16, 'triangle', 0.06, 0.08);
    },
    miss() {
      tone(220, 0.16, 'sawtooth', 0.045, 0, 165);
      tone(160, 0.22, 'triangle', 0.055, 0.09, 130);
    },
    finish() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.26, 'triangle', 0.07, i * 0.09));
    }
  };
})();
