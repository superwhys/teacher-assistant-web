<script setup lang="ts">
import { useAgentPage } from '@/v3/composables/useAgentPage'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { pinyin } from 'pinyin-pro'
import { ElMessage } from 'element-plus'
import { studentManager } from '@/managers/student'
import { pointsManager } from '@/managers/points'
import { useCacheStore } from '@/stores/cacheStore'
import { useSessionStore } from '@/stores/sessionStore'
import { useClassScoring, type ScoringRule } from '@/v3/composables/useClassScoring'
import { useClassroomBoard } from '@/v3/composables/useClassroomBoard'
import { orderedRules, reconcileSeats, toggleRange } from '@/utils/classroom'
import { routeKeyForPath } from '@/utils/menuAccess'
import { AGENT_ACTION_SUCCEEDED_EVENT, type AgentActionSucceededDetail } from '@/utils/agentEvents'
import type { StudentDTO, StudentGroupDTO } from '@/types/student'
import type { RuleGroup } from '@/types/points'
import { formatChineseDateTime } from '@/utils/date'
import AppDialogShell from '@/v3/components/AppDialogShell.vue'
import ScoreReceipt from '@/v3/components/students/ScoreReceipt.vue'
import StudentsPointsRuleDialog from '@/v3/components/students/StudentsPointsRuleDialog.vue'
import SeatEditor from '@/v3/components/students/SeatEditor.vue'
import GroupChallenge from '@/v3/components/students/GroupChallenge.vue'
import ProjectionButton from '@/v3/components/tools/ProjectionButton.vue'

const route = useRoute()
const router = useRouter()
const cache = useCacheStore()
const session = useSessionStore()
const previousPath = router.options.history.state.back
const previousMenu = computed(() => {
    if (typeof previousPath !== 'string' || !session.canAccess(previousPath)) return
    const key = routeKeyForPath(previousPath)
    if (key === 'students/classroom') return
    return session.sidebar.find(menu => menu.route_key === key)
})

function leaveClassroom() {
    if (previousMenu.value) router.back()
    else void router.replace('/students')
}

const classId = computed(() => cache.getActiveClassId())
const semesterId = computed(() => cache.getActiveSemesterId())
const students = ref<StudentDTO[]>([])
const groups = ref<StudentGroupDTO[]>([])
const ruleGroups = ref<RuleGroup[]>([])
const loading = ref(false)
const failed = ref(false)
const modes = [
    { key: 'select', label: '选人评分' },
    { key: 'quick', label: '连续点评' },
    { key: 'pk', label: '小组 PK' },
] as const
type Mode = typeof modes[number]['key']
const mode = ref<Mode>('select')
const canCompete = computed(() => !session.isCommonSubscription && session.supportsStudentGroups && session.canAccess('/dashboard'))
const query = ref('')
const group = ref(0)
const selected = ref<number[]>([])
useAgentPage(() => selected.value.length === 1 ? { student: selected.value[0] } : undefined)

const showBalance = ref(true)
const projecting = ref(false)
const choosingRule = ref(false)
const ruleTab = ref<'all' | 'plus' | 'minus'>('all')
const currentRuleId = ref<number>()
const editingSeats = ref(false)
const showingSeats = ref(false)
const editingGoal = ref(false)
const goalTitle = ref('')
const goalTarget = ref(100)
const showHistory = ref(false)
const showSelection = ref(false)
const refresh = ref(0)
const { board, enabled, lesson, saving, error, change, reload } = useClassroomBoard()
const { applying, writable, last, pending, feedback, recentRuleId, score, undo, retry } = useClassScoring(wallets => {
    const byId = new Map(wallets.map(w => [w.student_id, w]))
    for (const student of students.value) {
        const wallet = byId.get(student.id)
        if (wallet) {
            student.available_points = wallet.available_points
            student.total_points = wallet.total_points
        }
    }
    refresh.value++
})
const busy = computed(() => applying.value || !!pending.value || loading.value || !writable.value)
const rules = computed(() => orderedRules(ruleGroups.value, recentRuleId.value))
const positiveRules = computed(() => rules.value.filter(r => r.sign === 'plus'))
const activeRule = computed(() => positiveRules.value.find(r => r.id === currentRuleId.value) ?? positiveRules.value[0])
const suggestions = computed(() => rules.value.slice(0, 3))
const roster = computed(() => students.value.flatMap(s => s.id && s.name ? [{
    id: s.id, name: s.name, group: s.group_id, available: s.available_points ?? 0,
    search: s.name.toLowerCase() + ' ' + pinyin(s.name, { pattern: 'first', toneType: 'none', separator: '' }).toLowerCase(),
}] : []))
const lookup = computed(() => new Map(roster.value.map(s => [s.id, s])))
const visibleIds = computed(() => roster.value.filter(s =>
    (!group.value || s.group === group.value) && s.search.includes(query.value.toLowerCase().trim())).map(s => s.id))
