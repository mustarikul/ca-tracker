let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as {webkitAudioContext?: typeof AudioContext}).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

/**
 * Plays a soft, warm three-note ascending harmonic chime (C5 -> E5 -> G5 -> C6)
 * inspired by a singing bowl / acoustic marimba — gentle enough for libraries and quiet rooms.
 */
export function playGentleCompletionChime(): void {
  // On Android APK, play strictly on the Call audio channel (USAGE_VOICE_COMMUNICATION)
  if (typeof window !== 'undefined' && window.CATrackerBridge?.playCallChannelChime) {
    try {
      window.CATrackerBridge.playCallChannelChime();
      return;
    } catch {
      // fall through to Web Audio fallback
    }
  }

  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime + 0.03;
    const notes = [
      {freq: 523.25, delay: 0.0, dur: 1.55, peak: 0.11}, // C5
      {freq: 659.25, delay: 0.22, dur: 1.65, peak: 0.10}, // E5
      {freq: 783.99, delay: 0.44, dur: 1.85, peak: 0.10}, // G5
      {freq: 1046.5, delay: 0.68, dur: 2.2, peak: 0.075}, // C6
    ];

    for (const note of notes) {
      const start = now + note.delay;

      // Fundamental warm sine
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, start);

      // Subtle upper harmonic shimmer
      const harmonic = ctx.createOscillator();
      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(note.freq * 2, start);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(note.peak, start + 0.035);
      env.gain.exponentialRampToValueAtTime(0.0001, start + note.dur);

      const harmGain = ctx.createGain();
      harmGain.gain.setValueAtTime(0.0001, start);
      harmGain.gain.exponentialRampToValueAtTime(note.peak * 0.18, start + 0.025);
      harmGain.gain.exponentialRampToValueAtTime(0.0001, start + note.dur * 0.55);

      osc.connect(env);
      harmonic.connect(harmGain);
      harmGain.connect(env);
      env.connect(ctx.destination);

      osc.start(start);
      harmonic.start(start);
      osc.stop(start + note.dur + 0.05);
      harmonic.stop(start + note.dur + 0.05);
    }
  } catch {
    // Audio playback safely ignored if blocked
  }
}
