<template>
    <ToolsCardPanel
        eyebrow="点名器"
        title="随机点名"
        :status-label="loading ? '正在加载' : rosterError ? '名单未载入' : `已点 ${progress} / ${eligible.length} 人`"
        status-tone-class="status-chip--green"
        tone-class="tools-card-panel--rollcall"
    >
        <div v-if="!showOpenPageAction" class="draw-options">
            <label><input type="checkbox" v-model="noRepeat" :disabled="blocked" />本轮不重复</label>
            <label>每次
                <el-select v-model="drawCount" :disabled="blocked" aria-label="抽取人数" class="draw-count">
                    <el-option v-for="n in Math.min(12, Math.max(1, students.length))" :key="n" :value="n" :label="n + ' 人'" />
                </el-select>
            </label>
            <el-select v-if="teams.length" v-model="groupId" class="draw-group" aria-label="点名分组" :disabled="blocked" @change="resetRound(true)">
                <el-option label="全部小组" :value="0" />
                <el-option v-for="team in teams" :key="team.id" :value="team.id!" :label="team.name" />
            </el-select>
            <button type="button" class="ghost-button" :disabled="blocked" @click="editing = true">临时跳过 {{ excluded.length || '' }}</button>
            <button type="button" class="ghost-button" :disabled="blocked" @click="resetRound()">新一轮</button>
        </div>
        <div v-if="error" role="alert" class="draw-error">{{ error }} <button type="button" class="ghost-button" @click="reload">刷新</button></div>
        <div class="rollcall-display" aria-live="polite" :class="{ many: picked.length > 1 }">
            <div v-if="!flashing && picked.length <= 1" class="rollcall-display__avatar">{{ selected?.name.slice(0, 1) || "TA" }}</div>
            <div v-if="flashing" class="rollcall-display__name is-drawing" aria-hidden="true">{{ flashing }}</div>
            <div v-else class="rollcall-display__name" :key="picked.map(s => s.id).join('-')">
                <span v-for="s in picked" :key="s.id">{{ s.name }}</span>
                <template v-if="!picked.length">准备就绪</template>
            </div>
            <p v-if="rosterError" role="alert">学生名单加载失败，请重新加载。</p>
            <p v-else-if="!flashing && selected && picked.length === 1" class="rollcall-balance">可用积分 {{ selected.availablePoints }}</p>
            <p v-else-if="!selected">{{ loading ? "正在加载学生名单…" : students.length ? "点击随机点名抽取学生" : "当前班级暂无学生" }}</p>
        </div>

        <div v-if="selected && !flashing" class="rollcall-score">
            <button v-if="pending && canScore" type="button" class="action-button" :disabled="applying" @click="retryScore">重试本次</button>
            <button v-if="last && feedback && canScore && !pending" type="button" class="action-button" :disabled="applying" @click="undoScore">撤回本次</button>
            <p v-if="feedback" class="rollcall-score__feedback" role="status">{{ feedback.text }}</p>
            <template v-if="canScore && !feedback?.uncertain">
                <template v-if="!feedback">
                    <button v-for="rule in quickRules" :key="rule.id" type="button" class="action-button"
                        :disabled="applying" @click="applyRule(rule)">
                        {{ rule.name }} {{ rule.sign === 'plus' ? '+' : '−' }}{{ Math.abs(rule.points) }}
                    </button>
                </template>
                <button type="button" class="action-button" :disabled="applying" @click="openSelector">
                    {{ feedback ? "继续评分" : "选择评分规则" }}
                </button>
            </template>
        </div>

        <template #actions>
            <button v-if="flashing" type="button" class="action-button action-button--primary" @click="reveal">跳过动效</button>
            <button v-else-if="rosterError" type="button" class="action-button action-button--primary" @click="loadRoster">重新加载名单</button>
            <button v-else type="button" class="action-button action-button--primary"
                :disabled="!canWrite || !eligible.length || blocked" @click="pick">
                <template v-if="!remaining.length && eligible.length">开始下一轮</template>
                <template v-else>
                {{ selected ? (drawCount > 1 ? "抽取下一组" : "点下一位") : "随机点名" }}</template>
            </button>
            <button type="button" class="action-button roster-link" @click="emit('openStudents')">查看学生名册</button>
            <button v-if="showOpenPageAction" type="button" class="action-button" :disabled="blocked" @click="emit('openRollCall')">进入完整页</button>
        </template>
    </ToolsCardPanel>
    <AppDialogShell v-model="editing" title="本轮临时跳过" description="选中的学生本轮不参与抽取，仅保留在当前标签页。" width="580px">
        <div class="exclusions">
            <label v-for="s in students" :key="s.id"><input type="checkbox" v-model="excluded" :value="s.id" />{{ s.name }}</label>
        </div>
        <template #footer>
            <button class="ghost-button" type="button" @click="excluded = []">清空</button>
            <button class="primary-button" type="button" @click="editing = false">完成</button>
        </template>
    </AppDialogShell>
    <StudentsPointsRuleDialog v-if="selectorVisible" v-model="selectorVisible" v-model:tab="selectorTab" :groups="groups"
        :loading="rulesLoading" :error="rulesError" :applying="applying" :target-label="targetLabel"
        @retry="loadRules" @select="applyRule" />
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useCacheStore } from "@/stores/cacheStore"
import { useSessionStore } from "@/stores/sessionStore"
import { studentManager } from "@/managers/student"
import type { StudentGroupDTO } from "@/types/student"
import { useClassroomBoard } from "@/v3/composables/useClassroomBoard"
import AppDialogShell from "@/v3/components/AppDialogShell.vue"
import ToolsCardPanel from "@/v3/components/tools/ToolsCardPanel.vue";
import StudentsPointsRuleDialog from "@/v3/components/students/StudentsPointsRuleDialog.vue";
import { useRollCall } from "@/v3/composables/useRollCall";

