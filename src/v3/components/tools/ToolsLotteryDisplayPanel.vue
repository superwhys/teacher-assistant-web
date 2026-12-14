<template>
    <section class="tools-lottery-display-panel">
        <div class="display-stage" :class="{ 'with-wheel': displayStyle === 'wheel' && segments.length, 'is-selected': isSelected, 'is-rolling': isRolling }">
            <span class="display-stage__badge">{{ statusLabel }}</span>
            <div v-if="displayStyle === 'wheel' && segments.length" class="wheel-wrap" aria-hidden="true">
                <div ref="wheel" class="wheel" :style="{ background: wheelBackground, transform: 'rotate(' + angle + 'deg)' }">
                    <template v-for="slice in slices" :key="slice.start">
                        <span v-if="slice.end - slice.start >= 30" :style="{ transform: 'rotate(' + slice.mid + 'deg)' }">{{ slice.name }}</span>
                    </template>
                </div>
                <span class="wheel-arrow"></span>
                <i-ep-trophy class="wheel-center" />
            </div>
            <div v-else-if="!currentName" class="display-stage__icon"><i-ep-trophy /></div>
            <div class="display-result">
                <div :key="revision" class="display-name" :class="{ 'is-placeholder': !currentName, revealed: isSelected, 'is-wheel': displayStyle === 'wheel' }">
                    {{ winners.length > 1 ? winners.length + ' 份奖励' : currentName || "准备就绪" }}
                </div>
                <div v-if="winners[0]?.studentName" class="winner-list" aria-live="polite">
                    <div v-for="winner in winners" :key="winner.studentId">
                        <strong>{{ winner.studentName }}</strong>
                        <span>{{ winner.prizeName }}</span>
                    </div>
                </div>
                <p class="display-meta">{{ statusMeta }}</p>
            </div>
        </div>

        <div class="display-actions">
            <button type="button" class="primary-button" :disabled="!canWrite || (!isRolling && (!hasClass || enabledPrizeCount === 0 || saving || loading))"
                @click="canWrite && emit('toggleRolling')">
                {{ isRolling ? "停止抽奖" : saving ? "保存记录中…" : loading ? "加载记录中…" : "开始抽奖" }}
            </button>
            <button type="button" class="ghost-button" :disabled="!canWrite || (!hasClass || isRolling || enabledPrizeCount === 0 || saving || loading)"
                @click="canWrite && emit('drawOnce')">
                {{ drawCount ? "为 " + drawCount + " 人抽奖" : "抽取 1 次" }}
            </button>
        </div>
    </section>
</template>

<script setup lang="ts">
import { useBusinessAccess } from "@/composables/useBusinessAccess";
import { computed, onBeforeUnmount, ref, watch } from "vue";

const { canWrite } = useBusinessAccess()

defineOptions({ name: "ToolsLotteryDisplayPanel" })

/** 定义抽奖展示面板属性。 */
interface ToolsLotteryDisplayPanelProps {
    displayStyle?: 'cards' | 'wheel'
    segments?: { name: string; weight: number }[]
    winners?: { studentName?: string; studentId?: number; prizeName: string }[]
    drawCount?: number
    revision?: number
    currentName: string
    currentPoolName: string
    enabledPrizeCount: number
    isRolling: boolean
    isSelected: boolean
    saving: boolean
    loading: boolean
    hasClass: boolean
    currentClassName: string
}

const props = withDefaults(defineProps<ToolsLotteryDisplayPanelProps>(), {
    displayStyle: 'cards', winners: () => [], segments: () => [], drawCount: 0, revision: 0,
})
const wheel = ref<HTMLElement>()
let spin: Animation | undefined
const angle = ref(0)
const slices = computed(() => {
    const total = props.segments.reduce((sum, item) => sum + item.weight, 0)
    let edge = 0
    return props.segments.map(item => {
        const start = edge
        edge += item.weight * 360 / total
        return { name: item.name, start, end: edge, mid: (edge + start) / 2 }
    })
})
const wheelBackground = computed(() => {
    const colors = ['var(--ta-blue-soft)', 'var(--ta-orange-soft)', 'var(--ta-purple-soft)', 'var(--ta-red-soft)']
    return 'conic-gradient(' + slices.value.map((s,i) => colors[i % colors.length] + ' ' + s.start + 'deg ' + s.end + 'deg').join(',') + ')'
})

