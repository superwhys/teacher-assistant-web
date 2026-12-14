<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const projecting = ref(false)
const emit = defineEmits<{ change: [enabled: boolean] }>()
let native = false

function setProjecting(value: boolean) {
    projecting.value = value
    document.documentElement.classList.toggle('ta-projecting', value)
    emit('change', value)
}

function stop() {
    if (!projecting.value) return
    setProjecting(false)
    if (native && document.fullscreenElement) void document.exitFullscreen().catch(() => {})
    native = false
}

async function toggle() {
    if (projecting.value) return stop()
    setProjecting(true)
    // 教室内嵌浏览器可能限制全屏，仍保留无侧栏展示布局。
    if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        try {
            await document.documentElement.requestFullscreen()
            native = true
            if (!projecting.value && document.fullscreenElement) await document.exitFullscreen()
        } catch { native = false }
    }
}

function sync() {
    if (native && !document.fullscreenElement) stop()
}

function escape(event: KeyboardEvent) {
    if (event.key === 'Escape' && !document.querySelector('[role="dialog"]')) stop()
}

onMounted(() => {
    document.addEventListener('fullscreenchange', sync)
    document.addEventListener('keydown', escape)
})
onBeforeUnmount(() => {
    document.removeEventListener('fullscreenchange', sync)
    document.removeEventListener('keydown', escape)
    stop()
})
</script>

<template>
    <button type="button" class="ghost-button projection-trigger" :aria-pressed="projecting" @click="toggle">
        <i-ep-full-screen aria-hidden="true" />{{ projecting ? '退出展示' : '大屏展示' }}
    </button>
</template>

<style>
html.ta-projecting #app .main-view { display: block; }
html.ta-projecting #app .main-view :is(.main-view__aside,.main-view__sticky-top,.main-view__notices,.mobile-nav,.tools-standalone-page-frame__back) { display: none; }
html.ta-projecting #app .main-view__content { padding: clamp(12px, 2vw, 38px); max-width: none; }
html.ta-projecting #app .main-view__content .tools-standalone-page-frame { min-height: calc(100dvh - 5vw); }
html.ta-projecting #app .main-view .projection-trigger { min-height: 44px; }
</style>
