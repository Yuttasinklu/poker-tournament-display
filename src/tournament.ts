import { computed, reactive } from 'vue'
import { storageNamespace } from './storage'

export type TimerStatus = 'idle' | 'running' | 'paused' | 'finished'
export type WheelVariant = 'winner' | 'eliminated'
export type TicketType = 'free' | 'buy-in'

export interface Player {
  id: string
  name: string
  eliminatedAt: string | null
  reviveChips: number
  ticketType: TicketType
}

export interface PrizePlace {
  id: string
  place: number
  label: string
  reward: string
}

export interface PlayerRanking {
  id: string
  name: string
  rank: number | null
  reward: string
  status: 'active' | 'eliminated'
  ticketType: TicketType
}

export interface WheelHistoryEntry {
  id: string
  variant: WheelVariant
  tableNumber: number | null
  result: string
  createdAt: string
}

export interface TournamentState {
  name: string
  buyInAmount: number
  supportAmount: number
  prizePool: number
  startingStack: number
  reviveChips: number
  smallBlind: number
  bigBlind: number
  winnerWheelTables: boolean[]
  countdownMinutes: number
  remainingSeconds: number
  timerStatus: TimerStatus
  timerUpdatedAt: number
  players: Player[]
  prizes: PrizePlace[]
  winnerWheelChoices: string[]
  eliminatedWheelChoices: string[]
  wheelHistory: WheelHistoryEntry[]
}

const storageKey = `${storageNamespace}:state`
const saveFileName = 'poker-tournament-state.json'
const defaultSupportAmount = 30000
const defaultBuyInAmount = 300
const defaultCountdownMinutes = 15
const previousDefaultCountdownMinutes = 20
const charityInvitedPlayers = ['Tazz', 'Tong', 'Mark', 'Fiat', 'Pungpond', 'Kevin', 'Poom', 'Prem']

type PaidPlaceRule =
  | {
      place: number
      label: string
      percentage: number
      fixedReward?: never
    }
  | {
      place: number
      label: string
      percentage?: never
      fixedReward: string
    }

const paidPlaceRules: PaidPlaceRule[] = [
  { place: 1, label: '1st place', percentage: 60 },
  { place: 2, label: '2nd place', percentage: 25 },
  { place: 3, label: '3rd place', percentage: 15 },
]

type TournamentFileHandle = {
  name: string
  createWritable: () => Promise<{
    write: (data: string) => Promise<void>
    close: () => Promise<void>
  }>
  getFile: () => Promise<File>
}

type FilePickerResult = TournamentFileHandle[]

declare global {
  interface Window {
    showSaveFilePicker?: (options?: unknown) => Promise<TournamentFileHandle>
    showOpenFilePicker?: (options?: unknown) => Promise<FilePickerResult>
  }
}

const defaultState: TournamentState = {
  name: 'Poker for Charity',
  buyInAmount: defaultBuyInAmount,
  supportAmount: defaultSupportAmount,
  prizePool: defaultSupportAmount,
  startingStack: 10000,
  reviveChips: 5000,
  smallBlind: 100,
  bigBlind: 200,
  winnerWheelTables: [true, false, false, false],
  countdownMinutes: defaultCountdownMinutes,
  remainingSeconds: defaultCountdownMinutes * 60,
  timerStatus: 'idle',
  timerUpdatedAt: Date.now(),
  players: createCharitySeedPlayers(),
  winnerWheelChoices: [
    '200 บาท - รับเงินสดทันที เกมยังไม่จบก็ได้ค่าขนมแล้ว',
    'ตาถัดไป + 1 BB - รวยนักก็เจ็บหน่อย รอบหน้าเพิ่ม Blind ของตัวเองอีก 1 BB',
    'ดูไพ่ 1 คน ได้ 1 ใบ - เลือกเหยื่อ 1 คน แล้วแอบส่องไพ่ 1 ใบก่อนเริ่มเกม',
    'ได้ 1 BB รอบวง - ชนะแต่ไม่อิ่ม ขอทุกคนในโต๊ะร่วมสมทบทุนให้คนชนะมือนี้คนละ 1 big blind',
    'หั่นครึ่ง pot ไปตาหน้า - สแกนโครงการรัฐ แบ่งเงินครึ่งนึงจากที่ได้รับมา ไปเป็นรางวัลของตาหน้าด้วย',
    'ได้ Button - ได้โอกาสการเป็น Dealer อีก 1 ครั้ง',
  ],
  eliminatedWheelChoices: ['Revive', 'No revive', 'No revive', 'No revive', 'No revive'],
  wheelHistory: [],
  prizes: createGeneratedPrizes(defaultSupportAmount),
}

