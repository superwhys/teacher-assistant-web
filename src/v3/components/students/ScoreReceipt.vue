<script setup lang="ts">
defineProps<{
    result?: string
    pending?: string
    disabled?: boolean
}>()
defineEmits<{ undo: []; retry: [] }>()
</script>

<template>
    <div v-if="pending || result" class="score-receipt" :class="{ uncertain: pending }" role="status">
        <span>{{ pending ? '结果未确认 · ' + pending : result }}</span>
        <button v-if="pending" type="button" :disabled="disabled" @click="$emit('retry')">重试本次</button>
        <button v-else type="button" :disabled="disabled" @click="$emit('undo')">撤回本次</button>
    </div>
</template>

<style scoped>
.score-receipt {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 0 10px;
    border-radius: var(--ta-radius-medium);
    font-size: 13px;
    background: var(--ta-blue-soft);
    color: var(--ta-blue);
    overflow-wrap: anywhere;
}
.uncertain { background: var(--ta-orange-soft); color: var(--ta-orange); }
button {
    flex: none;
    min-height: 44px;
    padding: 0 4px;
    border: 0;
    background: transparent;
    color: inherit;
    font-weight: 600;
    cursor: pointer;
}
button:disabled { opacity: 0.5; }
</style>
