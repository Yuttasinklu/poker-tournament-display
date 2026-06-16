<template>
  <main class="app-canvas admin-page" aria-label="Poker Tournament admin panel">
    <header class="display-header">
      <div>
        <p class="eyebrow">Admin Panel</p>
        <h1>Tournament setup</h1>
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
        <button class="button button-primary" type="button" @click="$emit('navigate', '/')">
          Display
        </button>
      </div>
    </header>

    <section class="admin-grid">
      <form class="panel settings-panel" @submit.prevent>
        <div class="section-heading">
          <div>
            <p class="eyebrow">Basics</p>
            <h2>Event settings</h2>
          </div>
        </div>

        <label class="field">
          <span>Tournament name</span>
          <input :value="state.name" type="text" @input="updateTournamentName(readInput($event))" />
        </label>

        <label class="field">
          <span>Buy-in ticket</span>
          <input
            :value="state.buyInAmount"
            min="0"
            step="1"
            type="number"
            @input="updateBuyInAmount(Number(readInput($event)))"
          />
        </label>

        <label class="field">
          <span>Midas seed / top-up stake ❤️</span>
          <input
            :value="state.supportAmount"
            min="0"
            step="1"
            type="number"
            @input="updateSupportAmount(Number(readInput($event)))"
          />
        </label>

        <div class="generated-prize-pool">
          <span>Charity prize pool</span>
          <strong>{{ formatMoney(state.prizePool) }} THB</strong>
          <small>
            {{ buyInPlayers.length }} buy-in tickets x {{ formatMoney(state.buyInAmount) }} +
            {{ formatMoney(state.supportAmount) }} Midas seed ❤️
          </small>
        </div>

        <label class="field">
          <span>Countdown minutes</span>
          <input
            :value="state.countdownMinutes"
            min="1"
            step="1"
            type="number"
            @input="updateCountdownMinutes(Number(readInput($event)))"
          />
        </label>

        <div class="field">
          <span>Winner wheel tables</span>
          <div class="table-toggle-grid">
            <label v-for="(_, index) in state.winnerWheelTables" :key="index" class="table-toggle">
              <input
                :checked="state.winnerWheelTables[index]"
                type="checkbox"
                @change="updateWinnerWheelTable(index, readChecked($event))"
              />
              <span>Table {{ index + 1 }}</span>
            </label>
          </div>
        </div>

        <div class="timer-actions">
          <button
            v-if="state.timerStatus !== 'running'"
            class="button button-primary"
            type="button"
            @click="startTimer"
          >
            Start timer
          </button>
          <button v-else class="button button-secondary" type="button" @click="pauseTimer">Pause timer</button>
          <button class="button button-ghost" type="button" @click="resetTimer">Reset timer</button>
        </div>
      </form>

      <section class="panel settings-panel">
        <div class="section-heading">
          <div>
            <p class="eyebrow">Rewards</p>
            <h2>Auto paid places</h2>
          </div>
        </div>

        <p class="formula-note">
          Charity payouts follow the event poster: 1st place 60%, 2nd place 25%, and 3rd place 15%.
          Free-ticket entries do not add to the pool.
        </p>

        <ol class="generated-prize-list">
          <li v-for="prize in state.prizes" :key="prize.id">
            <span>#{{ prize.place }}</span>
            <strong>{{ prize.reward }}</strong>
          </li>
        </ol>
      </section>
    </section>

    <section class="panel settings-panel blind-settings-panel">
      <div class="section-heading">
        <div>
          <p class="eyebrow">Blinds & Chips</p>
          <h2>Current level</h2>
        </div>
      </div>

      <div class="blind-settings-grid">
        <label class="field">
          <span>Starting stack</span>
          <input
            :value="state.startingStack"
            min="0"
            step="100"
            type="number"
            @input="updateStartingStack(Number(readInput($event)))"
          />
        </label>

        <label class="field">
          <span>Revive chips</span>
          <input
            :value="state.reviveChips"
            min="0"
            step="100"
            type="number"
            @input="updateReviveChips(Number(readInput($event)))"
          />
        </label>

        <label class="field">
          <span>Small blind</span>
          <input
            :value="state.smallBlind"
            min="0"
            step="25"
            type="number"
            @input="updateSmallBlind(Number(readInput($event)))"
          />
        </label>

        <label class="field">
          <span>Big blind</span>
          <input
            :value="state.bigBlind"
            min="0"
            step="25"
            type="number"
            @input="updateBigBlind(Number(readInput($event)))"
          />
        </label>
      </div>

      <p class="formula-note">
        Update blinds manually when the clock level finishes. Revived players add revive chips to total chips, so
        average stack updates after each revive.
      </p>
    </section>

    <section class="panel settings-panel file-save-panel">
      <div class="section-heading">
        <div>
          <p class="eyebrow">Local Save File</p>
          <h2>Save tournament data to JSON</h2>
        </div>
      </div>
      <p class="file-save-note">
        Choose a local JSON file once. After that, changes auto-save to the selected file while this page stays open.
      </p>
      <div class="timer-actions">
        <button class="button button-primary" type="button" @click="connectStateFile">
          Choose Save File
        </button>
        <button class="button button-secondary" type="button" @click="loadStateFromFile">
          Load File
        </button>
        <button class="button button-ghost" type="button" @click="exportStateToJson">
          Export JSON
        </button>
      </div>
      <p class="file-save-status">
        <strong>{{ fileStorage.isConnected ? fileStorage.fileName : 'No file connected' }}</strong>
        <span v-if="fileStorage.lastSavedAt">Last saved {{ fileStorage.lastSavedAt }}</span>
        <span v-else-if="!fileStorage.isSupported">File picker unsupported. Export JSON is available.</span>
      </p>
      <p v-if="fileStorage.error" class="file-save-error">{{ fileStorage.error }}</p>
    </section>

    <section class="admin-grid">
      <section class="panel settings-panel">
        <div class="section-heading">
          <div>
            <p class="eyebrow">Winner Wheel</p>
            <h2>Round winner choices</h2>
          </div>
        </div>
        <label class="field">
          <span>One choice per line</span>
          <textarea
            :value="state.winnerWheelChoices.join('\n')"
            rows="6"
            @input="updateWheelChoices('winner', readTextarea($event))"
          ></textarea>
        </label>
      </section>

      <section class="panel settings-panel">
        <div class="section-heading">
          <div>
            <p class="eyebrow">Eliminated Wheel</p>
            <h2>Elimination choices</h2>
          </div>
        </div>
        <label class="field">
          <span>One choice per line</span>
          <textarea
            :value="state.eliminatedWheelChoices.join('\n')"
            rows="6"
            @input="updateWheelChoices('eliminated', readTextarea($event))"
          ></textarea>
        </label>
      </section>
    </section>

    <section class="content-grid admin-content">
      <div class="panel player-board">
        <div class="section-heading">
          <div>
            <p class="eyebrow">Entries</p>
            <h2>Players</h2>
          </div>
          <span class="count-pill">{{ activePlayers.length }} active / {{ eliminatedPlayers.length }} out</span>
        </div>

        <form class="add-player-form" @submit.prevent="submitPlayer">
          <input v-model="playerName" autocomplete="off" placeholder="Player name" type="text" />
          <select v-model="playerTicketType" aria-label="Ticket type">
            <option value="buy-in">Buy-in ticket</option>
            <option value="free">Free ticket</option>
          </select>
          <button class="button button-primary" type="submit">Add Player</button>
        </form>

        <div v-if="sortedPlayers.length" class="player-list-compact">
          <article
            v-for="player in sortedPlayers"
            :key="player.id"
            class="player-row"
            :class="{ 'player-row--eliminated': player.eliminatedAt }"
          >
            <div>
              <input
                :aria-label="`Edit ${player.name}`"
                :value="player.name"
                type="text"
                @change="renamePlayer(player.id, readInput($event))"
              />
              <span>
                {{ player.eliminatedAt ? 'Eliminated' : 'Active' }}
                · {{ player.ticketType === 'free' ? 'Free ticket' : 'Buy-in ticket' }}
                <template v-if="player.reviveChips"> · Revived +{{ formatMoney(player.reviveChips) }}</template>
              </span>
            </div>
            <div class="row-actions">
              <select
                :aria-label="`Ticket type for ${player.name}`"
                :value="player.ticketType"
                @change="updatePlayerTicketType(player.id, readTicketType($event))"
              >
                <option value="buy-in">Buy-in</option>
                <option value="free">Free</option>
              </select>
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
              <button class="button button-ghost" type="button" @click="removePlayer(player.id)">Remove</button>
            </div>
          </article>
        </div>

        <div v-else class="empty-state">
          <strong>No players yet</strong>
          <span>Add up to around 30 entries before the tournament starts.</span>
        </div>
      </div>

      <aside class="panel danger-zone">
        <div class="section-heading">
          <div>
            <p class="eyebrow">Reset</p>
            <h2>Start over</h2>
          </div>
        </div>
        <p>
          Restore Poker for Charity with 30,000 THB Midas seed, 300 THB buy-ins, and the free-ticket invited field.
        </p>
        <button class="button button-danger" type="button" @click="seedCharityEvent">Seed Charity Event</button>
      </aside>
    </section>
  </main>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { audioState, playEliminatedSound, toggleBgm } from '../audio'