const oldDefaultWinnerChoices = ['Bonus chips', 'Double reward', 'Steal the blind', 'Table applause', 'Lucky draw']
const shortThaiWinnerChoices = [
  '200 บาท',
  'ตาถัดไป + 1 BB',
  'ดูไพ่ 1 คน ได้ 1 ใบ',
  'ได้ 1 BB รอบวง',
  'หั่นครึ่ง pot ไปตาหน้า',
  'ได้ Button',
]
const previousThaiWinnerChoices = [
  '200 บาท - รับเงินสดทันที โต๊ะยังไม่ทันตั้งตัวก็ได้ค่าขนมแล้ว',
  'ตาถัดไป + 1 BB - มือหน้าเกิดมาพร้อมโบนัส 1 big blind แบบมีแบงก์หนุนหลัง',
  'ดูไพ่ 1 คน ได้ 1 ใบ - เลือกเหยื่อ 1 คน แล้วแอบส่องไพ่ 1 ใบแบบสายลับโต๊ะเขียว',
  'ได้ 1 BB รอบวง - ทุกคนในโต๊ะร่วมสมทบทุนให้แชมป์มือนี้คนละ 1 big blind',
  'หั่นครึ่ง pot ไปตาหน้า - เก็บครึ่ง pot ไว้เป็นหม้อวิเศษสำหรับมือต่อไป',
  'ได้ Button - ย้ายปุ่ม dealer มาอยู่ข้างหน้า เหมือนได้บัลลังก์ชั่วคราว',
]
const firstThaiWinnerChoices = [
  '200 บาท - รับเงินรางวัลพิเศษทันที',
  'ตาถัดไป + 1 BB - เริ่มมือต่อไปพร้อมโบนัส 1 big blind',
  'ดูไพ่ 1 คน ได้ 1 ใบ - เลือกผู้เล่น 1 คนและดูไพ่ได้ 1 ใบ',
  'ได้ 1 BB รอบวง - รับ 1 big blind จากผู้เล่นทุกคนในโต๊ะ',
  'หั่นครึ่ง pot ไปตาหน้า - เก็บครึ่งหนึ่งของ pot ไปใช้ในมือต่อไป',
  'ได้ Button - รับตำแหน่ง dealer button ในมือต่อไป',
]
const oldDefaultEliminatedChoices = [
  'Buy a drink',
  'Dealer choice',
  'Tiny punishment',
  'Photo moment',
  'Goodbye speech',
]

function loadState(): TournamentState {
  const savedValue = window.localStorage.getItem(storageKey)

  if (!savedValue) {
    return createDefaultState()
  }

  try {
    const savedState = JSON.parse(savedValue) as TournamentState
    return normalizeState(savedState)
  } catch {
    return createDefaultState()
  }
}

function createDefaultState(): TournamentState {
  return {
    ...defaultState,
    players: createCharitySeedPlayers(),
    prizes: createGeneratedPrizes(defaultState.prizePool),
    winnerWheelChoices: [...defaultState.winnerWheelChoices],
    eliminatedWheelChoices: [...defaultState.eliminatedWheelChoices],
    wheelHistory: [],
  }
}

