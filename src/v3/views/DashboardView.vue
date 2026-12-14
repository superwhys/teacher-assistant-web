<template>
    <div class="dashboard-view">
        <PageHeader title="教学工作台" :description="welcome">
            <template #actions>
                <button type="button" class="ghost-button" :disabled="summaryLoading" @click="refreshAll"><i-ep-refresh />刷新</button>
            </template>
        </PageHeader>
        <div v-if="!currentClassId || (hasLoadedSummary && !dashboardSummaryResponse.summary.students.value)" class="dashboard-start">
            <strong>{{ currentClassId ? '先把学生加入班级' : '准备第一个班级' }}</strong>
            <RouterLink v-if="session.canAccess('/students')" class="primary-button" to="/students">打开学生管理</RouterLink>
        </div>
        <template v-else>
            <nav class="home-actions" aria-label="课堂快捷入口">
                <RouterLink v-if="canWrite && session.canAccess('/students/classroom')" class="quick-score" to="/students/classroom"><i-ep-star-filled />快速评分</RouterLink>
                <RouterLink v-if="session.canAccess('/tools/rollcall')" to="/tools/rollcall"><i-ep-user />随机点名</RouterLink>
                <RouterLink v-if="session.canAccess('/tools/timer')" to="/tools/timer"><i-ep-timer />课堂计时</RouterLink>
                <RouterLink v-if="session.canAccess('/students/collection-tasks')" to="/students/collection-tasks"><i-ep-tickets />作业收交</RouterLink>
            </nav>
            <CollectionToDo v-if="currentSemesterId && session.canAccess('/students/collection-tasks')"
                :refresh="agentRefreshVersion" :class-id="currentClassId" :semester-id="currentSemesterId" />
            <ActivityPanel v-if="currentSemesterId && session.canAccess('/points') && session.canAccess('/students')" dashboard
                :class-id="currentClassId" :semester-id="currentSemesterId" :refresh="agentRefreshVersion" />
        </template>

        <section v-if="currentClassId" class="summary-grid" :aria-busy="summaryLoading">
            <article v-for="item in summaryItems" :key="item.id" class="summary-card">
                <div class="summary-card__label">
                    <span>{{ item.label }}</span>
                    <span class="summary-card__icon" aria-hidden="true"><component :is="item.icon" /></span>
                </div>
                <strong>{{ item.value }}</strong>
                <small>{{ summaryLoading && !hasLoadedSummary ? "正在加载…" : item.helper }}</small>
            </article>
        </section>

        <div v-if="summaryError" class="summary-status" role="alert">
            <span>{{ summaryError }}{{ hasLoadedSummary ? "，当前保留上次成功加载的数据。" : "，请重试。" }}</span>
            <button type="button" :disabled="summaryLoading" @click="loadDashboardSummary">重新加载</button>
        </div>
        <p v-else-if="summaryLoading && hasLoadedSummary" class="summary-status" role="status">正在刷新统计…</p>

        <section v-if="currentClassId && session.canAccess('/points')" class="panel-grid">
            <DashboardRankingPanel :active-class-id="currentClassId" :current-semester-id="currentSemesterId"
                :refresh-version="agentRefreshVersion" />
            <DashboardRecentRecordsPanel :active-class-id="currentClassId"
                :current-semester-id="currentSemesterId" :refresh-version="agentRefreshVersion" :can-write="canWrite && !undoBusy" @undo="undoTarget = $event" />
        </section>
        <StudentsConfirmDialog :model-value="!!undoTarget" title="撤回课堂评分" confirm-text="确认撤回"
            :description="undoTarget?.collection_task_id ? '撤回后作业奖励状态也会更新。' : '请核对本次评分范围。'"
            :message="undoTarget ? undoLabel(undoTarget) : ''" @confirm="confirmUndo" @update:model-value="!$event && (undoTarget = null)" />
    </div>
</template>

<script setup lang="ts">
import DashboardRankingPanel from "@/v3/components/DashboardRankingPanel.vue";
import PageHeader from "@/components/common/PageHeader.vue";
import DashboardRecentRecordsPanel from "@/v3/components/DashboardRecentRecordsPanel.vue";
import { dashboardApi } from "@/api/dashboard";
import { useCacheStore } from "@/stores/cacheStore";
import type { DashboardStatisticsResp } from "@/types/dashboard";
import { AGENT_ACTION_SUCCEEDED_EVENT, type AgentActionSucceededDetail } from "@/utils/agentEvents";
import { Clock, Grid, Present, User } from "@element-plus/icons-vue";
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, reactive, ref, watch, type Component } from "vue"
import { useSessionStore } from "@/stores/sessionStore"
import { pointsManager } from "@/managers/points"
import { undoLabel } from "@/utils/ledger"
import type { Record as LedgerRow } from "@/types/points"
import { ElMessage } from "element-plus"
import StudentsConfirmDialog from "@/v3/components/students/StudentsConfirmDialog.vue"

