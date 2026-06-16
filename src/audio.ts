import { reactive } from 'vue'
import { storageNamespace } from './storage'

type WheelSoundVariant = 'winner' | 'eliminated'

interface AudioState {
  bgmEnabled: boolean
}

const audioStorageKey = `${storageNamespace}:audio`
const spinDurationMs = 10000

export const audioState = reactive<AudioState>({
  bgmEnabled: loadBgmSetting(),
})

let audioContext: AudioContext | null = null
let bgmIntervalId: number | null = null
let spinOscillator: OscillatorNode | null = null
let spinGain: GainNode | null = null
let spinStopTimeoutId: number | null = null

function loadBgmSetting() {
  return window.localStorage.getItem(audioStorageKey) === 'bgm:on'
}

function persistBgmSetting() {
  window.localStorage.setItem(audioStorageKey, audioState.bgmEnabled ? 'bgm:on' : 'bgm:off')
}

function getAudioContext() {
  audioContext ??= new AudioContext()
  return audioContext
}

async function unlockAudio() {
  const context = getAudioContext()

  if (context.state === 'suspended') {
    await context.resume()
  }

  return context
}

export async function toggleBgm() {
  await setBgmEnabled(!audioState.bgmEnabled)
}

export async function setBgmEnabled(isEnabled: boolean) {
  audioState.bgmEnabled = isEnabled
  persistBgmSetting()

  if (isEnabled) {
    await startBgm()
  } else {
    stopBgm()
  }
}

export async function startBgm() {
  const context = await unlockAudio()

  if (bgmIntervalId !== null) {
    return
  }

  playBgmBar(context)
  bgmIntervalId = window.setInterval(() => playBgmBar(context), 3200)
}

export function stopBgm() {
  if (bgmIntervalId === null) {
    return
  }

  window.clearInterval(bgmIntervalId)
  bgmIntervalId = null
}

export async function startWheelSpinSound(variant: WheelSoundVariant, duration = spinDurationMs) {
  const context = await unlockAudio()
  stopWheelSpinSound()

  const oscillator = context.createOscillator()
  const gain = context.createGain()
  const filter = context.createBiquadFilter()
  const now = context.currentTime
  const end = now + duration / 1000

  oscillator.type = 'sawtooth'
  oscillator.frequency.setValueAtTime(variant === 'winner' ? 130 : 95, now)
  oscillator.frequency.exponentialRampToValueAtTime(variant === 'winner' ? 660 : 520, now + 3.2)
  oscillator.frequency.exponentialRampToValueAtTime(variant === 'winner' ? 920 : 700, now + 6.1)
  oscillator.frequency.exponentialRampToValueAtTime(variant === 'winner' ? 170 : 110, end)

  filter.type = 'lowpass'
  filter.frequency.setValueAtTime(variant === 'winner' ? 1300 : 960, now)
  filter.frequency.exponentialRampToValueAtTime(variant === 'winner' ? 2400 : 1700, now + 4.2)
  filter.frequency.exponentialRampToValueAtTime(variant === 'winner' ? 720 : 480, end)

  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.exponentialRampToValueAtTime(0.045, now + 0.9)
  gain.gain.exponentialRampToValueAtTime(0.075, now + 5.2)
  gain.gain.exponentialRampToValueAtTime(0.0001, end)

  oscillator.connect(filter)
  filter.connect(gain)
  gain.connect(context.destination)
  oscillator.start(now)
  oscillator.stop(end + 0.05)

  spinOscillator = oscillator
  spinGain = gain
  spinStopTimeoutId = window.setTimeout(stopWheelSpinSound, duration + 120)
}

export function stopWheelSpinSound() {
  if (spinStopTimeoutId !== null) {
    window.clearTimeout(spinStopTimeoutId)
    spinStopTimeoutId = null
  }

  if (spinGain && audioContext) {
    spinGain.gain.cancelScheduledValues(audioContext.currentTime)
    spinGain.gain.setTargetAtTime(0.0001, audioContext.currentTime, 0.03)
  }

  if (spinOscillator) {
    try {
      spinOscillator.stop()
    } catch {
      // The oscillator may already have reached its scheduled stop time.
    }
  }

  spinOscillator = null
  spinGain = null
}

export async function playWheelResultSound(variant: WheelSoundVariant, isRevive = false) {
  const context = await unlockAudio()
  const now = context.currentTime

  if (variant === 'winner') {
    playTone(context, 523.25, now, 0.12, 'triangle', 0.07)
    playTone(context, 659.25, now + 0.11, 0.14, 'triangle', 0.075)
    playTone(context, 783.99, now + 0.23, 0.24, 'triangle', 0.08)
    playTone(context, 1046.5, now + 0.42, 0.22, 'sine', 0.06)
    return
  }

  if (isRevive) {
    playTone(context, 329.63, now, 0.14, 'triangle', 0.07)
    playTone(context, 493.88, now + 0.12, 0.18, 'triangle', 0.075)
    playTone(context, 880, now + 0.28, 0.22, 'sine', 0.07)
    return
  }

  playTone(context, 146.83, now, 0.22, 'sawtooth', 0.06)
  playTone(context, 98, now + 0.18, 0.28, 'sine', 0.075)
}

export async function playEliminatedSound() {
  const context = await unlockAudio()
  const now = context.currentTime

  playTone(context, 196, now, 0.1, 'square', 0.05)
  playTone(context, 123.47, now + 0.08, 0.18, 'sawtooth', 0.06)
  playTone(context, 73.42, now + 0.19, 0.26, 'sine', 0.075)
}

function playBgmBar(context: AudioContext) {
  const now = context.currentTime
  const notes = [261.63, 329.63, 392, 493.88, 392, 329.63]

  notes.forEach((frequency, index) => {
    playTone(context, frequency, now + index * 0.32, 0.22, index % 2 ? 'triangle' : 'sine', 0.018)
  })

  playTone(context, 130.81, now, 0.42, 'sine', 0.022)
  playTone(context, 146.83, now + 1.6, 0.42, 'sine', 0.018)
}

function playTone(
  context: AudioContext,
  frequency: number,
  startTime: number,
  duration: number,
  type: OscillatorType,
  volume: number,
) {
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  const endTime = startTime + duration

  oscillator.type = type
  oscillator.frequency.setValueAtTime(frequency, startTime)

  gain.gain.setValueAtTime(0.0001, startTime)
  gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.025)
  gain.gain.exponentialRampToValueAtTime(0.0001, endTime)

  oscillator.connect(gain)
  gain.connect(context.destination)
  oscillator.start(startTime)
  oscillator.stop(endTime + 0.03)
}

function startPersistedBgmOnInteraction() {
  if (!audioState.bgmEnabled) {
    return
  }

  const startFromGesture = () => {
    window.removeEventListener('pointerdown', startFromGesture)
    window.removeEventListener('keydown', startFromGesture)

    if (audioState.bgmEnabled) {
      void startBgm()
    }
  }

  window.addEventListener('pointerdown', startFromGesture)
  window.addEventListener('keydown', startFromGesture)
}

startPersistedBgmOnInteraction()