defineOptions({ name: "ToolsRollCallCard" })
const props = withDefaults(defineProps<{ showOpenPageAction?: boolean }>(), { showOpenPageAction: true })
const emit = defineEmits<{
    (e: "openRollCall"): void
    (e: "openStudents"): void
}>()
const {
    picked, excluded, drawCount, noRepeat, groupId, progress, eligible, remaining, resetRound, pending, last, undoScore, retryScore,
    students, selected, loading, rosterError, canWrite, canScore, groups, quickRules, rulesLoading, rulesError,
    selectorVisible, selectorTab, applying, feedback, loadRoster, loadRules, draw, openSelector, applyRule,
} = useRollCall()
const { lesson, saving, change, error, reload } = useClassroomBoard()
const editing = ref(false)
const cache = useCacheStore()
const session = useSessionStore()
const teams = ref<StudentGroupDTO[]>([])
const flashing = ref('')
let animation: number | undefined

function reveal() {
    window.clearInterval(animation)
    flashing.value = ''
}
watch([() => cache.getActiveClassId(), () => cache.getActiveSemesterId(), () => cache.isLocked], reveal)
const blocked = computed(() => !!flashing.value || applying.value || loading.value || saving.value || !!pending.value)
const targetLabel = computed(() => picked.value.map(s => s.name).join('、'))

watch([() => cache.getActiveClassId(), () => session.supportsStudentGroups], async ([id, allowed], _, onCleanup) => {
    let current = true
    onCleanup(() => { current = false })
    teams.value = []
    if (!id || !allowed) return
    try {
        const result = await studentManager.listGroups(id)
        if (current) teams.value = result
    } catch {
        if (current) groupId.value = 0
    }
}, { immediate: true })

function pick() {
    if (!canWrite.value || blocked.value || !eligible.value.length) return
    if (!remaining.value.length) resetRound()
    const pool = remaining.value
    const ids = draw()
    if (ids.length && pool.length > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        let frames = 0
        const offset = Math.floor(Math.random() * pool.length)
        flashing.value = pool[offset]!.name
        animation = window.setInterval(() => {
            if (++frames === 6) return reveal()
            flashing.value = pool[(offset + frames) % pool.length]!.name
        }, 76)
    }
    if (lesson.value && canScore.value && ids.length) {
        void change({ action: 'draw', lesson_id: lesson.value.id, student_ids: ids })
    }
}