watch(() => [props.isRolling, props.revision, props.displayStyle] as const, () => {
    const element = wheel.value
    if (!element) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const transform = getComputedStyle(element).transform
    const matrix = new DOMMatrix(transform === 'none' ? undefined : transform)
    const start = Math.atan2(matrix.b, matrix.a) * 180 / Math.PI
    spin?.cancel()
    if (props.isRolling && !reduce) {
        spin = element.animate([{ transform: 'rotate(' + start + 'deg)' }, { transform: 'rotate(' + (start + 360) + 'deg)' }], { duration: 1100, iterations: Infinity })
    } else if (!props.isRolling && props.winners.length) {
        const target = -(slices.value.find(s => s.name === props.winners[0]?.prizeName)?.mid ?? 0)
        angle.value = target
        if (!reduce) {
            const end = start + ((target - start + 720) % 360) + 360
            spin = element.animate([{ transform: 'rotate(' + start + 'deg)' }, { transform: 'rotate(' + end + 'deg)' }], {
                duration: 1250, easing: 'cubic-bezier(.18,.72,.25,1)',
            })
        }
    }
}, { flush: 'post' })
onBeforeUnmount(() => spin?.cancel())

const emit = defineEmits<{
    (e: "toggleRolling"): void
    (e: "drawOnce"): void
}>()

/** 返回当前抽奖展示状态文案。 */
const statusLabel = computed<string>(() => {
    if (props.isRolling) {
        return "滚动中"
    }

    if (props.isSelected) {
        return "开奖结果"
    }

    return "抽奖展示"
})

/** 返回展示区底部的状态说明。 */
const statusMeta = computed<string>(() => {
    if (!props.hasClass) {
        return "请先在页面顶部选择班级"
    }
    if (!props.currentPoolName) {
        return "请先创建或选择一个奖池"
    }

    if (props.enabledPrizeCount === 0) {
        return `${props.currentClassName} · ${props.currentPoolName} · 暂无可用奖品`
    }

    if (props.isRolling) {
        return `${props.currentClassName} · ${props.currentPoolName} · 点击停止抽奖查看结果`
    }

    return `${props.currentClassName} · ${props.currentPoolName} · ${props.enabledPrizeCount} 个奖品可抽`
})
</script>

<style scoped>
.tools-lottery-display-panel {
    min-width: 0;
    min-height: 430px;
    padding: 20px;
    display: grid;
    container-type: inline-size;
    grid-template-rows: minmax(320px, 1fr) auto;
    gap: 14px;
    border: 1px solid var(--ta-line);
    border-radius: var(--ta-radius-large);
    background: var(--ta-surface);
    box-shadow: var(--ta-shadow-1);
}

.display-stage {
    position: relative;
    min-height: 320px;
    min-width: 0;
    padding: 44px 18px 20px;
    overflow: auto;
    display: flex;
    align-items: center;
    justify-content: safe center;
    flex-direction: column;
    border-radius: var(--ta-radius-large);
    background: var(--ta-surface-muted);
    text-align: center;
}

.display-stage.is-rolling {
    box-shadow: inset 0 0 0 2px rgba(24, 116, 100, 0.14);
}

.display-stage__badge {
    position: absolute;
    top: 13px;
    left: 13px;
    min-height: 26px;
    padding: 0 9px;
    display: inline-flex;
    align-items: center;
    border-radius: 6px;
    color: var(--ta-blue);
    background: var(--ta-blue-soft);
    font-size: 12px;
    font-weight: 600;
}

.display-stage__icon {
    width: 74px;
    height: 74px;
    display: grid;
    place-items: center;
    border-radius: var(--ta-radius-large);
    color: var(--ta-blue);
    background: var(--ta-blue-soft);
    transition: opacity 180ms ease, transform 180ms ease;
}

.display-stage__icon svg {
    width: 32px;
    height: 32px;
}

.display-stage__icon.is-hidden {
    position: absolute;
    opacity: 0;
    pointer-events: none;
    transform: scale(0.86);
}

.display-name {
    min-height: 1.1em;
    margin-top: 22px;
    font-size: clamp(39px, 5vw, 65px);
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.045em;
    word-break: break-word;
}

.display-name.is-placeholder {
    color: var(--ta-text-tertiary);
}

.display-meta {
    margin: 9px 0 0;
    color: var(--ta-text-tertiary);
    font-size: 14px;
}

