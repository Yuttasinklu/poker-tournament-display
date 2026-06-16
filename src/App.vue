<template>
  <component :is="currentPage" @navigate="navigate" />
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import AdminPage from './views/AdminPage.vue'
import LandingPage from './views/LandingPage.vue'

const currentPath = ref(window.location.pathname)

const currentPage = computed(() => (currentPath.value === '/admin' ? AdminPage : LandingPage))

function navigate(path: string) {
  window.history.pushState(null, '', path)
  currentPath.value = window.location.pathname
}

function syncPath() {
  currentPath.value = window.location.pathname
}

onMounted(() => {
  window.addEventListener('popstate', syncPath)
})

onUnmounted(() => {
  window.removeEventListener('popstate', syncPath)
})
</script>