function normalizeState(savedState: Partial<TournamentState>): TournamentState {
  const savedCountdownMinutes = Number(savedState.countdownMinutes) || defaultState.countdownMinutes
  const savedRemainingSeconds = Number.isFinite(savedState.remainingSeconds)
    ? Number(savedState.remainingSeconds)
    : savedCountdownMinutes * 60
  const shouldMigrateUntouchedTimer =
    savedCountdownMinutes === previousDefaultCountdownMinutes &&
    savedRemainingSeconds === previousDefaultCountdownMinutes * 60 &&
    (!savedState.timerStatus || savedState.timerStatus === 'idle')
  const countdownMinutes = shouldMigrateUntouchedTimer ? defaultState.countdownMinutes : savedCountdownMinutes
  const remainingSeconds = shouldMigrateUntouchedTimer ? defaultState.remainingSeconds : savedRemainingSeconds
  const players = Array.isArray(savedState.players) ? normalizePlayers(savedState.players) : []
  const shouldUseCharitySeed =
    savedState.name === undefined ||
    (savedState.name === 'Poker Tournament' &&
      normalizeMoneyValue(savedState.buyInAmount) === 0 &&
      (savedState.supportAmount === undefined || normalizeMoneyValue(savedState.supportAmount) === 4000) &&
      (!Array.isArray(savedState.players) || savedState.players.length === 0))
  const seededPlayers = shouldUseCharitySeed ? createCharitySeedPlayers() : players
  const buyInAmount = shouldUseCharitySeed ? defaultState.buyInAmount : normalizeMoneyValue(savedState.buyInAmount)
  const supportAmount =
    shouldUseCharitySeed || savedState.supportAmount === undefined
      ? defaultSupportAmount
      : normalizeMoneyValue(savedState.supportAmount)
  const prizePool = calculatePrizePool(seededPlayers, buyInAmount, supportAmount)
  const startingStack =
    savedState.startingStack === undefined ? defaultState.startingStack : normalizeMoneyValue(savedState.startingStack)
  const reviveChips =
    savedState.reviveChips === undefined ? defaultState.reviveChips : normalizeMoneyValue(savedState.reviveChips)
  const smallBlind =
    savedState.smallBlind === undefined ? defaultState.smallBlind : normalizeMoneyValue(savedState.smallBlind)
  const bigBlind = savedState.bigBlind === undefined ? defaultState.bigBlind : normalizeMoneyValue(savedState.bigBlind)
  const winnerWheelTables = normalizeWinnerWheelTables(savedState)

  const normalized: TournamentState = {
    name: shouldUseCharitySeed ? defaultState.name : savedState.name || defaultState.name,
    buyInAmount,
    supportAmount,
    prizePool,
    startingStack,
    reviveChips,
    smallBlind,
    bigBlind,
    winnerWheelTables,
    countdownMinutes,
    remainingSeconds: Math.max(0, remainingSeconds),
    timerStatus: savedState.timerStatus || 'idle',
    timerUpdatedAt: Number(savedState.timerUpdatedAt) || Date.now(),
    players: seededPlayers,
    winnerWheelChoices: normalizeChoices(
      savedState.winnerWheelChoices,
      defaultState.winnerWheelChoices,
      oldDefaultWinnerChoices,
      shortThaiWinnerChoices,
      previousThaiWinnerChoices,
      firstThaiWinnerChoices,
    ),
    eliminatedWheelChoices: normalizeChoices(
      savedState.eliminatedWheelChoices,
      defaultState.eliminatedWheelChoices,
      oldDefaultEliminatedChoices,
    ),
    wheelHistory: normalizeWheelHistory(savedState.wheelHistory),
    prizes: createGeneratedPrizes(prizePool),
  }

  if (normalized.timerStatus === 'running') {
    const elapsedSeconds = Math.floor((Date.now() - normalized.timerUpdatedAt) / 1000)
    normalized.remainingSeconds = Math.max(0, normalized.remainingSeconds - elapsedSeconds)
    normalized.timerUpdatedAt = Date.now()

    if (normalized.remainingSeconds === 0) {
      normalized.timerStatus = 'finished'
    }
  }

  return normalized
}

function normalizePlayers(players: unknown[]): Player[] {
  return players.map((player) => {
    const savedPlayer = player as Partial<Player>

    return {
      id: savedPlayer.id || crypto.randomUUID(),
      name: savedPlayer.name || 'Player',
      eliminatedAt: savedPlayer.eliminatedAt || null,
      reviveChips: normalizeMoneyValue(savedPlayer.reviveChips),
      ticketType: savedPlayer.ticketType === 'free' ? 'free' : 'buy-in',
    }
  })
}

function createCharitySeedPlayers(): Player[] {
  return charityInvitedPlayers.map((name) => ({
    id: crypto.randomUUID(),
    name,
    eliminatedAt: null,
    reviveChips: 0,
    ticketType: 'free',
  }))
}

