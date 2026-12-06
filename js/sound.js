import { storage } from './storage.js';

let audioContext;

function getAudioContext() {
  const AudioContextConstructor = window.AudioContext ?? window.webkitAudioContext;
  if (!AudioContextConstructor) return null;
  audioContext ??= new AudioContextConstructor();
  return audioContext;
}

function tone(context, frequency, start, duration, volume = 0.045, type = 'sine') {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(start);
  oscillator.stop(start + duration + 0.02);
}

export const sound = {
  enabled() {
    return storage.getState().soundEnabled;
  },
  setEnabled(enabled) {
    return storage.setSoundEnabled(enabled);
  },
  async play(effect) {
    if (!this.enabled()) return false;
    try {
      const context = getAudioContext();
      if (!context) return false;
      if (context.state === 'suspended') await context.resume();
      const start = context.currentTime + 0.01;
      if (effect === 'correct') {
        tone(context, 523.25, start, 0.12);
        tone(context, 659.25, start + 0.09, 0.16);
      } else if (effect === 'incorrect') {
        tone(context, 220, start, 0.18, 0.035);
      } else if (effect === 'unlock' || effect === 'session') {
        tone(context, 440, start, 0.12);
        tone(context, 554.37, start + 0.08, 0.12);
        tone(context, 659.25, start + 0.16, 0.2);
      } else if (effect === 'click') {
        tone(context, 720, start, 0.035, 0.018, 'triangle');
      }
      return true;
    } catch (error) {
      console.warn('Efek suara tidak dapat diputar.', error);
      return false;
    }
  },
};
