<template>
    <div class="points-view">
        <PageHeader title="积分中心" :description="activeContentTab === 'rules' ? rulesDescription : activeClassName">
            <template v-if="canQuickScore" #actions>
                <button type="button" class="primary-button" aria-haspopup="dialog" @click="quickScoreVisible = true">
                    <i-ep-edit-pen aria-hidden="true" />快速评分
                </button>
            </template>
        </PageHeader>
        <nav class="points-tabs" aria-label="积分功能">
            <RouterLink v-for="tab in tabs" :key="tab.key" :to="{path: '/points', query: {tab: tab.key}}"
                :aria-current="activeContentTab === tab.key ? 'page' : undefined">{{ tab.label }}</RouterLink>
        </nav>
        <div v-if="!hasActiveClass" class="points-view__notice">请先在学生管理创建班级。</div>
        <div v-if="filters.semester && activeContentTab === 'records'" class="points-view__notice">
            正在只读查看历史学期，不影响其他页面。
        </div>
        <div v-if="isArchivedSemester" class="points-view__notice">
            <i-ep-warning-filled class="points-view__notice-icon" />
            <span>当前为归档学期，仅支持查看积分数据，不支持继续加分、扣分、导入和规则维护。</span>
        </div>

        <PointsRulesManagePanel v-if="activeContentTab === 'rules'" :highlight-id="Number(route.query.rule)" @preference="changePreference" :can-mutate-points="canMutatePoints" :has-active-class="hasActiveClass"
            :rule-groups="ruleGroups" :rule-groups-loading="ruleGroupsLoading" :selected-rule-group="selectedRuleGroup"
            :rule-groups-error="ruleGroupsError" @retry="loadRuleGroups"
            :selected-rule-group-id="selectedRuleGroupId" :selected-rule-group-rules="selectedRuleGroupRules"
            @create-group="openCreateGroupDialog" @create-rule="openCreateRuleDialog" @delete-group="requestDeleteGroup"
            @delete-rule="requestDeleteRule" @edit-group="openEditGroupDialog" @edit-rule="openEditRuleDialog"
            @import-items="handleOpenImportItemsDialog" @import-records="handleOpenImportRecordsDialog"
            @open-export="handleOpenExportDialog" @update:selected-rule-group-id="selectedRuleGroupId = $event" />

        <PointsContentPanel v-if="activeContentTab === 'ranking' || activeContentTab === 'records'" :show-shop="!filters.semester && session.canAccess('/shop')" :history-total="historyTotal" :active-content-tab="activeContentTab" :active-ranking-tab="activeRankingTab"
            :can-mutate-points="canUndoHistory" :can-undo-record="canUndoRecord"
            :get-record-source-label="getRecordSourceLabel" :get-record-time-label="getRecordTimeLabel"
            :history-keyword="historyKeyword" :history-page="historyPage" :history-page-count="historyPageCount"
            :history-records="historyRecords" :history-sign="historySign" :history-sign-options="historySignOptions"
            :infer-record-delta="inferRecordDelta" :ranking-items="rankingItems" :ranking-loading="rankingLoading || (pageLoading && activeContentTab === 'ranking')"
            :ranking-error="rankingError" :records-error="recordsError" @refresh-ranking="loadRankingData"
            :ranking-range-options="rankingRangeOptions" :ranking-time-range="rankingTimeRange"
            :records-loading="recordsLoading || (pageLoading && activeContentTab === 'records')" :rule-options="flatRules"
            :selected-ranking-rule-id="selectedRankingRuleId" @go-next-history-page="goToNextHistoryPage"
            @go-prev-history-page="goToPrevHistoryPage" @refresh-records="loadHistoryRecords"
            @select-history-sign="handleSelectHistorySign"
            @select-ranking-tab="handleSelectRankingTab"
            @undo-record="requestUndo" @update:history-keyword="historyKeyword = $event"
            @update:ranking-time-range="rankingTimeRange = $event"
            @update:selected-ranking-rule-id="selectedRankingRuleId = $event">
            <template #actions>
                <button v-if="canImportExport" type="button" class="ghost-button" :disabled="!currentQuery" aria-label="导出筛选结果" @click="handleOpenExportDialog">
                    <i-ep-download aria-hidden="true" />导出
                </button>
            </template>
            <template #filters>
                <LedgerFilters v-if="activeClassId && currentSemesterId" v-model="filters" :class-id="activeClassId" :semester-id="currentSemesterId"
                    :student-name="historyRecords.find(record => record.student_id === filters.student)?.student_name"
                    :rules="flatRules" :groups="studentGroupOptions" :allow-shop="session.canAccess('/shop')" @reset="resetFilters" />
                <p v-if="!currentQuery" role="alert">请选择有效的起止日期。</p>
                <button v-if="latestRule" type="button" class="latest-undo" @click="requestUndo(latestRule)">
                    <i-ep-refresh-left aria-hidden="true" />撤回最近评分 · {{ undoLabel(latestRule) }}
                </button>
            </template>
        </PointsContentPanel>
        <ActivityPanel v-if="activeContentTab === 'analysis' && activeClassId && currentSemesterId"
            :class-id="activeClassId" :semester-id="currentSemesterId" :refresh="analysisVersion" />
        <PointsQuickScoreDialog v-if="canQuickScore && activeClassId && currentSemesterId" v-model="quickScoreVisible"
            :class-id="activeClassId" :semester-id="currentSemesterId" :initial-student-id="activeContentTab === 'records' ? filters.student : undefined"
            :rule-groups="ruleGroups" :rules-loading="ruleGroupsLoading" :rules-error="ruleGroupsError"
            @retry-rules="loadRuleGroups" @changed="handleRecordsChanged" />
        <StudentsConfirmDialog :model-value="!!undoTarget" title="确认撤回评分"
            :description="undoTarget?.collection_task_id ? '撤回后，作业清单将同步标记奖励已撤回。' : '仅撤回下方这次操作，其他记录不受影响。'"
            :message="undoTarget ? undoLabel(undoTarget) : ''" confirm-text="确认撤回" @confirm="confirmUndo" @update:model-value="!$event && (undoTarget = null)" />

        <PointsImportItemsDialog v-model="importItemsDialogVisible" @changed="handleRulesChanged" />

        <PointsImportRecordsDialog v-model="importRecordsDialogVisible"
            :active-class-id="canMutatePoints ? activeClassId : null" @changed="handleRecordsChanged" />

        <PointsExportDialog v-model="exportDialogVisible" :filters="activeContentTab === 'records' ? currentQuery ?? undefined : undefined" :active-class-id="canImportExport ? activeClassId : null"
            :active-class-name="activeClassName" :group-options="studentGroupOptions" :rule-options="flatRules" />

        <PointsRuleGroupDialog v-model="groupDialogVisible" :initial-name="groupForm.name"
            :loading="ruleMutationLoading" :mode="groupDialogMode" @save="saveGroup" />

        <PointsRuleItemDialog v-model="ruleDialogVisible" :initial-value="ruleForm" :loading="ruleMutationLoading"
            :mode="ruleDialogMode" @save="saveRule" />

        <PointsDeleteConfirmDialog v-model="deleteDialogVisible" :target-name="deleteTargetName"
            :target-type="deleteTargetType" @confirm="confirmDelete" />
    </div>