function normalizeMoneyValue(value: unknown) {
  const numericValue = Number(value)

  if (!Number.isFinite(numericValue)) {
    return 0
  }

  return Math.max(0, Math.round(numericValue))
}

function normalizeWheelHistory(value: unknown): WheelHistoryEntry[] {
  if (!Array.isArray(value)) {
    return []
  }

  return value
    .map((entry) => {
      const savedEntry = entry as Partial<WheelHistoryEntry>
      const variant: WheelVariant = savedEntry.variant === 'eliminated' ? 'eliminated' : 'winner'

      return {
        id: savedEntry.id || crypto.randomUUID(),
        variant,
        tableNumber:
          variant === 'winner' && Number.isFinite(Number(savedEntry.tableNumber))
            ? Number(savedEntry.tableNumber)
            : null,
        result: String(savedEntry.result || '').trim(),
        createdAt: savedEntry.createdAt || new Date().toISOString(),
      }
    })
    .filter((entry) => entry.result)
    .slice(0, 12)
}

function normalizeWinnerWheelTables(savedState: Partial<TournamentState>) {
  if (Array.isArray(savedState.winnerWheelTables)) {
    const normalizedTables = defaultState.winnerWheelTables.map((fallback, index) => {
      const value = savedState.winnerWheelTables?.[index]
      return typeof value === 'boolean' ? value : fallback
    })

    return normalizedTables.some(Boolean) ? normalizedTables : [...defaultState.winnerWheelTables]
  }

  return [...defaultState.winnerWheelTables]
}

function calculatePrizePool(players: Player[], buyInAmount: number, supportAmount: number) {
  return Math.max(0, buyInPlayersCount(players) * buyInAmount + supportAmount)
}

function createGeneratedPrizes(prizePool: number): PrizePlace[] {
  return paidPlaceRules.map((rule) => {
    const reward =
      rule.fixedReward !== undefined
        ? rule.fixedReward
        : `Donate ${rule.percentage}% to charity (${formatThaiBaht(Math.round((prizePool * rule.percentage) / 100))})`

    return {
      id: crypto.randomUUID(),
      place: rule.place,
      label: rule.label,
      reward,
    }
  })
}

function syncPrizePoolAndRewards() {
  state.prizePool = calculatePrizePool(state.players, state.buyInAmount, state.supportAmount)
  state.prizes = createGeneratedPrizes(state.prizePool)
}

function formatThaiBaht(value: number) {
  return `${new Intl.NumberFormat('th-TH', { maximumFractionDigits: 0 }).format(value)} บาท`
}

function normalizeChoices(value: unknown, fallback: string[], ...replaceIfMatches: string[][]) {
  if (!Array.isArray(value)) {
    return [...fallback]
  }

  const choices = value
    .map((choice) => String(choice).trim())
    .filter(Boolean)

  if (!choices.length) {
    return [...fallback]
  }

  if (replaceIfMatches.some((candidate) => choices.join('\n') === candidate.join('\n'))) {
    return [...fallback]
  }

  return choices
}

function persistState() {
  window.localStorage.setItem(storageKey, JSON.stringify(state))
  void saveStateToConnectedFile()
}

export const state = reactive<TournamentState>(loadState())
export const fileStorage = reactive({
  isSupported: Boolean(window.showSaveFilePicker && window.showOpenFilePicker),
  isConnected: false,
  fileName: '',
  lastSavedAt: '',
  error: '',
})

let saveFileHandle: TournamentFileHandle | null = null

export const activePlayers = computed(() => state.players.filter((player) => !player.eliminatedAt))
export const eliminatedPlayers = computed(() => state.players.filter((player) => player.eliminatedAt))
export const freeTicketPlayers = computed(() => state.players.filter((player) => player.ticketType === 'free'))
export const buyInPlayers = computed(() => state.players.filter((player) => player.ticketType === 'buy-in'))
export const buyInPool = computed(() => buyInPlayers.value.length * state.buyInAmount)
export const paidPlaceCount = computed(() => state.prizes.length)
export const bubblePlayersAway = computed(() => Math.max(0, activePlayers.value.length - paidPlaceCount.value))
export const isInTheMoney = computed(() => state.players.length > 0 && activePlayers.value.length <= paidPlaceCount.value)
export const isBubbleTime = computed(() => bubblePlayersAway.value === 1)
export const totalReviveChips = computed(() =>
  state.players.reduce((total, player) => total + normalizeMoneyValue(player.reviveChips), 0),
)
export const totalChips = computed(() => state.players.length * state.startingStack + totalReviveChips.value)
export const averageStack = computed(() => {
  if (!activePlayers.value.length) {
    return 0
  }

  return Math.round(totalChips.value / activePlayers.value.length)
})
export const sortedPlayers = computed(() =>
  [...state.players].sort((first, second) => {
    if (first.eliminatedAt && !second.eliminatedAt) return 1
    if (!first.eliminatedAt && second.eliminatedAt) return -1
    return first.name.localeCompare(second.name)
  }),
)