function onKey(event: KeyboardEvent) {
    if (props.showOpenPageAction || event.code !== 'Space' || event.repeat || event.isComposing || event.altKey ||
        event.ctrlKey || event.metaKey || cache.isLocked || editing.value || selectorVisible.value ||
        Array.from(document.querySelectorAll('[role="dialog"]')).some(el => el.getClientRects().length)) return
    if ((event.target as HTMLElement)?.closest?.('input,select,textarea,button,a,[contenteditable]')) return
    event.preventDefault()
    if (flashing.value) reveal()
    else pick()
}
onMounted(() => window.addEventListener("keydown", onKey))
onBeforeUnmount(() => {
    reveal()
    window.removeEventListener("keydown", onKey)
})
</script>

<style scoped>
.draw-options, .exclusions { display:flex; flex-wrap:wrap; gap:8px; align-items:center; justify-content:center; color:var(--ta-text-secondary); font-size:14px; margin-bottom:18px; }
.exclusions { display:grid; grid-template-columns:repeat(auto-fill,minmax(94px,1fr)); }
.draw-options label, .exclusions label { display:flex; align-items:center; gap:5px; min-height:44px; cursor:pointer; }
.draw-count { width:88px; }
.draw-group { width:144px; }
.draw-options :deep(.el-select__wrapper) { min-height:44px; }
.draw-error { color:var(--ta-red); text-align:center; }
.rollcall-display__name { max-width:100%; overflow-wrap:anywhere; }
.rollcall-display__name span { display:inline-block; max-width:100%; margin:0 .25em; }
.rollcall-display__name.is-drawing { opacity:.64; color:var(--ta-text-secondary); }
.rollcall-display { min-height:168px; align-content:center; min-width:0; }
:global(.ta-projecting .rollcall-display__name) { font-size:clamp(56px,10vw,162px); letter-spacing:.06em; }
:global(.ta-projecting .many .rollcall-display__name) { font-size:clamp(36px,5vw,88px); }
:global(html.ta-projecting #app .main-view .rollcall-balance) { display:none; }
:global(html.ta-projecting #app .main-view .rollcall-display__avatar) { display:none; }
:global(html.ta-projecting #app .main-view .roster-link) { display:none; }
:global(html.ta-projecting #app .tools-rollcall-page__content) { min-height:calc(100dvh - 156px); }
:global(html.ta-projecting #app .rollcall-display) { flex:1; }
:global(.ta-projecting .tools-card-panel--rollcall) { min-height:calc(100dvh - 150px); }
:global(.ta-projecting .tools-card-panel--rollcall .action-button) { min-height:58px; font-size:20px; }
@media (prefers-reduced-motion: no-preference) {
    .rollcall-display__name { animation: name-reveal 180ms cubic-bezier(.23,1,.32,1); }
    @keyframes name-reveal { from { opacity: .25; transform: scale(.96); } }
}
.rollcall-display {
    display: grid;
    place-items: center;
    text-align: center;
}

.rollcall-display__avatar {
    width: 94px;
    height: 94px;
    display: grid;
    place-items: center;
    border-radius: var(--ta-radius-large);
    color: #2c6740;
    background: linear-gradient(145deg, #effaf2, #d8efdf);
    font-size: 28px;
    font-weight: 700;
}

.rollcall-display__name {
    margin-top: 13px;
    font-size: 24px;
    font-weight: 700;
}

.rollcall-display p {
    margin: 4px 0 0;
    color: var(--ta-text-tertiary);
    font-size: 13px;
}

.rollcall-score {
    display: flex;
    justify-content: center;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
}

.rollcall-score__feedback {
    width: 100%;
    margin: 0;
    text-align: center;
    color: var(--ta-text-secondary);
    font-size: 14px;
}

.rollcall-score .action-button {
    max-width: 100%;
    white-space: normal;
    overflow-wrap: anywhere;
}

.action-button {
    min-height: 38px;
    padding: 0 13px;
    border: 0;
    border-radius: var(--ta-radius-small);
    color: var(--ta-text-secondary);
    background: #ffffff;
    box-shadow: inset 0 0 0 1px var(--ta-line-strong);
    font-size: 13px;
    font-weight: 620;
    white-space: nowrap;
    cursor: pointer;
}

.action-button--primary {
    color: #ffffff;
    background: var(--ta-blue);
    box-shadow: var(--ta-shadow-1);
}

.action-button:disabled {
    opacity: 0.42;
}
</style>