.display-result { min-width:0; width:100%; flex:none; overflow-wrap:anywhere; }
.winner-list { display:flex; margin-top:14px; gap:8px; flex-wrap:wrap; justify-content:center; max-height:200px; overflow:auto; width:100%; }
.winner-list div { min-width:0; display:flex; flex-wrap:wrap; gap:10px; align-items:center; padding:10px 15px; background:var(--ta-surface-solid); color:var(--ta-text); border-radius:10px; }
.winner-list span { color:var(--ta-blue); }
.wheel-wrap { width:min(230px,70%); aspect-ratio:1; flex:none; position:relative; margin-top:26px; }
.wheel { position:absolute; inset:0; border-radius:50%; border:4px solid var(--ta-line-strong); }
.wheel span { position:absolute; bottom:50%; left:34%; width:32%; height:45%; transform-origin:bottom center; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:12px; font-weight:600; color:var(--ta-text); }
.wheel-arrow { position:absolute; top:-9px; left:calc(50% - 10px); border:10px solid transparent; border-top:24px solid var(--ta-blue); }
.wheel-center { position:absolute; left:40%; top:40%; width:20%; height:20%; padding:4%; border-radius:50%; color:var(--ta-blue); background:var(--ta-surface-solid); }
.display-name.is-wheel { font-size:clamp(22px,3vw,42px); margin-top:12px; }
.display-name.revealed { color:var(--ta-blue); }
@media(prefers-reduced-motion:no-preference) {
    .display-name.revealed:not(.is-wheel) { animation:card-reveal 360ms cubic-bezier(.23,1,.32,1); }
    @keyframes card-reveal { from { transform:perspective(550px) rotateY(-55deg) scale(.9); opacity:.35; } }
}
@container (min-width: 510px) {
    .display-stage.with-wheel {
        display:grid;
        grid-template-columns:minmax(0, 1.08fr) minmax(0, 1fr);
        gap:20px;
    }
    .with-wheel .wheel-wrap { width:min(100%, 36vh, 345px); margin:0 auto; }
    .with-wheel .display-name { margin-top:0; }
    .with-wheel .winner-list { max-height:clamp(104px, 24vh, 260px); }
}
:global(html.ta-projecting .tools-lottery-display-panel .wheel-wrap) { width:min(44vh, 40vw, 100%); }
:global(html.ta-projecting #app .tools-lottery-display-panel .display-actions button) { min-height:52px; font-size:18px; padding-inline:24px; }
:global(html.ta-projecting .tools-lottery-display-panel .wheel span) { font-size:clamp(12px,1.4vw,21px); }
:global(html.ta-projecting .tools-lottery-display-panel .winner-list) { max-height:37vh; }
@media (max-width:660px) {
    :global(html.ta-projecting .tools-lottery-display-panel .wheel-wrap) { width:min(33vh, 63vw, 100%); }
    :global(html.ta-projecting #app .tools-lottery-display-panel .display-actions button) { font-size:16px; padding-inline:8px; }
}
:global(.ta-projecting .winner-list) { font-size:clamp(20px,2vw,38px); }

.display-actions {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 9px;
    flex-wrap: wrap;
}

.ghost-button,
.primary-button {
    min-width: 120px;
    min-height: 38px;
    padding: 0 13px;
    border: 0;
    border-radius: var(--ta-radius-small);
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;
}

.ghost-button {
    color: var(--ta-text-secondary);
    background: #ffffff;
    box-shadow: inset 0 0 0 1px var(--ta-line-strong);
}

.primary-button {
    color: #ffffff;
    background: var(--ta-blue);
    box-shadow: var(--ta-shadow-1);
}

.ghost-button:disabled,
.primary-button:disabled {
    opacity: 0.42;
}

@media (max-width: 660px) {
    .tools-lottery-display-panel {
        min-height: 360px;
        padding: 16px;
    }

    .display-stage {
        min-height: 260px;
        padding:32px 10px 16px;
    }

    .display-actions {
        position:sticky;
        bottom:calc(84px + env(safe-area-inset-bottom));
        z-index:2;
        padding:5px;
        border-radius:10px;
        background:var(--ta-surface-solid);
        box-shadow:var(--ta-shadow-2);
    }
    :global(html.ta-projecting .tools-lottery-display-panel .display-actions) { bottom:8px; }
    .display-actions button {
        flex: 1 1 0;
        min-width: 0;
    }
}
</style>