</template>

<script setup lang="ts">
import { useAgentPage } from '@/v3/composables/useAgentPage'
import PageHeader from "@/components/common/PageHeader.vue";
import { useBusinessAccess } from "@/composables/useBusinessAccess";
import { pointsManager } from "@/managers/points";
import { groupsWithMembers, studentManager } from "@/managers/student";
import { useCacheStore } from "@/stores/cacheStore";
import { useSessionStore } from "@/stores/sessionStore";
import type {
    RankingTimeRange,
    Record as PointsApplyRecord,
    Rule,
    RuleGroup,
    StudentRankingItem
} from "@/types/points";
import type { StudentGroupDTO } from "@/types/student";
import { formatChineseDateTime } from "@/utils/date";
import { AGENT_ACTION_SUCCEEDED_EVENT, type AgentActionSucceededDetail } from "@/utils/agentEvents";
import { ElMessage } from "element-plus";
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ledgerFilter, ledgerQuery, undoLabel } from "@/utils/ledger"
import StudentsConfirmDialog from "@/v3/components/students/StudentsConfirmDialog.vue"
import { useRoute } from "vue-router";
import PointsDeleteConfirmDialog from "@/v3/components/points/PointsDeleteConfirmDialog.vue";
import PointsContentPanel from "@/v3/components/points/PointsContentPanel.vue";
import PointsExportDialog from "@/v3/components/points/PointsExportDialog.vue";
import PointsImportItemsDialog from "@/v3/components/points/PointsImportItemsDialog.vue";
import PointsImportRecordsDialog from "@/v3/components/points/PointsImportRecordsDialog.vue";
import PointsQuickScoreDialog from "@/v3/components/points/PointsQuickScoreDialog.vue";
import PointsRuleGroupDialog from "@/v3/components/points/PointsRuleGroupDialog.vue";
import PointsRuleItemDialog from "@/v3/components/points/PointsRuleItemDialog.vue";
import PointsRulesManagePanel from "@/v3/components/points/PointsRulesManagePanel.vue";

defineOptions({ name: "PointsView" })
const LedgerFilters = defineAsyncComponent(() => import("@/v3/components/points/LedgerFilters.vue"))
const ActivityPanel = defineAsyncComponent(() => import("@/v3/components/ActivityPanel.vue"))

/** 定义排行榜时间范围选项。 */
interface RankingRangeOption {
    label: string
    value: RankingTimeRange
}

/** 定义记录类型筛选项。 */
interface HistorySignOption {
    label: string
    value: "all" | "plus" | "minus"
}

/** 定义规则平铺展示结构。 */
interface FlatRuleItem {
    groupName: string
    id: number
    name: string
    sign: "plus" | "minus"
}

/** 定义排行榜展示结构。 */
interface RankingDisplayItem {
    id: number
    name: string
    rankClass: string
    rankLabel: string
    scoreLabel: string
}

type PointsContentTab = "ranking" | "records" | "rules" | "analysis"

/** 定义规则组表单结构。 */
interface RuleGroupFormState {
    id: number
    name: string
}

/** 定义积分项表单结构。 */
interface RuleFormState {
    id: number
    name: string
    points: number
    sign: "plus" | "minus"
}

/** 定义积分项弹窗保存载荷。 */
interface RuleFormSubmitPayload {
    name: string
    points: number
    sign: "plus" | "minus"
}

const { canWrite, canImportExport, allowWrite, allowImportExport } = useBusinessAccess()
const cacheStore = useCacheStore()
const route = useRoute()
const session = useSessionStore()

const studentGroups = ref<StudentGroupDTO[]>([])
const ruleGroups = ref<RuleGroup[]>([])
const historyRecords = ref<PointsApplyRecord[]>([])
const totalRankingItems = ref<StudentRankingItem[]>([])
const ruleRankingItems = ref<StudentRankingItem[]>([])

const pageLoading = ref(false)
const ruleGroupsLoading = ref(false)
const rankingLoading = ref(false)
const recordsLoading = ref(false)
const ruleGroupsError = ref("")
const rankingError = ref("")
const recordsError = ref("")
const hasLoadedRuleGroups = ref(false)
const ruleMutationLoading = ref(false)
const recordMutationLoading = ref(false)
const hasLoadedTotalRanking = ref(false)
const hasLoadedRuleRanking = ref(false)
const hasLoadedHistoryRecords = ref(false)
const totalRankingDirty = ref(true)
const ruleRankingDirty = ref(true)
const historyRecordsDirty = ref(true)
let rankingRequestId = 0
let historyRequestId = 0
let ruleGroupsRequestId = 0
let pageRequestId = 0
let rankingScope = ""
let historyScope = ""