const CollectionToDo = defineAsyncComponent(() => import("@/v3/components/CollectionToDo.vue"))
const ActivityPanel = defineAsyncComponent(() => import("@/v3/components/ActivityPanel.vue"))

/** 定义摘要卡片结构。 */
interface SummaryItem {
    id: string
    label: string
    value: string
    helper: string
    icon: Component
}

/** 定义积分摘要项的键名。 */
type SummaryMetricKey = "students" | "groups" | "records" | "shop"

/** 定义摘要卡片展示配置结构。 */
interface SummaryCardConfig {
    id: SummaryMetricKey
    label: string
    helper: string
    icon: Component
}

/** 定义摘要接口数据结构。 */
interface SummaryMetricData {
    value: string | number
}

/** 定义首页接口数据结构。 */
interface DashboardSummaryResponseData {
    summary: Record<SummaryMetricKey, SummaryMetricData>
}

/** 提供摘要卡片的展示配置。 */
const summaryCardConfigs: SummaryCardConfig[] = [
    { id: "students", label: "学生人数", helper: "当前名册", icon: User },
    { id: "groups", label: "分组数量", helper: "当前班级", icon: Grid },
    { id: "records", label: "积分记录", helper: "本学期流水", icon: Clock },
    { id: "shop", label: "累计兑换", helper: "全班跨学期记录", icon: Present }
]

const session = useSessionStore()
const cacheStore = useCacheStore()
const canWrite = computed(() => session.canWrite && cacheStore.getActiveSemesterStatus() === 1)
const welcome = computed(() => {
    const className = cacheStore.getActiveClassName()
    if (!className) return "创建班级，开始准备课堂"
    const name = cacheStore.profile?.name?.trim()
    return name ? `你好，${name} · ${className}` : className
})
const undoTarget = ref<LedgerRow | null>(null)
const undoBusy = ref(false)
function refreshAll() {
    agentRefreshVersion.value++
    void loadDashboardSummary()
}
async function confirmUndo() {
    const row = undoTarget.value
    const classId = currentClassId.value
    const semester = currentSemesterId.value
    if (row?.from !== 2 || !row.id || !classId || !semester || undoBusy.value || !canWrite.value || row.semester_id !== semester) return
    undoTarget.value = null
    undoBusy.value = true
    try {
        if (row.operation_id) await pointsManager.undoBatch(row.operation_id, classId, semester)
        else await pointsManager.undoApply(row.id)
        ElMessage.success("已撤回本次评分")
    } catch {
        ElMessage.error("撤回未确认，正在重新核对记录")
    } finally {
        undoBusy.value = false
        if (classId === currentClassId.value && semester === currentSemesterId.value) refreshAll()
    }
}
const currentClassId = computed<number | null>(() => cacheStore.getActiveClassId())
const currentSemesterId = computed<number | null>(() => cacheStore.getActiveSemesterId())
const agentRefreshVersion = ref(0)
const summaryLoading = ref(false)
const summaryError = ref("")
const hasLoadedSummary = ref(false)
let summaryRequestId = 0
let summaryScope = ""

function handleAgentActionSucceeded(event: CustomEvent<AgentActionSucceededDetail>): void {
    const scope = event.detail
    if (scope.userId !== cacheStore.profile?.id || scope.classId !== currentClassId.value
        || scope.semesterId !== currentSemesterId.value) return
    agentRefreshVersion.value += 1
    void loadDashboardSummary()
}

onMounted(() => window.addEventListener(AGENT_ACTION_SUCCEEDED_EVENT, handleAgentActionSucceeded))
onBeforeUnmount(() => {
    window.removeEventListener(AGENT_ACTION_SUCCEEDED_EVENT, handleAgentActionSucceeded)
    summaryRequestId += 1
})

/** 创建首页空白摘要数据。 */
function createEmptyDashboardSummaryResponse(): DashboardSummaryResponseData {
    return {
        summary: {
            students: { value: 0 },
            groups: { value: 0 },
            records: { value: 0 },
            shop: { value: 0 }
        }
    }
}

/** 提供首页空白摘要数据。 */
const dashboardSummaryResponse = reactive<DashboardSummaryResponseData>(createEmptyDashboardSummaryResponse())

/** 将接口返回的首页摘要数据写入页面状态。 */
function applyDashboardSummaryResponse(data?: DashboardStatisticsResp): void {
    dashboardSummaryResponse.summary.students.value = data?.summary?.students?.value ?? 0
    dashboardSummaryResponse.summary.groups.value = data?.summary?.groups?.value ?? 0
    dashboardSummaryResponse.summary.records.value = data?.summary?.records?.value ?? 0
    dashboardSummaryResponse.summary.shop.value = data?.summary?.shop?.value ?? 0
}

