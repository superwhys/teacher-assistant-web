<script setup lang="ts">
import { computed, ref, watch } from "vue"
import type { DailyActivity } from "@/types/classroom"

const props = defineProps<{ days: DailyActivity[] }>()
const active = ref('')
const scroller = ref<HTMLDivElement>()
const peak = computed(() => Math.max(1, ...props.days.map(day => Math.max(day.awarded, day.deducted))))
const detail = computed(() => props.days.find(day => day.date === active.value) ?? props.days[props.days.length - 1])
watch([scroller, () => props.days[props.days.length - 1]?.date], ([el]) => {
    active.value = ''
    if (el) el.scrollLeft = el.scrollWidth
}, { flush: 'post' })
</script>

<template>
    <figure v-if="detail" class="activity-trend">
        <figcaption aria-live="polite">
            <time>{{ detail.date }}</time>
            <span>加分 +{{ detail.awarded }}</span>
            <span>扣分 −{{ detail.deducted }}</span>
            <small>{{ detail.records }} 次</small>
        </figcaption>
        <div class="trend-scroll" ref="scroller">
            <div class="bars">
                <button v-for="day in days" :key="day.date" type="button" :aria-pressed="day.date === detail.date"
                    :aria-label="day.date + '，加 ' + day.awarded + '，扣 ' + day.deducted" @click="active = day.date">
                    <span class="pair">
                        <i :style="{ transform: 'scaleY(' + day.awarded / peak + ')' }" />
                        <i :style="{ transform: 'scaleY(' + day.deducted / peak + ')' }" />
                    </span>
                    <span>{{ day.date.slice(5).replace('-', '/') }}</span>
                </button>
            </div>
        </div>
    </figure>
</template>

<style scoped>
.activity-trend { margin:0; display:grid; grid-template-columns:minmax(0,1fr); gap:12px; font-variant-numeric:tabular-nums; }
figcaption { display:flex; flex-wrap:wrap; align-items:center; gap:6px 13px; color:var(--ta-text-secondary); font-size:13px; }
figcaption span { display:inline-flex; align-items:center; gap:4px; }
figcaption span::before { content:""; height:9px; width:9px; background:var(--ta-blue); border-radius:3px; }
figcaption span + span::before { background:var(--ta-orange); }
small { font-size:12px; }
.trend-scroll { overflow-x:auto; padding:3px; }
.bars { display:flex; gap:2px; min-height:146px; }
.bars button { display:grid; gap:5px; grid-template-rows:1fr auto; min-width:40px; flex:1; font-size:12px; color:var(--ta-text-secondary); border:0; background:transparent; border-radius:7px; padding:6px 1px; cursor:pointer; }
.bars button[aria-pressed=true] { background:var(--ta-surface-muted); color:var(--ta-blue); }
.pair { display:flex; justify-content:center; gap:3px; border-bottom:1px solid var(--ta-line); }
.pair i { width:min(16px,36%); border-radius:4px 4px 0 0; background:var(--ta-blue); transform-origin:bottom; transition:transform 220ms cubic-bezier(.23,1,.32,1); }
.bars button[aria-pressed=false] i { opacity:.7; }
.pair i+i { background:var(--ta-orange); }
</style>
