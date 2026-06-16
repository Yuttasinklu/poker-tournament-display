<template>
  <main
    class="app-canvas tournament-display"
    :class="{ 'tournament-display--fullscreen': isFullscreen }"
    aria-label="Poker Tournament display"
  >
    <div class="game-assets" aria-hidden="true">
      <span class="suit-chip suit-chip--spade">♠</span>
      <span class="suit-chip suit-chip--heart">♥</span>
      <span class="suit-chip suit-chip--diamond">♦</span>
      <span class="suit-chip suit-chip--club">♣</span>
      <span class="deal-card deal-card--one">A♠</span>
      <span class="deal-card deal-card--two">K♥</span>
      <span class="deal-card deal-card--three">Q♦</span>
    </div>

    <header class="display-header game-header">
      <div class="brand-lockup">
        <span class="brand-mark">♠</span>
        <p class="eyebrow">Charity Invitational</p>
        <h1>{{ state.name }}</h1>
      </div>
      <div class="header-actions">
        <button
          class="button sound-toggle"
          :class="{ 'sound-toggle--on': audioState.bgmEnabled }"
          type="button"
          :aria-pressed="audioState.bgmEnabled"
          @click="toggleBgm"
        >
          <span aria-hidden="true">{{ audioState.bgmEnabled ? '♪' : '♩' }}</span>
          {{ audioState.bgmEnabled ? 'BGM On' : 'BGM Off' }}
        </button>
        <button class="button button-secondary fullscreen-toggle" type="button" @click="toggleFullscreen">
          <span aria-hidden="true">{{ isFullscreen ? '×' : '⛶' }}</span>
          {{ isFullscreen ? 'Exit Fullscreen' : 'Fullscreen' }}
        </button>
        <button class="button button-secondary admin-link" type="button" @click="$emit('navigate', '/admin')">
          Admin
        </button>
      </div>
    </header>

    <div class="wheel-launcher" aria-label="Tournament wheels">
      <button
        v-for="tableNumber in tableNumbers"
        :key="tableNumber"
        class="button wheel-launcher-button wheel-launcher-button--winner"
        type="button"
        @click="openWheel('winner', tableNumber)"
      >
        <span class="wheel-button-icon" aria-hidden="true">♛</span>
        <span>
          <strong>{{ winnerWheelButtonTitle(tableNumber) }}</strong>
          <small>Spin the lucky hand</small>
        </span>
      </button>
      <button
        class="button wheel-launcher-button wheel-launcher-button--eliminated"
        type="button"
        @click="openWheel('eliminated')"
      >
        <span class="wheel-button-icon" aria-hidden="true">♠</span>
        <span>
          <strong>Eliminated Wheel</strong>
          <small>Last chance drama</small>
        </span>
      </button>
    </div>

    <section v-if="state.wheelHistory.length" class="wheel-history-compact" aria-label="Wheel result history">
      <span class="wheel-history-compact-label">Wheel log</span>
      <div class="wheel-history-icons">
        <button
          v-for="entry in state.wheelHistory.slice(0, 6)"
          :key="entry.id"
          class="wheel-history-icon"
          :class="`wheel-history-icon--${entry.variant}`"
          type="button"
          :title="wheelHistoryMeta(entry)"
        >
          <span>{{ entry.variant === 'winner' ? '♛' : '♠' }}</span>
        </button>
      </div>
      <button class="wheel-history-clear" type="button" aria-label="Clear wheel history" @click="clearWheelHistory">
        ×
      </button>
    </section>

    <section class="game-stage broadcast-stage" aria-label="Tournament status">
      <div class="clock-arena">
        <div class="table-felt" aria-hidden="true"></div>
        <div class="timer-panel clock-plate">
          <p class="panel-label">Tournament Clock</p>
          <strong class="timer-readout" :class="{ 'timer-readout--finished': state.timerStatus === 'finished' }">
            {{ timerDisplay }}
          </strong>
          <div class="timer-actions" aria-label="Timer controls">
            <button
              v-if="state.timerStatus !== 'running'"
              class="button button-primary"
              type="button"
              @click="startTimer"
            >
              Start
            </button>
            <button v-else class="button button-secondary" type="button" @click="pauseTimer">Pause</button>
            <button class="button button-ghost" type="button" @click="resetTimer">Reset</button>
          </div>
        </div>
      </div>

      <div class="blind-strip" aria-label="Blind level and stack information">
        <article class="blind-metric blind-metric--level">
          <span>Current Blinds</span>
          <strong>{{ formatMoney(state.smallBlind) }} / {{ formatMoney(state.bigBlind) }}</strong>
        </article>
        <article class="blind-metric">
          <span>Average Stack</span>
          <strong>{{ formatMoney(averageStack) }}</strong>
        </article>
        <article class="blind-metric">
          <span>Total Chips</span>
          <strong>{{ formatMoney(totalChips) }}</strong>
        </article>
      </div>

      <div class="stat-strip chip-strip" aria-label="Tournament numbers">
        <article class="metric metric--left">
          <span>Players Left</span>
          <strong>{{ activePlayers.length }}</strong>
        </article>
        <article class="metric metric--out">
          <span>Eliminated</span>
          <strong>{{ eliminatedPlayers.length }}</strong>
        </article>
        <article class="metric metric--pool">
          <span>Total Prize Pool</span>
          <strong>{{ formatMoney(state.prizePool) }}</strong>
          <div class="pool-breakdown" aria-label="Prize pool breakdown">
            <div>
              <small>{{ buyInPlayers.length }} buy-in tickets</small>
              <b>{{ formatMoney(buyInPool) }}</b>
            </div>
            <div class="pool-breakdown-support">
              <small>Midas seed ❤️</small>
              <b>{{ formatMoney(state.supportAmount) }}</b>
            </div>
          </div>
        </article>
        <article
          class="metric metric--itm"
          :class="{
            'metric--bubble': isBubbleTime,
            'metric--paid': isInTheMoney,
          }"
        >
          <span>{{ itmStatusLabel }}</span>
          <strong>{{ itmStatusValue }}</strong>
          <small>{{ paidPlaceCount }} paid places</small>
        </article>
      </div>
    </section>

    <section class="content-grid game-content broadcast-content">
      <div class="player-board">
        <div class="section-heading">
          <div>
            <p class="eyebrow">Players</p>
            <h2>The invited field</h2>
          </div>
          <span class="count-pill">{{ freeTicketPlayers.length }} free / {{ buyInPlayers.length }} buy-in</span>
        </div>

        <label v-if="state.players.length" class="player-search">
          <span>Search player</span>
          <input v-model="playerSearch" type="search" placeholder="Find a player by name" />
        </label>

        <div v-if="filteredPlayers.length" class="player-grid">
          <article
            v-for="player in filteredPlayers"
            :key="player.id"
            class="player-row"
            :class="{ 'player-row--eliminated': player.eliminatedAt }"
          >
            <span class="seat-token">{{ player.name.slice(0, 1).toUpperCase() }}</span>
            <div>
              <strong>{{ player.name }}</strong>
              <span>
                {{ player.eliminatedAt ? 'Eliminated' : 'Active at table' }}
                · {{ player.ticketType === 'free' ? 'Free ticket' : 'Buy-in ticket' }}
                <template v-if="player.reviveChips"> · Revived +{{ formatMoney(player.reviveChips) }}</template>
              </span>
            </div>
            <button
              v-if="!player.eliminatedAt"
              class="button button-danger"
              type="button"
              @click="handleEliminatePlayer(player.id)"
            >
              Eliminate
            </button>
            <button v-else class="button button-secondary" type="button" @click="revivePlayer(player.id)">
              Revive
            </button>
          </article>
        </div>

        <div v-else-if="state.players.length" class="empty-state">
          <strong>No matching players</strong>
          <span>Try a different player name.</span>
        </div>

        <div v-else class="empty-state">
          <strong>No players yet</strong>
          <span>Open admin and add the tournament entries before play starts.</span>
        </div>
      </div>

      <aside class="prize-board" aria-label="Prize rewards">
        <div class="section-heading">
          <div>
            <p class="eyebrow">Rewards</p>
            <h2>Charity payouts</h2>
          </div>
        </div>

        <ol v-if="state.prizes.length" class="prize-list prize-podium">
          <li v-for="prize in state.prizes" :key="prize.id" :class="`prize-place prize-place--${prize.place}`">
            <span class="place-medal">#{{ prize.place }}</span>
            <div class="prize-ticket">
              <span class="prize-suit" aria-hidden="true">{{ prize.place <= 3 ? '♦' : prize.place <= 5 ? '♥' : '♣' }}</span>
              <small>{{ prize.place === 1 ? 'Top charity' : prize.place === 2 ? 'Second charity' : 'Third charity' }}</small>
              <strong>{{ prize.reward || 'TBD' }}</strong>
            </div>
          </li>
        </ol>
      </aside>
    </section>

    <section class="standings-board" aria-label="Auto generated player ranking">
      <div class="section-heading standings-heading">
        <div>
          <p class="eyebrow">Ranking</p>
          <h2>Tournament standings</h2>
        </div>
        <span class="count-pill">{{ activePlayers.length }} live / {{ eliminatedPlayers.length }} eliminated</span>
      </div>

      <div v-if="playerRankings.length" class="standings-table">
        <div class="standings-row standings-row--head" aria-hidden="true">
          <span>Rank</span>
          <span>Player</span>
          <span>Status</span>
          <span>Reward</span>
        </div>
        <article
          v-for="ranking in playerRankings"
          :key="ranking.id"
          class="standings-row"
          :class="{
            'standings-row--active': ranking.status === 'active',
            'standings-row--outside-itm': ranking.status === 'eliminated' && !ranking.reward,
            'standings-row--podium': ranking.rank && ranking.rank <= 3,
            'standings-row--rewarded': ranking.reward,
            'standings-row--bubble-active': ranking.status === 'active' && isBubbleTime,
            'standings-row--itm-active': ranking.status === 'active' && isInTheMoney,
          }"
        >
          <span class="standings-rank">{{ ranking.rank ? `#${ranking.rank}` : 'Live' }}</span>
          <strong class="standings-player">{{ ranking.name }}</strong>
          <span class="standings-status">{{ ranking.status === 'active' ? 'Still playing' : 'Eliminated' }}</span>
          <span class="standings-reward">{{ rankingRewardText(ranking) }}</span>
        </article>
      </div>

      <div v-else class="empty-state">
        <strong>No standings yet</strong>
        <span>Add players to start the tournament ranking table.</span>
      </div>
    </section>

    <SpinWheel
      v-if="activeWheel"
      :choices="activeWheel === 'winner' ? state.winnerWheelChoices : state.eliminatedWheelChoices"
      :eyebrow="activeWheel === 'winner' ? activeWinnerEyebrow : 'Player eliminated'"
      :title="activeWheel === 'winner' ? activeWinnerTitle : 'Eliminated Wheel'"
      :variant="activeWheel"
      @close="activeWheel = null"
      @result="handleWheelResult"
    />

    <div
      v-if="pendingEliminatePlayer"
      class="confirm-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Confirm player elimination"
      @click="cancelEliminate"
    >
      <section class="confirm-dialog" @click.stop>
        <p class="eyebrow">Elimination Check</p>
        <h2>Eliminate {{ pendingEliminatePlayer.name }}?</h2>
        <p>This will move the player into the tournament standings and may affect paid places.</p>
        <div class="confirm-actions">
          <button class="button button-ghost" type="button" @click="cancelEliminate">Cancel</button>
          <button class="button button-danger" type="button" @click="confirmEliminate">Confirm Eliminate</button>
        </div>
      </section>
    </div>
  </main>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { audioState, playEliminatedSound, toggleBgm } from '../audio'