const importItemsDialogVisible = ref(false)
const importRecordsDialogVisible = ref(false)
const exportDialogVisible = ref(false)
const groupDialogVisible = ref(false)
const ruleDialogVisible = ref(false)
const deleteDialogVisible = ref(false)

const selectedRuleGroupId = ref<number>(Number(route.query.group) || 0)
const selectedRankingRuleId = ref<number>(0)
const tabs = computed(() => [
    { key: "records", label: "积分记录" },
    ...(!session.isCommonSubscription ? [{ key: "ranking", label: "排行榜" }] : []),
    ...(!session.isCommonSubscription && session.canAccess('/dashboard') ? [{ key: "analysis", label: "数据分析" }] : []),
    { key: "rules", label: "规则管理" },
])
function requestedTab(): PointsContentTab {
    const tab = route.query.tab
    if (tab === "rules" || tab === "records" || tab === "ranking" || tab === "analysis") return tab
    return cacheStore.getPointsContentTab()
}
const selectedContentTab = ref<PointsContentTab>(requestedTab())
const activeContentTab = computed<PointsContentTab>({
    get: () => {
        if (selectedContentTab.value === "rules") return "rules"
        if (session.isCommonSubscription || (selectedContentTab.value === "analysis" && !session.canAccess("/dashboard"))) return "records"
        return selectedContentTab.value
    },
    set: (tab) => { selectedContentTab.value = tab },
})
const activeRankingTab = ref<"total" | "item">(route.query.tab === "ranking" ? "total" : cacheStore.getPointsRankingTab())
const rankingTimeRange = ref<RankingTimeRange>(cacheStore.getPointsRankingTimeRange())
const analysisVersion = ref(0)
const undoTarget = ref<PointsApplyRecord | null>(null)
const currentSemesterId = computed(() => cacheStore.getActiveSemesterId())
const filters = ref(ledgerFilter())
useAgentPage(() => activeContentTab.value === "records" ? { student: filters.value.student, semester: filters.value.semester } : undefined)
const historyKeyword = ref("")
const historySign = ref<"all" | "plus" | "minus">("all")
const historyPage = ref(1)
const historyPageSize = 12
const historyTotal = ref(0)
const groupDialogMode = ref<"create" | "edit">("create")
const ruleDialogMode = ref<"create" | "edit">("create")
const deleteTargetType = ref<"group" | "rule">("group")
const pendingDeleteGroupId = ref(0)
const pendingDeleteRuleId = ref(0)

const groupForm = ref<RuleGroupFormState>({
    id: 0,
    name: ""
})

const ruleForm = ref<RuleFormState>({
    id: 0,
    name: "",
    points: 1,
    sign: "plus"
})

const rankingRangeOptions: RankingRangeOption[] = [
    { label: "全部", value: "all" },
    { label: "周榜", value: "weekly" },
    { label: "月榜", value: "monthly" }
]

const historySignOptions: HistorySignOption[] = [
    { label: "全部", value: "all" },
    { label: "加分", value: "plus" },
    { label: "扣分", value: "minus" }
]

const activeClassId = computed<number | null>(() => cacheStore.getActiveClassId())
const activeClassName = computed<string>(() => cacheStore.getActiveClassName()?.trim() || "未选择班级")
const activeSemesterStatus = computed<number | null>(() => cacheStore.getActiveSemesterStatus())
const hasActiveClass = computed<boolean>(() => typeof activeClassId.value === "number")
const isArchivedSemester = computed<boolean>(() => hasActiveClass.value && activeSemesterStatus.value === 2)
const canMutatePoints = computed<boolean>(() => canWrite.value && hasActiveClass.value && !isArchivedSemester.value)
const quickScoreVisible = ref(false)
const canQuickScore = computed(() => canWrite.value && !!activeClassId.value && !!currentSemesterId.value
    && activeSemesterStatus.value === 1 && (activeContentTab.value !== "records" || !filters.value.semester)
    && session.canAccess("/students") && session.canAccess("/points"))

const currentQuery = computed(() => ledgerQuery(filters.value, historyKeyword.value, historySign.value, currentSemesterId.value))
const canUndoHistory = computed(() => canMutatePoints.value && !filters.value.semester && !recordsLoading.value && !recordsError.value && !!currentQuery.value)
const latestRule = computed(() => historyPage.value === 1 && canUndoHistory.value
    ? historyRecords.value.find(row => row.from === 2 && canUndoRecord(row)) : undefined)

function resetFilters() {
    filters.value = ledgerFilter()
    historyKeyword.value = ""
    historySign.value = "all"
    historyPage.value = 1
}

function readLink() {
    selectedContentTab.value = requestedTab()
    if (route.query.tab === "ranking") {
        activeRankingTab.value = "total"
        const range = route.query.range
        if (range === "weekly" || range === "monthly" || range === "all") rankingTimeRange.value = range
    }
    if (route.query.tab === "rules" && route.query.group) selectedRuleGroupId.value = Number(route.query.group)
    if (route.query.tab === "records") {
        resetFilters()
        filters.value.student = Number(route.query.student) || 0
        filters.value.source = Number(route.query.source) || 0
        if (route.query.period === "today" || route.query.period === "week" || route.query.period === "month") {
            filters.value.period = route.query.period
        }
    }
}

watch(() => route.query, readLink)

const flatRules = computed<FlatRuleItem[]>(() => {
    return ruleGroups.value.flatMap((group) => {
        const groupName = group.name?.trim() || "未命名规则组"
        return (group.rules ?? [])
            .map((rule) => {
                const ruleId = toNumber(rule.id, 0)
                const ruleName = rule.name?.trim() || ""
                if (!ruleId || !ruleName) {
                    return null
                }

                return {
                    id: ruleId,
                    name: ruleName,
                    sign: inferRuleSign(rule),
                    groupName
                }
            })
            .filter((rule): rule is FlatRuleItem => rule !== null)
    })
})