export const playerRankings = computed<PlayerRanking[]>(() => {
  const totalPlayers = state.players.length
  const eliminatedByTime = [...eliminatedPlayers.value].sort((first, second) => {
    return new Date(first.eliminatedAt || 0).getTime() - new Date(second.eliminatedAt || 0).getTime()
  })

  const eliminatedRankings = eliminatedByTime.map((player, index) => {
    const rank = totalPlayers - index
    const reward = state.prizes.find((prize) => prize.place === rank)?.reward || ''

    return {
      id: player.id,
      name: player.name,
      rank,
      reward,
      status: 'eliminated' as const,
      ticketType: player.ticketType,
    }
  })

  const activeRankings = activePlayers.value
    .map((player) => ({
      id: player.id,
      name: player.name,
      rank: null,
      reward: '',
      status: 'active' as const,
      ticketType: player.ticketType,
    }))
    .sort((first, second) => first.name.localeCompare(second.name))

  return [...activeRankings, ...eliminatedRankings.reverse()]
})

export const timerDisplay = computed(() => {
  const minutes = Math.floor(state.remainingSeconds / 60)
  const seconds = state.remainingSeconds % 60

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
})

export function exportStateToJson() {
  const blob = new Blob([serializeState()], { type: 'application/json' })
  const url = window.URL.createObjectURL(blob)
  const link = document.createElement('a')

  link.href = url
  link.download = saveFileName
  link.click()
  window.URL.revokeObjectURL(url)
}

export async function connectStateFile() {
  if (!window.showSaveFilePicker) {
    fileStorage.error = 'File save is not supported in this browser. Use Export JSON instead.'
    exportStateToJson()
    return
  }

  try {
    saveFileHandle = await window.showSaveFilePicker({
      suggestedName: saveFileName,
      types: [
        {
          description: 'Poker Tournament JSON',
          accept: { 'application/json': ['.json'] },
        },
      ],
    })
    fileStorage.isConnected = true
    fileStorage.fileName = saveFileHandle.name
    fileStorage.error = ''
    await saveStateToConnectedFile()
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return
    }

    fileStorage.error = 'Could not connect the save file.'
  }
}

export async function loadStateFromFile() {
  if (!window.showOpenFilePicker) {
    fileStorage.error = 'File load is not supported in this browser.'
    return
  }

  try {
    const [fileHandle] = await window.showOpenFilePicker({
      types: [
        {
          description: 'Poker Tournament JSON',
          accept: { 'application/json': ['.json'] },
        },
      ],
      multiple: false,
    })
    const file = await fileHandle.getFile()
    const loadedState = normalizeState(JSON.parse(await file.text()) as TournamentState)

    replaceState(loadedState)
    saveFileHandle = fileHandle
    fileStorage.isConnected = true
    fileStorage.fileName = fileHandle.name
    fileStorage.error = ''
    persistState()
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return
    }

    fileStorage.error = 'Could not load the selected save file.'
  }
}

function replaceState(nextState: TournamentState) {
  state.name = nextState.name
  state.buyInAmount = nextState.buyInAmount
  state.supportAmount = nextState.supportAmount
  state.prizePool = nextState.prizePool
  state.startingStack = nextState.startingStack
  state.reviveChips = nextState.reviveChips
  state.smallBlind = nextState.smallBlind
  state.bigBlind = nextState.bigBlind
  state.winnerWheelTables = [...nextState.winnerWheelTables]
  state.countdownMinutes = nextState.countdownMinutes
  state.remainingSeconds = nextState.remainingSeconds
  state.timerStatus = nextState.timerStatus
  state.timerUpdatedAt = nextState.timerUpdatedAt
  state.players = nextState.players
  state.prizes = nextState.prizes
  state.winnerWheelChoices = nextState.winnerWheelChoices
  state.eliminatedWheelChoices = nextState.eliminatedWheelChoices
  state.wheelHistory = nextState.wheelHistory
}

