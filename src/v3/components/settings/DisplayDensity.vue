<script setup lang="ts">
import { density } from '@/utils/displayDensity'

const densities = [
    { id: 'comfortable', name: '舒适' },
    { id: 'compact', name: '紧凑' },
] as const
</script>

<template>
    <section class="density" aria-labelledby="density-title">
        <div>
            <h2 id="density-title">显示密度</h2>
            <span>在此浏览器生效</span>
        </div>
        <div class="choices" role="group" aria-label="显示密度">
            <button v-for="item in densities" :key="item.id" type="button" :aria-pressed="density === item.id"
                @click="density = item.id">{{ item.name }}</button>
        </div>
    </section>
</template>

<style scoped>
.density {
    padding: 18px 0;
    border-bottom: 1px solid var(--ta-line);
    color: var(--ta-text);
    font-size: 14px;
}
.density, .choices, button {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
}
h2 { margin: 0; font-size: 18px; }
span { color: var(--ta-text-secondary); font-size: 13px; }
.choices { gap: 2px; background: var(--ta-surface-muted); padding: 4px; border-radius: 10px; }
button {
    flex: 1 0 auto;
    min-height: 40px;
    justify-content: center;
    padding: 4px 12px;
    background: transparent;
    color: var(--ta-text-secondary);
    border-radius: 7px;
    border: 1px solid transparent;
    cursor: pointer;
    transition: background-color 150ms ease, color 150ms ease;
}
button[aria-pressed=true] {
    border-color: var(--ta-line);
    color: var(--ta-blue);
    background: var(--ta-surface-solid);
    box-shadow: var(--ta-shadow-1);
    font-weight: 650;
}
@media (max-width: 580px) {
    .choices { width: 100%; }
    button { min-height: 44px; padding: 4px 6px; }
}
</style>