const selectedRuleGroup = computed<RuleGroup | null>(() => {
    return ruleGroups.value.find((group) => toNumber(group.id, 0) === selectedRuleGroupId.value) ?? null
})

const selectedRuleGroupRules = computed<Rule[]>(() => {
    return (selectedRuleGroup.value?.rules ?? []) as Rule[]
})

const totalRuleCount = computed<number>(() => {
    return flatRules.value.length
})

const plusRuleCount = computed<number>(() => {
    return flatRules.value.filter((rule) => rule.sign === "plus").length
})

const minusRuleCount = computed<number>(() => {
    return flatRules.value.filter((rule) => rule.sign === "minus").length
})

const studentGroupOptions = computed(() => {
    return studentGroups.value
        .map((group) => ({
            id: toNumber(group.id, 0),
            name: group.name?.trim() || "未命名分组",
            count: group.students?.length
        }))
        .filter((group) => group.id > 0)
})

const rankingItems = computed<RankingDisplayItem[]>(() => {
    const sourceItems = activeRankingTab.value === "item" ? ruleRankingItems.value : totalRankingItems.value
    if (sourceItems.length > 0) {
        return sourceItems.map((item, index) => {
            const studentId = toNumber(item.student_id, 0)
            const score = toNumber(item.score, 0)
            const rank = toNumber(item.rank, index + 1)
            const studentName = item.student_name?.trim() || `学生 ${rank}`

            return {
                id: studentId || index + 1,
                name: studentName,
                rankLabel: String(rank),
                rankClass: getRankingRankClass(rank),
                scoreLabel: `${score} 分`
            }
        })
    }

    return []
})

const rulesDescription = computed(() => hasLoadedRuleGroups.value
    ? `${ruleGroups.value.length} 个规则组 · ${totalRuleCount.value} 个积分项（加分 ${plusRuleCount.value} / 扣分 ${minusRuleCount.value}）`
    : "管理课堂评分规则")

const historyPageCount = computed<number>(() => {
    return Math.max(1, Math.ceil(historyTotal.value / historyPageSize))
})

const deleteTargetName = computed<string>(() => {
    if (deleteTargetType.value === "group") {
        return selectedRuleGroup.value?.name?.trim() || "当前规则组"
    }

    return flatRules.value.find(rule => rule.id === pendingDeleteRuleId.value)?.name?.trim()
        || "当前积分项"
})

/** 安全地将任意值转换为数字。 */
function toNumber(value: unknown, fallback = 0): number {
    const parsedValue = typeof value === "number" ? value : Number(value)
    return Number.isFinite(parsedValue) ? parsedValue : fallback
}

/** 推断当前积分项是加分还是扣分。 */
function inferRuleSign(rule: Rule): "plus" | "minus" {
    const pointsType = toNumber(rule.points_type, 0)
    if (pointsType === 2) {
        return "minus"
    }
    if (pointsType === 1) {
        return "plus"
    }
    return toNumber(rule.points, 0) < 0 ? "minus" : "plus"
}

/** 推断积分记录的正负分值。 */
function inferRecordDelta(record: PointsApplyRecord): number {
    const amount = toNumber(record.amount, 0)
    if (amount !== 0 && amount !== Math.abs(amount)) {
        return amount
    }

    const type = toNumber(record.type, 0)
    if (type === 2) {
        return -Math.abs(amount)
    }
    if (type === 1) {
        return Math.abs(amount)
    }

    return amount
}

/** 获取排行榜名次对应的视觉类名。 */
function getRankingRankClass(rank: number): string {
    if (rank === 1) {
        return "is-top-1"
    }
    if (rank === 2) {
        return "is-top-2"
    }
    if (rank === 3) {
        return "is-top-3"
    }
    return ""
}

/** 获取积分记录来源标签。 */
function getRecordSourceLabel(record: PointsApplyRecord): string {
    const source = toNumber(record.from, 0)
    if (source === 1) {
        return "商城"
    }
    if (source === 2) {
        return record.collection_task_id ? "作业奖励" : "积分规则"
    }
    return source === 3 ? "导入" : "课堂记录"
}

/** 获取积分记录的时间展示文本。 */
function getRecordTimeLabel(record: PointsApplyRecord): string {
    const rawValue = record.created_at
    if (!rawValue) {
        return "未知时间"
    }

    if (typeof rawValue === "number") {
        return formatChineseDateTime(new Date(rawValue))
    }

    const timestamp = Date.parse(String(rawValue))
    if (!Number.isFinite(timestamp)) {
        return "未知时间"
    }

    return formatChineseDateTime(new Date(timestamp))
}

/** 判断指定积分记录是否允许撤回。 */
function canUndoRecord(record: PointsApplyRecord): boolean {
    if (!canUndoHistory.value || recordMutationLoading.value || (record.semester_id && record.semester_id !== currentSemesterId.value)) {
        return false
    }

    return (record.from === 2 || record.from === 3) && toNumber(record.id, 0) > 0
}

/** 重置积分页延迟加载状态。 */
function resetDeferredLoadState(): void {
    hasLoadedTotalRanking.value = false
    hasLoadedRuleRanking.value = false
    hasLoadedHistoryRecords.value = false
    totalRankingDirty.value = true
    ruleRankingDirty.value = true
    historyRecordsDirty.value = true
}

/** 标记排行榜数据需要刷新。 */
function markRankingDirty(target: "all" | "total" | "item" = "all"): void {
    if (target === "all" || target === "total") {
        totalRankingDirty.value = true
    }
    if (target === "all" || target === "item") {
        ruleRankingDirty.value = true
    }
}

/** 标记历史记录数据需要刷新。 */
function markHistoryDirty(): void {
    historyRecordsDirty.value = true
}