const visibleSet = computed(() => new Set(visibleIds.value))
const cards = computed(() => showingSeats.value && board.value
    ? reconcileSeats(board.value.seats, roster.value.map(s => s.id))
    : visibleIds.value)
const hiddenCount = computed(() => selected.value.filter(id => !visibleSet.value.has(id)).length)
const allSelected = computed(() => visibleIds.value.length > 0 && visibleIds.value.every(id => selected.value.includes(id)))
const selectionText = computed(() => {
    const names = selected.value.slice(0, 3).map(id => lookup.value.get(id)?.name).join('、')
    return selected.value.length > 3 ? names + '等 ' + selected.value.length + ' 人' : names
})

let generation = 0
async function load() {
    const version = ++generation
    const id = classId.value
    if (!id || !semesterId.value) return
    loading.value = true
    failed.value = false
    try {
        const [people, teams, rules] = await Promise.all([
            studentManager.list(id),
            session.supportsStudentGroups ? studentManager.listGroups(id) : Promise.resolve([]),
            pointsManager.listRuleGroups(),
        ])
        if (version !== generation) return
        students.value = people
        groups.value = teams
        ruleGroups.value = rules
        selected.value = selected.value.filter(id => lookup.value.has(id))
        refresh.value++
    } catch {
        if (version === generation) failed.value = true
    } finally {
        if (version === generation) loading.value = false
    }
}

watch([classId, semesterId, () => cache.profile?.id, () => session.isCommonSubscription], () => {
    students.value = []
    groups.value = []
    ruleGroups.value = []
    selected.value = []
    query.value = ''
    group.value = 0
    currentRuleId.value = undefined
    showingSeats.value = route.query.mode === 'seats' && enabled.value
    editingSeats.value = editingGoal.value = choosingRule.value = showHistory.value = showSelection.value = false
    mode.value = route.query.mode === 'pk' && canCompete.value ? 'pk' : 'select'
    void load()
}, { immediate: true })
watch(() => route.query.mode, key => {
    mode.value = key === 'pk' && canCompete.value ? 'pk' : 'select'
    showingSeats.value = key === 'seats' && enabled.value
})

function refreshAgent(event: CustomEvent<AgentActionSucceededDetail>) {
    const scope = event.detail
    if (scope.userId === cache.profile?.id && scope.classId === classId.value && scope.semesterId === semesterId.value) void load()
}
onMounted(() => window.addEventListener(AGENT_ACTION_SUCCEEDED_EVENT, refreshAgent))
onBeforeUnmount(() => {
    generation++
    window.removeEventListener(AGENT_ACTION_SUCCEEDED_EVENT, refreshAgent)
})

async function pick(id: number) {
    if (!id || !visibleSet.value.has(id) || busy.value) return
    if (mode.value === 'quick') {
        if (activeRule.value) await score([id], activeRule.value, 1, lookup.value.get(id)?.name ?? '')
        return
    }
    selected.value = toggleRange(selected.value, [id])
}

async function apply(rule: ScoringRule, count = 1) {
    if (busy.value || !selected.value.length) return
    const ok = await score(selected.value, rule, count, selectionText.value)
    if (ok) selected.value = []
    if (ok || pending.value) choosingRule.value = false
}

async function retryScore() {
    if (await retry()) selected.value = []
}

