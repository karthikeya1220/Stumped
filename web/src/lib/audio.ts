import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

function hapticImpact(style: ImpactStyle) {
  if (!Capacitor.isNativePlatform()) return;
  Haptics.impact({ style }).catch(() => {});
}

function hapticNotify(type: NotificationType) {
  if (!Capacitor.isNativePlatform()) return;
  Haptics.notification({ type }).catch(() => {});
}

class SoundEngine {
  enabled: boolean;
  ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  constructor() {
    this.enabled = typeof window !== 'undefined' ? localStorage.getItem('Stumped_sound') !== '0' : true;
  }

  syncPreference() {
    if (typeof window !== 'undefined') {
      this.enabled = localStorage.getItem('Stumped_sound') !== '0';
    }
    return this.enabled;
  }

  init() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private getNoiseBuffer(durationSec = 0.5): AudioBuffer | null {
    if (!this.ctx) return null;
    if (this.noiseBuffer && this.noiseBuffer.duration >= durationSec) return this.noiseBuffer;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.floor(sampleRate * durationSec);
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  private playFilteredNoise(
    type: BiquadFilterType,
    freq: number,
    q: number,
    duration: number,
    peakGain: number,
    startOffset = 0,
  ) {
    if (!this.ctx) return;
    const buffer = this.getNoiseBuffer(Math.max(0.1, duration));
    if (!buffer) return;
    const t = this.ctx.currentTime + startOffset;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t);
    filter.Q.setValueAtTime(q, t);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(peakGain, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(t);
    src.stop(t + duration + 0.01);
  }

  toggle() {
    this.enabled = !this.enabled;
    if (typeof window !== 'undefined') {
      localStorage.setItem('Stumped_sound', this.enabled ? '1' : '0');
    }
    if (this.enabled) this.click();
    return this.enabled;
  }

  /** Crisp willow / paper stamp tap for button presses. */
  click() {
    hapticImpact(ImpactStyle.Light);
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playFilteredNoise('bandpass', 1400, 2.2, 0.025, 0.06);
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, t);
    osc.frequency.exponentialRampToValueAtTime(140, t + 0.035);
    gain.gain.setValueAtTime(0.075, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.038);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.04);
  }

  /** Subtle paper rustle for modal open/close and tab switches. */
  paperFlip() {
    hapticImpact(ImpactStyle.Light);
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    this.playFilteredNoise('highpass', 2400, 0.9, 0.032, 0.045);
  }

  /** Willow-on-leather bat knock + chime for valid picks; cult rarity adds harmonic sparkle. */
  batHit(isCult = false) {
    hapticNotify(NotificationType.Success);
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // Percussive bat knock
    this.playFilteredNoise('bandpass', 950, 1.8, 0.022, 0.12);
    const body = this.ctx.createOscillator();
    const bodyGain = this.ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(220, t);
    body.frequency.exponentialRampToValueAtTime(95, t + 0.045);
    bodyGain.gain.setValueAtTime(0.11, t);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    body.connect(bodyGain);
    bodyGain.connect(this.ctx.destination);
    body.start(t);
    body.stop(t + 0.055);

    // Chime confirmation
    const notes = isCult ? [523.25, 783.99, 1046.5] : [523.25, 783.99];
    notes.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const start = t + 0.03 + idx * 0.06;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.085, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.23);
    });
  }

  /** Wooden stump rattle for wrong guesses / lost lives. */
  wicket() {
    hapticNotify(NotificationType.Error);
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [0, 0.048].forEach((offset, idx) => {
      if (!this.ctx) return;
      this.playFilteredNoise('bandpass', 620 - idx * 140, 3.0, 0.035, 0.09, offset);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const start = t + offset;
      osc.frequency.setValueAtTime(145 - idx * 30, start);
      osc.frequency.exponentialRampToValueAtTime(85, start + 0.09);
      gain.gain.setValueAtTime(0.08, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.1);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.11);
    });
  }

  success() {
    this.batHit(false);
  }

  error() {
    this.wicket();
  }

  /** Stadium crowd swell + ascending fanfare for full board wins. */
  roar() {
    hapticNotify(NotificationType.Success);
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.playFilteredNoise('bandpass', 720, 0.7, 0.45, 0.08);
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const start = t + idx * 0.07;
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.1, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.3);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(start);
      osc.stop(start + 0.32);
    });
  }
}

export const sfx = new SoundEngine();

export function launchConfetti() {
  if (typeof window === 'undefined') return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const canvas = document.getElementById('confetti-canvas') as HTMLCanvasElement | null;
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const colors = ['#1450B8', '#48963B', '#D83828', '#F2EDE2', '#1A1A1A'];
  const particles = Array.from({ length: 110 }, () => ({
    x: Math.random() * canvas.width,
    y: Math.random() * canvas.height - canvas.height,
    w: Math.random() * 9 + 4,
    h: Math.random() * 5 + 3,
    color: colors[Math.floor(Math.random() * colors.length)],
    vx: (Math.random() - 0.5) * 4,
    vy: Math.random() * 4 + 2.8,
    rot: Math.random() * 360,
    vrot: (Math.random() - 0.5) * 8,
  }));

  let frame = 0;
  function draw() {
    if (!ctx || !canvas) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vrot;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate((p.rot * Math.PI) / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    frame += 1;
    if (frame < 120) requestAnimationFrame(draw);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  draw();
}