/** 同步规则组选中项与单项榜积分项选中值。 */
function syncRuleSelections(): void {
    const groupIds = ruleGroups.value.map((group) => toNumber(group.id, 0)).filter((groupId) => groupId > 0)
    if (!groupIds.includes(selectedRuleGroupId.value)) {
        selectedRuleGroupId.value = groupIds[0] ?? 0
    }

    const ruleIds = flatRules.value.map((rule) => rule.id)
    if (!ruleIds.includes(selectedRankingRuleId.value)) {
        selectedRankingRuleId.value = ruleIds[0] ?? 0
    }
}

/** 加载当前班级的学生分组数据。 */
async function loadStudentGroups(): Promise<void> {
    if (!activeClassId.value) {
        studentGroups.value = []
        return
    }

    try {
        const id = activeClassId.value
        const list = await studentManager.listGroups(id)
        if (id === activeClassId.value) studentGroups.value = list
    } catch (error) {
        console.error("加载学生分组失败", error)
        studentGroups.value = []
        ElMessage.error("加载学生分组失败")
    }
}

/** 加载积分规则组数据。 */
async function loadRuleGroups(): Promise<void> {
    const requestId = ++ruleGroupsRequestId
    const scope = { userId: cacheStore.profile?.id, classId: activeClassId.value, semesterId: cacheStore.getActiveSemesterId() }
    const isCurrent = () => requestId === ruleGroupsRequestId && scope.userId === cacheStore.profile?.id
        && scope.classId === activeClassId.value && scope.semesterId === cacheStore.getActiveSemesterId()
    ruleGroupsLoading.value = true
    ruleGroupsError.value = ""
    try {
        const groups = await pointsManager.listRuleGroups()
        if (!isCurrent()) return
        ruleGroups.value = groups
        hasLoadedRuleGroups.value = true
        syncRuleSelections()
    } catch (error) {
        if (!isCurrent()) return
        console.error("加载积分规则失败", error)
        ruleGroupsError.value = "积分规则加载失败"
    } finally {
        if (requestId === ruleGroupsRequestId) ruleGroupsLoading.value = false
    }
}

/** 根据当前排行榜筛选条件加载数据。 */
async function loadRankingData(): Promise<void> {
    const requestId = ++rankingRequestId
    const scope = {
        userId: cacheStore.profile?.id, classId: activeClassId.value, semesterId: cacheStore.getActiveSemesterId(),
        tab: activeRankingTab.value, ruleId: selectedRankingRuleId.value, range: rankingTimeRange.value,
    }
    const isCurrent = () => requestId === rankingRequestId && scope.userId === cacheStore.profile?.id
        && scope.classId === activeClassId.value && scope.semesterId === cacheStore.getActiveSemesterId()
        && scope.tab === activeRankingTab.value && (scope.tab !== "item" || scope.ruleId === selectedRankingRuleId.value)
        && scope.range === rankingTimeRange.value
    const scopeKey = JSON.stringify(scope)
    if (rankingScope !== scopeKey) {
        rankingScope = scopeKey
        if (scope.tab === "item") {
            ruleRankingItems.value = []
            hasLoadedRuleRanking.value = false
        } else {
            totalRankingItems.value = []
            hasLoadedTotalRanking.value = false
        }
    }
    rankingError.value = ""
    if (!scope.classId) {
        totalRankingItems.value = []
        ruleRankingItems.value = []
        rankingLoading.value = false
        return
    }

    rankingLoading.value = true
    try {
        if (scope.tab === "item") {
            if (!scope.ruleId) {
                ruleRankingItems.value = []
                return
            }

            const response = await pointsManager.getRuleRanking({
                class_id: scope.classId,
                rule_id: scope.ruleId,
                time_range: scope.range
            })
            if (!isCurrent()) return
            ruleRankingItems.value = response.items ?? []
            hasLoadedRuleRanking.value = true
            ruleRankingDirty.value = false
            return
        }

        const response = await pointsManager.getClassRanking({
            class_id: scope.classId,
            time_range: scope.range
        })
        if (!isCurrent()) return
        totalRankingItems.value = response.items ?? []
        hasLoadedTotalRanking.value = true
        totalRankingDirty.value = false
    } catch (error) {
        if (!isCurrent()) return
        console.error("加载排行榜失败", error)
        rankingError.value = "排行榜加载失败"
    } finally {
        if (requestId === rankingRequestId) rankingLoading.value = false
    }
}

/** 加载积分记录数据。 */
async function loadHistoryRecords(): Promise<void> {
    const requestId = ++historyRequestId
    const scope = {
        userId: cacheStore.profile?.id, classId: activeClassId.value, semesterId: cacheStore.getActiveSemesterId(),
        query: currentQuery.value, page: historyPage.value,
    }
    const isCurrent = () => requestId === historyRequestId && scope.userId === cacheStore.profile?.id
        && scope.classId === activeClassId.value && scope.semesterId === cacheStore.getActiveSemesterId()
        && scope.query === currentQuery.value && scope.page === historyPage.value
    const scopeKey = JSON.stringify(scope)
    if (historyScope !== scopeKey) {
        historyScope = scopeKey
        historyRecords.value = []
        historyTotal.value = 0
        hasLoadedHistoryRecords.value = false
    }
    recordsError.value = ""
    if (!scope.classId || !scope.query) {
        historyRecords.value = []
        historyTotal.value = 0
        recordsLoading.value = false
        return
    }

    recordsLoading.value = true
    try {
        const response = await pointsManager.listApplyRecords({
            class_id: scope.classId,
            ...scope.query,
            offset: (scope.page - 1) * historyPageSize,
            limit: historyPageSize
        })
        if (!isCurrent()) return
        historyRecords.value = (response.items ?? [])
            .slice()
            .sort((left, right) => getRecordTimestamp(right) - getRecordTimestamp(left))
        historyTotal.value = toNumber(response.total, 0)
        hasLoadedHistoryRecords.value = true
        historyRecordsDirty.value = false
    } catch (error) {
        if (!isCurrent()) return
        console.error("加载积分记录失败", error)
        recordsError.value = "积分记录加载失败"
    } finally {
        if (requestId === historyRequestId) recordsLoading.value = false
    }
}