function startGoalEdit() {
    goalTitle.value = board.value?.goal_title ?? ''
    goalTarget.value = board.value?.goal_points || 100
    editingGoal.value = true
}
async function saveGoal(clear = false) {
    if (await change({ action: 'goal', goal_title: clear ? '' : goalTitle.value, goal_points: clear ? 0 : goalTarget.value })) {
        editingGoal.value = false
        ElMessage.success(clear ? '已结束班级目标' : '已开始新的班级目标')
    }
}
async function saveSeats(seats: number[], columns: number) {
    if (await change({ action: 'seats', seats, columns })) {
        showingSeats.value = true
        editingSeats.value = false
    }
}
async function toggleLesson() {
    if (await change(lesson.value ? { action: 'finish', lesson_id: lesson.value.id } : { action: 'start' })) {
        refresh.value++
        ElMessage.success(lesson.value ? '已开始上课，本节课可以记录点名和小组得分' : '已下课，本节课记录已保存')
    }
}
</script>

<template>
    <div class="classroom">
        <header class="room-head">
            <div class="room-title">
                <button v-if="!projecting" type="button" class="ghost-button" :disabled="applying || saving" @click="leaveClassroom">
                    <i-ep-arrow-left aria-hidden="true" />返回{{ previousMenu?.name || '学生管理' }}
                </button>
                <h1>{{ projecting ? cache.getActiveClassName() : '课堂模式' }}</h1>
            </div>
            <div class="room-actions">
                <RouterLink v-if="session.canAccess('/tools/rollcall') && !projecting" class="ghost-button" to="/tools/rollcall">点名</RouterLink>
                <button v-if="board && writable" class="primary-button" type="button" :disabled="saving || applying" @click="toggleLesson">
                    {{ lesson ? '下课' : '开始上课' }}
                </button>
                <ProjectionButton @change="projecting = $event" />
            </div>
        </header>

        <div v-if="!classId || !semesterId || !writable" class="empty" role="status">请先选择可评分的班级和学期。</div>
        <div v-else-if="failed" role="alert" class="empty">未能加载课堂数据 <button class="ghost-button" type="button" @click="load">重试</button></div>
        <div v-else-if="loading && !roster.length" class="empty" role="status">正在载入学生名册…</div>
        <div v-else-if="!roster.length" class="empty">请先添加学生 <RouterLink to="/students">打开学生管理</RouterLink></div>
        <template v-else>
            <div v-if="error" role="alert" class="board-error">{{ error }} <button type="button" class="ghost-button" @click="reload">刷新课堂</button></div>
            <div class="room-controls">
            <nav class="room-tabs" aria-label="课堂方式">
                <button v-for="item in modes.filter(item => item.key !== 'pk' || canCompete)" :key="item.key" type="button"
                    :aria-pressed="mode === item.key" :disabled="applying || !!pending" @click="mode = item.key">{{ item.label }}</button>
            </nav>
            <div v-if="board && !projecting" class="board-tools">
                <button v-if="mode !== 'pk'" type="button" :aria-pressed="showingSeats" @click="showingSeats = !showingSeats">
                    <i-ep-grid aria-hidden="true" />座位表
                </button>
                <button v-if="showingSeats && mode !== 'pk'" type="button" @click="editingSeats = true">调整座位</button>
                <button v-if="canCompete" type="button" @click="startGoalEdit">
                    <i-ep-aim aria-hidden="true" />{{ board.goal_title || '班级目标' }}
                </button>
                <button v-if="board.lessons.length" type="button" @click="showHistory = true">课堂记录</button>
            </div>
            </div>
            <GroupChallenge v-if="mode === 'pk' && canCompete" :class-id="classId" :semester-id="semesterId"
                :groups="groups" :in-class="!!lesson" :has-lesson="!!board?.lessons.length" :refresh="refresh" />
            <template v-else>
                <div class="filters">
                    <input type="search" aria-label="搜索课堂学生" v-model="query" placeholder="姓名、拼音首字母" />
                    <el-select v-if="groups.length" v-model="group" aria-label="小组">
                        <el-option label="全部小组" :value="0" />
                        <el-option v-for="team in groups" :key="team.id" :value="team.id!" :label="team.name" />
                    </el-select>
                    <button v-if="!projecting" type="button" class="balance" :aria-pressed="showBalance" @click="showBalance = !showBalance">
                        {{ showBalance ? '隐藏积分' : '显示积分' }}
                    </button>
                </div>
                <div v-if="!rules.length" class="empty">暂无启用的评分规则 <RouterLink to="/points?tab=rules">管理规则</RouterLink></div>
                <div v-else-if="mode === 'quick'" class="quick">
                    <template v-if="activeRule">
                        <span>点姓名即加分</span>
                        <el-select aria-label="连续点评规则" :model-value="activeRule.id" @change="currentRuleId = $event">
                            <el-option v-for="rule in positiveRules" :key="rule.id" :value="rule.id" :label="rule.name + ' +' + rule.points" />
                        </el-select>
                    </template>
                    <span v-else>请先启用加分规则。</span>
                </div>
                <div v-if="showingSeats" class="front">讲台</div>
                <p v-if="!visibleIds.length" class="empty">未找到匹配的学生</p>
                <div v-else class="roster-scroll">
                    <div class="roster" :class="{ seats: showingSeats }" :style="{ '--columns': board?.columns || 6 }">
                        <button v-for="(id,index) in cards" :key="id || 'empty' + index" type="button"
                            :disabled="busy || !visibleSet.has(id) || (mode === 'quick' && !activeRule)"
                            :class="{ vacancy: !id || !visibleSet.has(id), changed: feedback?.studentIds.includes(id) }"
                            :aria-pressed="mode === 'select' ? selected.includes(id) : undefined" @click="pick(id)">
                            <template v-if="id && visibleSet.has(id)">
                                <strong>{{ lookup.get(id)?.name }}</strong>
                                <small v-if="!projecting && showBalance">{{ lookup.get(id)?.available }} 分</small>
                                <span v-if="feedback?.studentIds.includes(id)" :class="{ deduction: feedback.delta < 0 }">
                                    {{ feedback.delta > 0 ? '+' : '' }}{{ feedback.delta }}
                                </span>
                                <i-ep-check v-else-if="mode === 'select' && selected.includes(id)" aria-hidden="true" />
                            </template>
                            <span v-else>{{ id ? '—' : '空位' }}</span>
                        </button>
                    </div>
                </div>
                <div class="scoring-dock">
                    <ScoreReceipt :result="last?.label" :pending="pending?.label" :disabled="applying || !writable"
                        @undo="undo" @retry="retryScore" />
                    <template v-if="mode === 'select' && !pending">
                        <div class="selection">
                            <button type="button" :disabled="!selected.length" @click="showSelection = true">
                                已选 {{ selected.length }} 人{{ hiddenCount ? '，含筛选外 ' + hiddenCount + ' 人' : '' }}
                            </button>
                            <button type="button" :disabled="!visibleIds.length || busy" @click="selected = toggleRange(selected, visibleIds)">
                                {{ allSelected ? '取消全选' : '全选' }}
                            </button>
                            <button type="button" :disabled="!selected.length || busy" @click="selected = []">清空</button>
                        </div>
                        <div class="quick-actions">
                            <button v-for="rule in suggestions" type="button" :key="rule.id" :class="{ minus: rule.sign === 'minus' }"
                                :disabled="!selected.length || busy" @click="apply(rule)">
                                <span>{{ rule.name }}</span><strong>{{ rule.sign === 'plus' ? '+' : '−' }}{{ rule.points }}</strong>
                            </button>
                            <button type="button" :disabled="!selected.length || busy" @click="choosingRule = true">更多规则</button>
                        </div>
                    </template>
                </div>
            </template>
        </template>
        <StudentsPointsRuleDialog v-if="choosingRule" v-model="choosingRule" :target-label="selectionText"
            :groups="ruleGroups" :applying="applying" v-model:tab="ruleTab" @select="apply" />
        <SeatEditor v-if="editingSeats && board" :students="roster" :initial="board.seats" :columns="board.columns"
            :saving="saving" :error="error" @save="saveSeats" @close="editingSeats = false" />
        <AppDialogShell v-model="editingGoal" title="班级积分目标" width="440px" description="保存时从零开始累计全班新的规则加分，扣分与兑换不计入进度。">
            <div class="goal">
                <label>达标奖励<input v-model.trim="goalTitle" maxlength="60" placeholder="例如，全班读书会" /></label>
                <label>目标分值<input v-model.number="goalTarget" type="number" min="1" max="10000000" /></label>
                <p v-if="error" role="alert">{{ error }}</p>
                <div class="room-actions">
                    <button v-if="board?.goal_points" class="ghost-button" type="button" :disabled="saving" @click="saveGoal(true)">结束目标</button>
                    <button class="primary-button" type="button" :disabled="saving || !goalTitle || !Number.isInteger(goalTarget) || goalTarget < 1" @click="saveGoal()">开始新目标</button>
                </div>
            </div>
        </AppDialogShell>
        <AppDialogShell v-model="showSelection" title="已选名单" width="460px">
            <div class="board-tools">
                <button v-for="id in selected" :key="id" type="button" :disabled="applying" @click="selected = selected.filter(value => value !== id)">
                    {{ lookup.get(id)?.name }} <i-ep-close aria-hidden="true" />
                </button>
            </div>
        </AppDialogShell>
        <AppDialogShell v-model="showHistory" title="最近十节课" width="540px">
            <article v-for="item in board?.lessons" :key="item.id" class="lesson">
                <strong>{{ formatChineseDateTime(new Date(item.started_at)) }}</strong>
                <span>{{ item.ended_at ? '已下课' : '上课中' }} · 点名 {{ item.draws.length }} 轮</span>
                <p v-for="(draw, i) in item.draws" :key="i">第 {{ i + 1 }} 轮　{{ draw.students.map(id => lookup.get(id)?.name ?? '已离班学生').join('、') }}</p>
            </article>
        </AppDialogShell>
    </div>