function serializeState() {
  return JSON.stringify(state, null, 2)
}

async function saveStateToConnectedFile() {
  if (!saveFileHandle) {
    return
  }

  try {
    const writable = await saveFileHandle.createWritable()
    await writable.write(serializeState())
    await writable.close()
    fileStorage.lastSavedAt = new Date().toLocaleTimeString()
    fileStorage.error = ''
  } catch {
    fileStorage.error = 'Could not write to the connected save file.'
  }
}

function buyInPlayersCount(players: Player[]) {
  return players.filter((player) => player.ticketType === 'buy-in').length
}

export function addPlayer(name: string, ticketType: TicketType = 'buy-in') {
  const trimmedName = name.trim()

  if (!trimmedName) {
    return
  }

  state.players.push({
    id: crypto.randomUUID(),
    name: trimmedName,
    eliminatedAt: null,
    reviveChips: 0,
    ticketType,
  })
  syncPrizePoolAndRewards()
  persistState()
}

export function removePlayer(playerId: string) {
  state.players = state.players.filter((player) => player.id !== playerId)
  syncPrizePoolAndRewards()
  persistState()
}

export function renamePlayer(playerId: string, name: string) {
  const player = state.players.find((candidate) => candidate.id === playerId)
  const trimmedName = name.trim()

  if (!player || !trimmedName) {
    return
  }

  player.name = trimmedName
  persistState()
}

export function updatePlayerTicketType(playerId: string, ticketType: TicketType) {
  const player = state.players.find((candidate) => candidate.id === playerId)

  if (!player) {
    return
  }

  player.ticketType = ticketType
  syncPrizePoolAndRewards()
  persistState()
}

export function eliminatePlayer(playerId: string) {
  const player = state.players.find((candidate) => candidate.id === playerId)

  if (!player || player.eliminatedAt) {
    return
  }

  player.eliminatedAt = new Date().toISOString()
  persistState()
}

export function revivePlayer(playerId: string) {
  const player = state.players.find((candidate) => candidate.id === playerId)

  if (!player || !player.eliminatedAt) {
    return
  }

  player.eliminatedAt = null
  player.reviveChips = normalizeMoneyValue(player.reviveChips) + state.reviveChips
  persistState()
}

export function addWheelHistory(variant: WheelVariant, result: string, tableNumber: number | null = null) {
  const trimmedResult = result.trim()

  if (!trimmedResult) {
    return
  }

  state.wheelHistory = [
    {
      id: crypto.randomUUID(),
      variant,
      tableNumber: variant === 'winner' ? tableNumber : null,
      result: trimmedResult,
      createdAt: new Date().toISOString(),
    },
    ...state.wheelHistory,
  ].slice(0, 12)
  persistState()
}

export function clearWheelHistory() {
  state.wheelHistory = []
  persistState()
}

export function updateTournamentName(name: string) {
  state.name = name
  persistState()
}

export function updatePrizePool(value: number) {
  state.prizePool = normalizeMoneyValue(value)
  state.prizes = createGeneratedPrizes(state.prizePool)
  persistState()
}

export function updateBuyInAmount(value: number) {
  state.buyInAmount = normalizeMoneyValue(value)
  syncPrizePoolAndRewards()
  persistState()
}

export function updateSupportAmount(value: number) {
  state.supportAmount = normalizeMoneyValue(value)
  syncPrizePoolAndRewards()
  persistState()
}

export function updateStartingStack(value: number) {
  state.startingStack = normalizeMoneyValue(value)
  persistState()
}

export function updateReviveChips(value: number) {
  state.reviveChips = normalizeMoneyValue(value)
  persistState()
}

export function updateSmallBlind(value: number) {
  state.smallBlind = normalizeMoneyValue(value)
  persistState()
}

export function updateBigBlind(value: number) {
  state.bigBlind = normalizeMoneyValue(value)
  persistState()
}