/** 加载首页摘要接口数据。 */
async function loadDashboardSummary(): Promise<void> {
    const requestId = ++summaryRequestId
    const scope = { userId: cacheStore.profile?.id, classId: currentClassId.value, semesterId: currentSemesterId.value }
    const isCurrent = () => requestId === summaryRequestId && scope.userId === cacheStore.profile?.id
        && scope.classId === currentClassId.value && scope.semesterId === currentSemesterId.value
    const scopeKey = JSON.stringify(scope)
    if (summaryScope !== scopeKey) {
        summaryScope = scopeKey
        hasLoadedSummary.value = false
        applyDashboardSummaryResponse(undefined)
    }
    summaryLoading.value = Boolean(scope.classId)
    summaryError.value = ""
    try {
        if (!scope.classId) {
            applyDashboardSummaryResponse(undefined)
            return
        }

        const response = await dashboardApi.getStatistics({
            class_id: scope.classId,
            semester_id: scope.semesterId ?? undefined,
        })
        if (!isCurrent()) return
        applyDashboardSummaryResponse(response.data)
        hasLoadedSummary.value = true
    } catch (error) {
        if (!isCurrent()) return
        console.error("获取首页统计数据失败", error)
        summaryError.value = "统计数据加载失败"
    } finally {
        if (requestId === summaryRequestId) summaryLoading.value = false
    }
}

/** 摘要卡片。 */
const summaryItems = computed<SummaryItem[]>(() => {
    return summaryCardConfigs.map((config) => {
        const summaryData = dashboardSummaryResponse.summary[config.id]

        return {
            id: config.id,
            label: config.label,
            value: hasLoadedSummary.value ? String(summaryData.value) : "--",
            helper: config.helper,
            icon: config.icon
        }
    })
})

/** 监听班级与学期变化后重新加载首页数据。 */
watch([() => cacheStore.profile?.id, currentClassId, currentSemesterId], async () => {
    undoTarget.value = null
    await loadDashboardSummary()
}, { immediate: true })
</script>

<style scoped>
.dashboard-view {
    display: grid;
    grid-template-columns: minmax(0,1fr);
    gap: 16px;
}
.home-actions { display:grid; grid-template-columns:repeat(auto-fit,minmax(100px,1fr)); gap:10px; }
.home-actions a, .dashboard-start {
    padding:16px; display:flex; align-items:center; justify-content:center; gap:10px;
    color:var(--ta-text); font-size:15px; font-weight:550; background:var(--ta-surface-solid);
    border:1px solid var(--ta-line); border-radius:12px; text-decoration:none;
}
.home-actions a:hover { border-color:var(--ta-blue); }
.home-actions svg { width:20px; color:var(--ta-blue); }
.home-actions .quick-score { color:var(--ta-blue); }
.quick-score svg { color:inherit; }

.summary-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
}

.summary-status {
    margin: -10px 0 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    color: var(--ta-text-secondary);
    font-size: 13px;
}

.summary-status button {
    flex-shrink: 0;
    padding: 6px 10px;
    border: 1px solid var(--ta-line);
    border-radius: var(--ta-radius-small);
    color: var(--ta-blue);
    background: var(--ta-surface-solid);
    cursor: pointer;
}

.summary-card {
    padding: 13px 16px;
    position: relative;
    overflow: hidden;
    border: 1px solid var(--ta-line);
    border-radius: 14px;
    background: var(--ta-surface-solid);
    box-shadow: var(--ta-shadow-1);
}

.summary-card__label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    color: var(--ta-text-secondary);
    font-size: 13px;
}

.summary-card__icon {
    width: 27px;
    height: 27px;
    display: grid;
    place-items: center;
    flex: 0 0 auto;
    border-radius: 7px;
    color: var(--ta-green);
    background: var(--ta-surface-muted);
}

.summary-card__icon svg {
    width: 16px;
    height: 16px;
}

.summary-card strong {
    display: block;
    margin-top: 4px;
    font-size: 24px;
    font-weight: 650;
    line-height: 1.15;
    letter-spacing: -0.025em;
    font-variant-numeric: tabular-nums;
}

.summary-card small {
    display: block;
    margin-top: 6px;
    color: var(--ta-text-secondary);
    font-size: 12px;
    line-height: 1.4;
}

.panel-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    align-items: start;
    gap: 22px;
}

@media (max-width: 1080px) {
    .panel-grid {
        grid-template-columns: 1fr;
    }
}

@media (max-width: 760px) {
    .home-actions { grid-template-columns:repeat(4,minmax(0,1fr)); gap:6px; }
    .home-actions a { padding:12px 2px; flex-direction:column; font-size:13px; gap:5px; }
    .summary-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 12px;
    }

    .summary-card {
        padding: 16px;
    }
}
</style>