/** 获取积分记录排序时间戳。 */
function getRecordTimestamp(record: PointsApplyRecord): number {
    const rawValue = record.created_at
    if (typeof rawValue === "number") {
        return rawValue
    }
    if (rawValue) {
        const timestamp = Date.parse(String(rawValue))
        if (Number.isFinite(timestamp)) {
            return timestamp
        }
    }
    return toNumber(record.id, 0)
}

/** 按当前激活的排行榜页签按需加载数据。 */
async function ensureActiveRankingData(): Promise<void> {
    if (activeRankingTab.value === "item") {
        if (!selectedRankingRuleId.value) {
            ruleRankingItems.value = []
            return
        }

        if (!hasLoadedRuleRanking.value || ruleRankingDirty.value) {
            await loadRankingData()
        }
        return
    }

    if (!hasLoadedTotalRanking.value || totalRankingDirty.value) {
        await loadRankingData()
    }
}

/** 按当前激活的内容页签按需加载数据。 */
async function ensureActiveContentData(): Promise<void> {
    if (activeContentTab.value === "records") {
        if (!hasLoadedHistoryRecords.value || historyRecordsDirty.value) {
            await loadHistoryRecords()
        }
        return
    }

    if (activeContentTab.value === "ranking") await ensureActiveRankingData()
}

/** 刷新积分页的全部基础数据。 */
async function refreshPointsPage(): Promise<void> {
    const requestId = ++pageRequestId
    if (!activeClassId.value) {
        studentGroups.value = []
        ruleGroups.value = []
        historyRecords.value = []
        historyTotal.value = 0
        totalRankingItems.value = []
        ruleRankingItems.value = []
        resetDeferredLoadState()
        pageLoading.value = false
        return
    }

    pageLoading.value = true
    try {
        await Promise.all([loadRuleGroups(), session.supportsStudentGroups && !session.isCommonSubscription ? loadStudentGroups() : Promise.resolve()])
        if (requestId !== pageRequestId) return
        await ensureActiveContentData()
    } finally {
        if (requestId === pageRequestId) pageLoading.value = false
    }
}

/** 打开积分导入弹窗，并在归档学期下进行提示。 */
function handleOpenImportItemsDialog(): void {
    if (!allowImportExport()) return
    if (!hasActiveClass.value) {
        ElMessage.warning("请先选择班级")
        return
    }
    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持继续导入积分项")
        return
    }

    importItemsDialogVisible.value = true
}

/** 打开积分导入弹窗，并在归档学期下进行提示。 */
function handleOpenImportRecordsDialog(): void {
    if (!allowImportExport()) return
    if (!hasActiveClass.value) {
        ElMessage.warning("请先选择班级")
        return
    }
    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持继续导入积分")
        return
    }

    importRecordsDialogVisible.value = true
}

/** 打开积分导出弹窗，并按需加载学生分组。 */
async function handleOpenExportDialog(): Promise<void> {
    if (!allowImportExport()) return
    if (!hasActiveClass.value) {
        ElMessage.warning("请先选择班级")
        return
    }

    exportDialogVisible.value = true
    const classId = activeClassId.value
    const groups = studentGroups.value
    if (classId && groups.length && session.canAccess("/students")) {
        try {
            const members = await studentManager.list(classId)
            if (classId === activeClassId.value && groups === studentGroups.value) studentGroups.value = groupsWithMembers(groups, members)
        } catch { /* 分组名称可用时仍可按组导出。 */ }
    }
}

async function changePreference(rule: Rule, changes: Partial<Rule>) {
    if (!canMutatePoints.value || !allowWrite() || !rule.id || ruleMutationLoading.value) return
    ruleMutationLoading.value = true
    try {
        await pointsManager.updateRule(rule.id, changes)
        await loadRuleGroups()
    } catch {
        ElMessage.error("未能更新规则，请重新加载")
    } finally {
        ruleMutationLoading.value = false
    }
}

/** 切换排行榜展示类型。 */
function handleSelectRankingTab(tab: "total" | "item"): void {
    if (activeRankingTab.value === tab) {
        return
    }

    activeRankingTab.value = tab
}

/** 打开新增规则组弹窗。 */
function openCreateGroupDialog(): void {
    if (!allowWrite()) return
    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持新增规则组")
        return
    }

    groupDialogMode.value = "create"
    groupForm.value = {
        id: 0,
        name: ""
    }
    groupDialogVisible.value = true
}

/** 打开编辑规则组弹窗。 */
function openEditGroupDialog(): void {
    if (!allowWrite()) return
    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持编辑规则组")
        return
    }

    if (!selectedRuleGroup.value) {
        ElMessage.warning("请先选择一个规则组")
        return
    }

    groupDialogMode.value = "edit"
    groupForm.value = {
        id: toNumber(selectedRuleGroup.value.id, 0),
        name: selectedRuleGroup.value.name?.trim() || ""
    }
    groupDialogVisible.value = true
}

/** 打开新增积分项弹窗。 */
function openCreateRuleDialog(): void {
    if (!allowWrite()) return
    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持新增积分项")
        return
    }

    if (!selectedRuleGroup.value) {
        ElMessage.warning("请先创建一个规则组")
        return
    }

    ruleDialogMode.value = "create"
    ruleForm.value = {
        id: 0,
        name: "",
        points: 1,
        sign: "plus"
    }
    ruleDialogVisible.value = true
}

/** 打开编辑积分项弹窗。 */
function openEditRuleDialog(rule: Rule): void {
    if (!allowWrite()) return
    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持编辑积分项")
        return
    }

    ruleDialogMode.value = "edit"
    ruleForm.value = {
        id: toNumber(rule.id, 0),
        name: rule.name?.trim() || "",
        points: Math.abs(toNumber(rule.points, 0)),
        sign: inferRuleSign(rule)
    }
    ruleDialogVisible.value = true
}