import {
  activePlayers,
  addPlayer,
  buyInPlayers,
  connectStateFile,
  eliminatedPlayers,
  eliminatePlayer,
  exportStateToJson,
  fileStorage,
  loadStateFromFile,
  pauseTimer,
  renamePlayer,
  removePlayer,
  resetTimer,
  revivePlayer,
  seedCharityEvent,
  sortedPlayers,
  startTimer,
  state,
  updateBuyInAmount,
  updateBigBlind,
  updateCountdownMinutes,
  updateSmallBlind,
  updateReviveChips,
  updateStartingStack,
  updateSupportAmount,
  updateTournamentName,
  updatePlayerTicketType,
  updateWinnerWheelTable,
  updateWheelChoices,
  type TicketType,
} from '../tournament'
import { formatMoney } from '../utils/format'

defineEmits<{
  navigate: [path: string]
}>()

const playerName = ref('')
const playerTicketType = ref<TicketType>('buy-in')

function submitPlayer() {
  addPlayer(playerName.value, playerTicketType.value)
  playerName.value = ''
}

function handleEliminatePlayer(playerId: string) {
  const player = sortedPlayers.value.find((candidate) => candidate.id === playerId)

  if (!player || !window.confirm(`Eliminate ${player.name}? This will update standings and paid places.`)) {
    return
  }

  void playEliminatedSound()
  eliminatePlayer(playerId)
}

function readInput(event: Event) {
  return (event.target as HTMLInputElement).value
}

function readTextarea(event: Event) {
  return (event.target as HTMLTextAreaElement).value
}

function readChecked(event: Event) {
  return (event.target as HTMLInputElement).checked
}

function readTicketType(event: Event): TicketType {
  return (event.target as HTMLSelectElement).value === 'free' ? 'free' : 'buy-in'
}
</script>