export function updateWinnerWheelTable(index: number, isEnabled: boolean) {
  state.winnerWheelTables = defaultState.winnerWheelTables.map((fallback, tableIndex) => {
    const currentValue = state.winnerWheelTables[tableIndex]
    const value = typeof currentValue === 'boolean' ? currentValue : fallback
    return tableIndex === index ? isEnabled : value
  })

  if (!state.winnerWheelTables.some(Boolean)) {
    state.winnerWheelTables[0] = true
  }

  persistState()
}

export function updateCountdownMinutes(minutes: number) {
  state.countdownMinutes = Math.max(1, Number(minutes) || 1)
  state.remainingSeconds = state.countdownMinutes * 60
  state.timerStatus = 'idle'
  state.timerUpdatedAt = Date.now()
  persistState()
}

export function updatePrizeCount(count: number) {
  const normalizedCount = Math.max(1, Math.min(10, Number(count) || 1))
  const nextPrizes = [...state.prizes]

  while (nextPrizes.length < normalizedCount) {
    const place = nextPrizes.length + 1
    nextPrizes.push({
      id: crypto.randomUUID(),
      place,
      label: `Place ${place}`,
      reward: '',
    })
  }

  state.prizes = nextPrizes.slice(0, normalizedCount).map((prize, index) => ({
    ...prize,
    place: index + 1,
  }))
  persistState()
}

export function updatePrize(prizeId: string, updates: Partial<Pick<PrizePlace, 'label' | 'reward'>>) {
  const prize = state.prizes.find((candidate) => candidate.id === prizeId)

  if (!prize) {
    return
  }

  if (updates.label !== undefined) {
    prize.label = updates.label
  }

  if (updates.reward !== undefined) {
    prize.reward = updates.reward
  }

  persistState()
}

export function updateWheelChoices(variant: WheelVariant, choicesText: string) {
  const choices = choicesText
    .split('\n')
    .map((choice) => choice.trim())
    .filter(Boolean)

  if (variant === 'winner') {
    state.winnerWheelChoices = choices
  } else {
    state.eliminatedWheelChoices = choices
  }

  persistState()
}

export function startTimer() {
  if (state.remainingSeconds === 0) {
    state.remainingSeconds = state.countdownMinutes * 60
  }

  state.timerStatus = 'running'
  state.timerUpdatedAt = Date.now()
  persistState()
}

export function pauseTimer() {
  syncRunningTimer()
  state.timerStatus = 'paused'
  state.timerUpdatedAt = Date.now()
  persistState()
}

export function resetTimer() {
  state.remainingSeconds = state.countdownMinutes * 60
  state.timerStatus = 'idle'
  state.timerUpdatedAt = Date.now()
  persistState()
}

export function resetTournament() {
  seedCharityEvent()
}

export function seedCharityEvent() {
  state.name = defaultState.name
  state.players = createCharitySeedPlayers()
  state.buyInAmount = defaultState.buyInAmount
  state.supportAmount = defaultState.supportAmount
  state.prizePool = defaultState.prizePool
  state.startingStack = defaultState.startingStack
  state.reviveChips = defaultState.reviveChips
  state.smallBlind = defaultState.smallBlind
  state.bigBlind = defaultState.bigBlind
  state.winnerWheelTables = [...defaultState.winnerWheelTables]
  state.winnerWheelChoices = [...defaultState.winnerWheelChoices]
  state.eliminatedWheelChoices = [...defaultState.eliminatedWheelChoices]
  state.wheelHistory = []
  state.countdownMinutes = defaultState.countdownMinutes
  state.remainingSeconds = defaultState.remainingSeconds
  state.timerStatus = 'idle'
  state.timerUpdatedAt = Date.now()
  state.prizes = createGeneratedPrizes(state.prizePool)
  persistState()
}

function syncRunningTimer() {
  if (state.timerStatus !== 'running') {
    return
  }

  const now = Date.now()
  const elapsedSeconds = Math.floor((now - state.timerUpdatedAt) / 1000)

  if (elapsedSeconds <= 0) {
    return
  }

  state.remainingSeconds = Math.max(0, state.remainingSeconds - elapsedSeconds)
  state.timerUpdatedAt = now

  if (state.remainingSeconds === 0) {
    state.timerStatus = 'finished'
  }

  persistState()
}

window.setInterval(syncRunningTimer, 1000)