/** 保存规则组。 */
async function saveGroup(groupNameValue: string): Promise<void> {
    if (!allowWrite()) return
    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持保存规则组")
        return
    }

    const groupName = groupNameValue.trim()
    if (!groupName) {
        ElMessage.warning("请输入规则组名称")
        return
    }

    ruleMutationLoading.value = true
    try {
        if (groupDialogMode.value === "create") {
            await pointsManager.createRuleGroup({
                name: groupName,
                icon: ""
            })
            ElMessage.success("已新增规则组")
        } else {
            await pointsManager.updateRuleGroup(groupForm.value.id, {
                group_id: groupForm.value.id,
                name: groupName,
                icon: ""
            })
            ElMessage.success("已保存规则组")
        }

        groupDialogVisible.value = false
        await loadRuleGroups()
        markRankingDirty("item")
        if (activeContentTab.value === "ranking" && activeRankingTab.value === "item") {
            await ensureActiveRankingData()
        }
    } catch (error) {
        console.error("保存规则组失败", error)
        ElMessage.error("保存规则组失败")
    } finally {
        ruleMutationLoading.value = false
    }
}

/** 保存积分项。 */
async function saveRule(formValue: RuleFormSubmitPayload): Promise<void> {
    if (!allowWrite()) return
    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持保存积分项")
        return
    }

    if (!selectedRuleGroup.value && ruleDialogMode.value === "create") {
        ElMessage.warning("请先选择规则组")
        return
    }

    const ruleName = formValue.name.trim()
    if (!ruleName) {
        ElMessage.warning("请输入积分项名称")
        return
    }

    if (!Number.isInteger(formValue.points) || formValue.points <= 0) {
        ElMessage.warning("积分项分值必须为大于 0 的整数")
        return
    }

    ruleMutationLoading.value = true
    try {
        const type = formValue.sign === "minus" ? 2 : 1
        if (ruleDialogMode.value === "create") {
            await pointsManager.createRule({
                name: ruleName,
                points: formValue.points,
                type,
                rule_group_id: toNumber(selectedRuleGroup.value?.id, 0),
                icon: ""
            })
            ElMessage.success("已新增积分项")
        } else {
            await pointsManager.updateRule(ruleForm.value.id, {
                name: ruleName,
                points: formValue.points,
                type
            })
            ElMessage.success("已保存积分项")
        }

        ruleDialogVisible.value = false
        await loadRuleGroups()
        markRankingDirty("item")
        if (activeContentTab.value === "ranking" && activeRankingTab.value === "item") {
            await ensureActiveRankingData()
        }
    } catch (error) {
        console.error("保存积分项失败", error)
        ElMessage.error("保存积分项失败")
    } finally {
        ruleMutationLoading.value = false
    }
}

/** 请求删除当前规则组。 */
function requestDeleteGroup(): void {
    if (!allowWrite()) return
    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持删除规则组")
        return
    }

    if (!selectedRuleGroup.value) {
        return
    }

    deleteTargetType.value = "group"
    pendingDeleteGroupId.value = toNumber(selectedRuleGroup.value.id, 0)
    deleteDialogVisible.value = true
}

/** 请求删除指定积分项。 */
function requestDeleteRule(rule: Rule): void {
    if (!allowWrite()) return
    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持删除积分项")
        return
    }

    deleteTargetType.value = "rule"
    pendingDeleteRuleId.value = toNumber(rule.id, 0)
    deleteDialogVisible.value = true
}

/** 确认执行删除动作。 */
async function confirmDelete(): Promise<void> {
    if (!allowWrite()) return
    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持删除积分规则")
        return
    }

    ruleMutationLoading.value = true
    try {
        if (deleteTargetType.value === "group") {
            await pointsManager.deleteRuleGroup(pendingDeleteGroupId.value)
            ElMessage.success("已删除规则组")
        } else {
            await pointsManager.deleteRule(pendingDeleteRuleId.value)
            ElMessage.success("已删除积分项")
        }

        deleteDialogVisible.value = false
        await loadRuleGroups()
        markRankingDirty("item")
        if (activeContentTab.value === "ranking" && activeRankingTab.value === "item") {
            await ensureActiveRankingData()
        }
    } catch (error) {
        console.error("删除规则失败", error)
        ElMessage.error("删除失败")
    } finally {
        ruleMutationLoading.value = false
    }
}

/** 处理积分规则变化后的刷新逻辑。 */
async function handleRulesChanged(): Promise<void> {
    await loadRuleGroups()
    markRankingDirty("item")
    if (activeContentTab.value === "ranking" && activeRankingTab.value === "item") {
        await ensureActiveRankingData()
    }
}

/** 处理积分记录变化后的刷新逻辑。 */
async function handleRecordsChanged(): Promise<void> {
    analysisVersion.value++
    markRankingDirty()
    markHistoryDirty()

    const tasks: Promise<void>[] = []
    if (activeContentTab.value === "ranking") {
        tasks.push(ensureActiveRankingData())
    }
    if (activeContentTab.value === "records") {
        tasks.push(loadHistoryRecords())
    }
    await Promise.all(tasks)
}

function handleAgentActionSucceeded(event: CustomEvent<AgentActionSucceededDetail>): void {
    const scope = event.detail
    if (scope.userId !== cacheStore.profile?.id || scope.classId !== cacheStore.getActiveClassId()
        || scope.semesterId !== cacheStore.getActiveSemesterId()) return
    void handleRecordsChanged()
}

onMounted(() => window.addEventListener(AGENT_ACTION_SUCCEEDED_EVENT, handleAgentActionSucceeded))
onBeforeUnmount(() => {
    window.removeEventListener(AGENT_ACTION_SUCCEEDED_EVENT, handleAgentActionSucceeded)
    rankingRequestId += 1
    historyRequestId += 1
    ruleGroupsRequestId += 1
    pageRequestId += 1
    if (historyKeywordTimer) window.clearTimeout(historyKeywordTimer)
})