import SpinWheel from '../components/SpinWheel.vue'
import {
  addWheelHistory,
  activePlayers,
  averageStack,
  bubblePlayersAway,
  buyInPlayers,
  buyInPool,
  clearWheelHistory,
  eliminatedPlayers,
  freeTicketPlayers,
  eliminatePlayer,
  isBubbleTime,
  isInTheMoney,
  pauseTimer,
  paidPlaceCount,
  playerRankings,
  resetTimer,
  revivePlayer,
  sortedPlayers,
  startTimer,
  state,
  timerDisplay,
  totalChips,
  type PlayerRanking,
  type WheelHistoryEntry,
  type WheelVariant,
} from '../tournament'
import { formatMoney } from '../utils/format'

defineEmits<{
  navigate: [path: string]
}>()

const activeWheel = ref<WheelVariant | null>(null)
const activeWinnerTable = ref<number | null>(null)
const pendingEliminatePlayerId = ref<string | null>(null)
const isFullscreen = ref(Boolean(document.fullscreenElement))
const playerSearch = ref('')
const pendingEliminatePlayer = computed(() =>
  state.players.find((player) => player.id === pendingEliminatePlayerId.value) || null,
)
const tableNumbers = computed(() =>
  state.winnerWheelTables
    .map((isEnabled, index) => (isEnabled ? index + 1 : null))
    .filter((tableNumber): tableNumber is number => tableNumber !== null),
)
const activeWinnerTitle = computed(() =>
  shouldShowWinnerTableIndex.value && activeWinnerTable.value
    ? `Table ${activeWinnerTable.value} Winner Wheel`
    : 'Winner Wheel',
)
const activeWinnerEyebrow = computed(() =>
  shouldShowWinnerTableIndex.value && activeWinnerTable.value
    ? `Round winner · Table ${activeWinnerTable.value}`
    : 'Round winner',
)
const shouldShowWinnerTableIndex = computed(() => tableNumbers.value.length > 1)
const itmStatusLabel = computed(() => {
  if (!state.players.length) return 'ITM Watch'
  if (isInTheMoney.value) return 'Paid Places Locked'
  if (isBubbleTime.value) return 'Bubble Time'
  return 'To The Money'
})
const itmStatusValue = computed(() => {
  if (!state.players.length) return 'Waiting'
  if (isInTheMoney.value) return 'ITM'
  if (isBubbleTime.value) return '1 out'
  return `${bubblePlayersAway.value} out`
})

