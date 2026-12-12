/** Short alert tone generated locally; no audio file is cached or downloaded. */

type AudioContextConstructor = typeof AudioContext;

export function playNewBookingChime(): boolean {
  if (typeof window === 'undefined') return false;

  const audioWindow = window as Window & { webkitAudioContext?: AudioContextConstructor };
  const AudioContextClass = window.AudioContext ?? audioWindow.webkitAudioContext;
  if (!AudioContextClass) return false;

  try {
    const context = new AudioContextClass();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const now = context.currentTime;

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.onended = () => {
      void context.close();
    };
    oscillator.start(now);
    oscillator.stop(now + 0.24);
    return true;
  } catch {
    return false;
  }
}