/** 处理积分记录类型切换。 */
function handleSelectHistorySign(sign: "all" | "plus" | "minus"): void {
    historySign.value = sign
    historyPage.value = 1
}

/** 跳转到上一页积分记录。 */
function goToPrevHistoryPage(): void {
    if (historyPage.value <= 1) {
        return
    }
    historyPage.value -= 1
}

/** 跳转到下一页积分记录。 */
function goToNextHistoryPage(): void {
    if (historyPage.value >= historyPageCount.value) {
        return
    }
    historyPage.value += 1
}

/** 确认后只撤回弹窗显示的流水，新的评分不会改变撤回目标。 */
function requestUndo(record: PointsApplyRecord) {
    if (canUndoRecord(record)) undoTarget.value = { ...record }
}

async function confirmUndo() {
    const record = undoTarget.value
    const classId = activeClassId.value
    const semesterId = currentSemesterId.value
    if (!record?.id || !classId || !semesterId || !allowWrite() || !canUndoRecord(record)) return
    recordMutationLoading.value = true
    undoTarget.value = null
    try {
        if (record.operation_id) await pointsManager.undoBatch(record.operation_id, classId, semesterId)
        else await pointsManager.undoApply(record.id)
        if (classId !== activeClassId.value || semesterId !== currentSemesterId.value) return
        ElMessage.success("已撤回本次操作")
        await handleRecordsChanged()
    } catch {
        if (classId === activeClassId.value && semesterId === currentSemesterId.value) {
            ElMessage.error("撤回未确认，正在重新核对记录")
            await handleRecordsChanged()
        }
    } finally {
        recordMutationLoading.value = false
    }
}

watch([() => cacheStore.profile?.id, activeClassId, () => cacheStore.getActiveSemesterId()], async (_, previous) => {
    studentGroups.value = []
    ruleGroups.value = []
    totalRankingItems.value = []
    ruleRankingItems.value = []
    historyRecords.value = []
    historyTotal.value = 0
    hasLoadedRuleGroups.value = false
    ruleGroupsError.value = ""
    rankingError.value = ""
    recordsError.value = ""
    rankingScope = ""
    historyScope = ""
    resetDeferredLoadState()
    undoTarget.value = null
    quickScoreVisible.value = false
    exportDialogVisible.value = false
    resetFilters()
    if (!previous.length) readLink()
    await refreshPointsPage()
}, { immediate: true })

watch([activeRankingTab, rankingTimeRange], async () => {
    cacheStore.setPointsRankingTab(activeRankingTab.value)
    cacheStore.setPointsRankingTimeRange(rankingTimeRange.value)
    if (activeRankingTab.value === "item") {
        ruleRankingDirty.value = true
    } else {
        totalRankingDirty.value = true
    }

    if (activeContentTab.value !== "ranking") {
        return
    }

    await ensureActiveRankingData()
})

watch(selectedRankingRuleId, async () => {
    if (activeRankingTab.value !== "item") {
        return
    }

    ruleRankingDirty.value = true
    if (activeContentTab.value !== "ranking") {
        return
    }

    await ensureActiveRankingData()
})

watch(activeContentTab, async () => {
    if (activeContentTab.value === "ranking" || activeContentTab.value === "records") cacheStore.setPointsContentTab(activeContentTab.value)
    await ensureActiveContentData()
})

let historyKeywordTimer: number | null = null
watch(historyKeyword, () => {
    historyRequestId++
    historyRecords.value = []
    recordsLoading.value = false
    historyPage.value = 1
    if (historyKeywordTimer) {
        window.clearTimeout(historyKeywordTimer)
    }

    historyKeywordTimer = window.setTimeout(() => {
        markHistoryDirty()
        if (activeContentTab.value !== "records") {
            return
        }
        void loadHistoryRecords()
    }, 280)
})

watch(filters, async () => {
    undoTarget.value = null
    markHistoryDirty()
    if (historyPage.value !== 1) historyPage.value = 1
    else if (activeContentTab.value === "records") await loadHistoryRecords()
}, { deep: true })

watch([historySign, historyPage], async () => {
    markHistoryDirty()
    if (activeContentTab.value !== "records") {
        return
    }
    await loadHistoryRecords()
})
</script>

<style scoped>
.points-view {
    display: grid;
    gap: 20px;
}

.points-tabs { display:flex; gap:5px; padding:4px; border-radius:11px; border:1px solid var(--ta-line); background:var(--ta-surface-solid); width:fit-content; }
.points-tabs a { padding:11px 18px; color:var(--ta-text-secondary); text-decoration:none; font-size:14px; border-radius:8px; }
.points-tabs a[aria-current=page] { background:var(--ta-blue-soft); color:var(--ta-blue); font-weight:600; }
.latest-undo { display:flex; align-items:center; gap:6px; text-align:left; background:var(--ta-surface-muted); color:var(--ta-blue); border:0; padding:10px; border-radius:9px; font-size:13px; cursor:pointer; overflow-wrap:anywhere; }
.latest-undo svg { width:16px; flex:none; }

.points-view__notice {
    min-height: 44px;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    gap: 9px;
    border: 1px solid #f0dfb8;
    border-radius: 12px;
    color: var(--ta-orange);
    background: var(--ta-orange-soft);
    font-size: 13px;
}

.points-view__notice-icon {
    width: 18px;
    height: 18px;
    flex: 0 0 auto;
}

@media (max-width: 660px) {
    .points-view { gap:10px; grid-template-columns:minmax(0,1fr); }
    .points-tabs { width:100%; gap:2px; }
    .points-tabs a { flex:1; font-size:13px; padding:12px 0; text-align:center; }
    .latest-undo { min-height:44px; }
}
</style>