const filteredPlayers = computed(() => {
  const query = playerSearch.value.trim().toLowerCase()

  if (!query) {
    return sortedPlayers.value
  }

  return sortedPlayers.value.filter((player) => player.name.toLowerCase().includes(query))
})

function openWheel(variant: WheelVariant, tableNumber: number | null = null) {
  activeWheel.value = variant
  activeWinnerTable.value = variant === 'winner' ? tableNumber : null
}

function handleEliminatePlayer(playerId: string) {
  pendingEliminatePlayerId.value = playerId
}

function confirmEliminate() {
  if (!pendingEliminatePlayer.value) {
    cancelEliminate()
    return
  }

  void playEliminatedSound()
  eliminatePlayer(pendingEliminatePlayer.value.id)
  pendingEliminatePlayerId.value = null
}

function cancelEliminate() {
  pendingEliminatePlayerId.value = null
}

function handleWheelResult(result: string) {
  if (!activeWheel.value) {
    return
  }

  addWheelHistory(activeWheel.value, result, activeWinnerTable.value)
}

async function toggleFullscreen() {
  if (document.fullscreenElement) {
    await document.exitFullscreen()
    return
  }

  await document.documentElement.requestFullscreen()
}

function syncFullscreenState() {
  isFullscreen.value = Boolean(document.fullscreenElement)
}

function winnerWheelButtonTitle(tableNumber: number) {
  return shouldShowWinnerTableIndex.value ? `Table ${tableNumber} Winner` : 'Winner Wheel'
}

function wheelHistoryMeta(entry: WheelHistoryEntry) {
  const source =
    entry.variant === 'winner'
      ? entry.tableNumber
        ? `Table ${entry.tableNumber} winner`
        : 'Winner wheel'
      : 'Eliminated wheel'

  return `${source} · ${new Date(entry.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
}

function rankingRewardText(ranking: PlayerRanking) {
  if (ranking.reward) {
    return ranking.reward
  }

  return ranking.status === 'active' ? 'Waiting for final placement' : 'Outside ITM'
}

onMounted(() => {
  document.addEventListener('fullscreenchange', syncFullscreenState)
})

onUnmounted(() => {
  document.removeEventListener('fullscreenchange', syncFullscreenState)
})
</script>
