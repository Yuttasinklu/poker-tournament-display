<template>
  <div
    class="wheel-overlay"
    :class="`wheel-overlay--${variant || 'winner'}`"
    role="dialog"
    aria-modal="true"
    :aria-label="title"
    @click="emit('close')"
  >
    <div class="wheel-shell" :class="`wheel-shell--${variant || 'winner'}`" @click.stop>
      <div class="wheel-casino-bg" aria-hidden="true">
        <svg class="casino-card casino-card--ace" viewBox="0 0 120 168" role="img">
          <rect width="120" height="168" rx="14" />
          <text x="18" y="36">A</text>
          <text x="60" y="94">♠</text>
        </svg>
        <svg class="casino-card casino-card--king" viewBox="0 0 120 168" role="img">
          <rect width="120" height="168" rx="14" />
          <text x="18" y="36">K</text>
          <text x="60" y="94">♥</text>
        </svg>
        <span class="casino-chip casino-chip--gold">♠</span>
        <span class="casino-chip casino-chip--red">♥</span>
      </div>

      <button class="wheel-close" type="button" aria-label="Close wheel" @click="emit('close')">×</button>

      <div class="wheel-copy">
        <p class="eyebrow">{{ eyebrow }}</p>
        <h2>{{ title }}</h2>
        <strong
          v-if="selectedChoice"
          class="wheel-result"
          :class="{ 'wheel-result--revive': isReviveResult }"
        >
          <span v-if="resultIcon">{{ resultIcon }}</span>
          {{ selectedOption.title }}
        </strong>
        <p v-if="selectedChoice && selectedOption.description" class="wheel-result-description">
          {{ selectedOption.description }}
        </p>
        <p v-else-if="!selectedChoice" class="wheel-hint">{{ wheelHint }}</p>
        <div v-if="selectedChoice" class="wheel-confetti" aria-hidden="true">
          <span>♠</span>
          <span>♥</span>
          <span>♦</span>
          <span>♣</span>
        </div>
      </div>

      <div class="wheel-stage">
        <div class="wheel-pointer" aria-hidden="true"></div>
        <div
          class="wheel"
          :class="{ 'wheel--spinning': isSpinning }"
          :style="{ background: wheelBackground, transform: `rotate(${rotation}deg)` }"
          aria-hidden="true"
          @transitionend="finishSpin"
        >
          <span
            v-for="(choice, index) in normalizedChoices"
            :key="`${choice}-${index}`"
            class="wheel-label"
            :style="{ transform: labelTransform(index) }"
          >
            <span v-if="choiceIcon(choice)" class="wheel-icon">{{ choiceIcon(choice) }}</span>
            {{ optionTitle(choice) }}
          </span>
        </div>
      </div>

      <button class="button button-primary wheel-spin" type="button" :disabled="isSpinning" @click="spin">
        {{ isSpinning ? 'Shuffling fate...' : spinLabel }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref } from 'vue'
import { playWheelResultSound, startWheelSpinSound, stopWheelSpinSound } from '../audio'

const props = defineProps<{
  eyebrow: string
  title: string
  choices: string[]
  variant?: 'winner' | 'eliminated'
}>()

const emit = defineEmits<{
  close: []
  result: [choice: string]
}>()

const isSpinning = ref(false)
const rotation = ref(0)
const selectedChoice = ref('')
const pendingChoice = ref('')
const isReviveResult = computed(
  () => props.variant === 'eliminated' && optionTitle(selectedChoice.value).toLowerCase() === 'revive',
)
const selectedOption = computed(() => parseChoice(selectedChoice.value))
const wheelHint = computed(() =>
  props.variant === 'eliminated'
    ? 'One green slice. Four dark slices. The poker gods are watching.'
    : 'Spin it. Blame the wheel, not the dealer.',
)
const spinLabel = computed(() => (props.variant === 'eliminated' ? 'Beg for Mercy' : 'Spin Wheel'))
const resultIcon = computed(() => {
  if (props.variant !== 'eliminated' || !selectedChoice.value) {
    return ''
  }

  return isReviveResult.value ? '↻' : '×'
})

const normalizedChoices = computed(() => (props.choices.length ? props.choices : ['No choices configured']))
const wheelColors = ['#fcd535', '#1e2329', '#0ecb81', '#2b3139', '#f6465d', '#f0b90b', '#15543b', '#eaecef']
const eliminatedDarkColors = ['#1e2329', '#2b3139', '#181a20', '#0b0e11']
const gradientStartAngle = -90
const pointerAngle = 90

const wheelBackground = computed(() => {
  const segmentSize = 360 / normalizedChoices.value.length
  const segments = normalizedChoices.value.map((_, index) => {
    const start = index * segmentSize
    const end = (index + 1) * segmentSize
    return `${wheelColor(index)} ${start}deg ${end}deg`
  })

  return `conic-gradient(from -90deg, ${segments.join(', ')})`
})

function wheelColor(index: number) {
  if (props.variant !== 'eliminated') {
    return wheelColors[index % wheelColors.length]
  }

  const choice = optionTitle(normalizedChoices.value[index]).toLowerCase()

  if (choice === 'revive') {
    return '#0ecb81'
  }

  return eliminatedDarkColors[index % eliminatedDarkColors.length]
}

function choiceIcon(choice: string) {
  if (props.variant !== 'eliminated') {
    return ''
  }

  return optionTitle(choice).toLowerCase() === 'revive' ? '↻' : '×'
}

function parseChoice(choice: string) {
  const [title, ...descriptionParts] = choice.split(' - ')

  return {
    title: title?.trim() || choice,
    description: descriptionParts.join(' - ').trim(),
  }
}

function optionTitle(choice: string) {
  return parseChoice(choice).title
}

function labelTransform(index: number) {
  const angle = segmentCenterAngle(index) - 90
  return `translate(-50%, -50%) rotate(${angle}deg) translateX(calc(var(--wheel-size) * 0.26))`
}

function segmentCenterAngle(index: number) {
  const segmentSize = 360 / normalizedChoices.value.length
  return gradientStartAngle + index * segmentSize + segmentSize / 2
}

function normalizeAngle(angle: number) {
  return ((angle % 360) + 360) % 360
}

function spin() {
  if (isSpinning.value) {
    return
  }

  const variant = props.variant || 'winner'
  const choiceIndex = Math.floor(Math.random() * normalizedChoices.value.length)
  const currentRotation = normalizeAngle(rotation.value)
  const targetRotation = normalizeAngle(pointerAngle - segmentCenterAngle(choiceIndex))
  const landingAngle = normalizeAngle(targetRotation - currentRotation)
  const fullSpins = 10 + Math.floor(Math.random() * 5)

  isSpinning.value = true
  selectedChoice.value = ''
  pendingChoice.value = normalizedChoices.value[choiceIndex]
  void startWheelSpinSound(variant)
  rotation.value += fullSpins * 360 + landingAngle
}

function finishSpin(event: TransitionEvent) {
  if (event.propertyName !== 'transform' || !pendingChoice.value) {
    return
  }

  selectedChoice.value = pendingChoice.value
  pendingChoice.value = ''
  isSpinning.value = false
  stopWheelSpinSound()
  void playWheelResultSound(props.variant || 'winner', isReviveResult.value)
  emit('result', selectedOption.value.title)
}

onUnmounted(() => {
  stopWheelSpinSound()
})
</script>