</template>

<style scoped>
.classroom { display:grid; grid-template-columns:minmax(0,1fr); gap:14px; color:var(--ta-text); }
.room-head, .room-actions, .room-tabs, .filters, .board-tools, .selection, .quick, .quick-actions {
    display:flex; gap:8px; align-items:center; flex-wrap:wrap;
}
.room-head { justify-content:space-between; }
.room-title { display:flex; align-items:center; flex-wrap:wrap; gap:12px; }
.room-title svg { width:16px; height:16px; }
.room-actions a { text-decoration:none; }
h1 { margin:0; font-size:clamp(22px,2vw,30px); }
button { cursor:pointer; }
button:disabled { cursor:default; }
input { min-height:44px; border:1px solid var(--ta-line-strong); padding:8px 10px; border-radius:9px; background:var(--ta-surface-solid); color:var(--ta-text); min-width:0; }
.filters input { flex:1; max-width:380px; }
.filters .el-select { width:150px; max-width:36%; }
.filters :deep(.el-select__wrapper),.quick :deep(.el-select__wrapper) { min-height:44px; }
.room-tabs { padding:4px; width:fit-content; border:1px solid var(--ta-line); background:var(--ta-surface-solid); border-radius:12px; gap:3px; }
.room-tabs button,.board-tools button,.balance,.selection button { min-height:42px; padding:0 13px; border:0; border-radius:9px; color:var(--ta-text-secondary); background:transparent; font-size:14px; }
.room-tabs button[aria-pressed=true] { background:var(--ta-blue-soft); color:var(--ta-blue); font-weight:650; box-shadow:var(--ta-shadow-1); }
.board-tools { gap:4px; }
.board-tools button { display:inline-flex; align-items:center; gap:6px; padding-inline:9px; border:1px solid var(--ta-line); color:var(--ta-text-secondary); background:var(--ta-surface-solid); overflow-wrap:anywhere; }
.board-tools svg { width:16px; flex:none; }
.quick { background:var(--ta-surface-solid); border:1px solid var(--ta-line); border-radius:12px; padding:8px 12px; color:var(--ta-blue); font-size:14px; }
.quick .el-select { flex:1; min-width:0; max-width:320px; }
.front { margin:auto; width:min(220px,70%); background:var(--ta-surface-solid); border:1px solid var(--ta-line); padding:7px; border-radius:7px; color:var(--ta-text-secondary); text-align:center; }
.roster-scroll { overflow-x:auto; padding:3px; }
.roster { display:grid; grid-template-columns:repeat(auto-fill,minmax(124px,1fr)); gap:9px; }
.roster.seats { grid-template-columns:repeat(var(--columns),minmax(74px,1fr)); }
.roster button {
    display:flex; align-items:center; justify-content:center; position:relative; flex-wrap:wrap;
    min-width:0; min-height:72px; color:var(--ta-text); background:var(--ta-surface-solid); border:1px solid var(--ta-line-strong);
    border-radius:12px; padding:9px 5px; gap:0 5px; transition:background-color 140ms ease, border-color 140ms ease;
}
.roster strong { font-size:17px; font-weight:600; width:100%; overflow-wrap:anywhere; }
.roster small { color:var(--ta-text-secondary); font-size:13px; font-variant-numeric:tabular-nums; }
.roster button[aria-pressed=true],.roster .changed { color:var(--ta-blue); border-color:var(--ta-blue); background:var(--ta-blue-soft); }
.roster .deduction { color:var(--ta-red); }
.roster .vacancy { background:transparent; color:var(--ta-text-tertiary); border-style:dashed; font-size:13px; }
.roster svg { width:14px; height:14px; position:absolute; top:4px; right:4px; }
.scoring-dock { position:sticky; bottom:10px; background:var(--ta-surface-solid); box-shadow:var(--ta-shadow-2); padding:8px 12px 12px; border-radius:16px; border:1px solid var(--ta-line); z-index:5; }
.scoring-dock:empty { display:none; }
.selection { gap:0; }
.selection button:first-child { margin-right:auto; color:var(--ta-blue); padding-left:4px; }
.selection button { padding:0 8px; }
.quick-actions { display:grid; grid-auto-flow:column; grid-auto-columns:minmax(0,1fr); }
.quick-actions button { border:1px solid var(--ta-line); border-radius:10px; background:var(--ta-surface-solid); color:var(--ta-blue); min-height:54px; padding:7px; font-size:14px; overflow-wrap:anywhere; }
.quick-actions button:last-child { background:var(--ta-surface-muted); color:var(--ta-text); }
.quick-actions span { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.quick-actions strong { display:block; font-size:19px; }
.quick-actions button.minus { color:var(--ta-red); background:var(--ta-red-soft); }
.quick-actions button:disabled { opacity:.63; }
.empty { padding:30px; background:var(--ta-surface-solid); border-radius:14px; text-align:center; }
.goal,.goal label,.lesson { display:grid; gap:9px; }
.goal { gap:18px; }
.lesson { border-bottom:1px solid var(--ta-line); padding:16px 0; }
.lesson p,.lesson span { margin:0; color:var(--ta-text-secondary); font-size:14px; }
.board-error { color:var(--ta-red); }
.room-controls { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:8px; min-width:0; }
.board-tools { min-width:0; }
.board-tools button { max-width:100%; text-align:left; }
@media(max-width:920px) {
    .scoring-dock { bottom:calc(82px + env(safe-area-inset-bottom)); }
    .roster { grid-template-columns:repeat(auto-fill,minmax(85px,1fr)); gap:6px; }
}
@media(max-width:660px) {
    .classroom { gap:8px; }
    .room-head h1 { font-size:18px; }
    .room-actions { gap:4px; }
    .room-head .room-actions { display:grid; grid-auto-flow:column; grid-auto-columns:1fr; width:100%; gap:6px; }
    .room-tabs { width:100%; }
    .room-tabs button { padding:0 6px; flex:1; }
    .room-actions :is(.ghost-button,.primary-button) { padding-inline:7px!important; }
    .filters,.quick-actions { gap:5px; }
    .filters .el-select { width:108px; }
    .balance,.selection button,.board-tools button { padding-inline:6px; font-size:13px; }
    .roster button { min-height:58px; padding:6px 3px; border-radius:9px; }
    .roster strong { font-size:15px; }
    .scoring-dock { padding:5px 7px 7px; }
    .quick-actions button { padding:5px 3px; font-size:13px; }
}
@media (min-width: 950px) {
    :global(html.ta-projecting #app .main-view__content:has(.classroom)) { padding:12px 18px; }
    :global(html.ta-projecting #app .classroom) { gap:8px; }
    :global(html.ta-projecting #app .classroom .roster) { gap:5px; }
    :global(html.ta-projecting #app .classroom .roster button) { min-height:clamp(44px,6vh,80px); padding:4px 5px; }
    :global(html.ta-projecting #app .classroom .front) { padding:2px 6px; }
    :global(html.ta-projecting #app .classroom .scoring-dock) { padding:6px; }
}
:global(.ta-projecting .classroom .scoring-dock) { bottom:8px; }
:global(.ta-projecting .classroom .roster strong) { font-size:clamp(18px,1.7vw,34px); }
</style>
