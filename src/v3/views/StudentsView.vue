<template>
    <div class="students-view">
        <PageHeader eyebrow="STUDENT MANAGEMENT" title="学生管理"
            :description="supportsStudentGroups ? `${studentCards.length} 名学生 · ${groupChips.length} 个小组` : `${studentCards.length} 名学生 · 基础学生名单`">
            <template v-if="hasActiveClass && studentCards.length" #actions>
                <router-link v-if="canScore && session.canAccess('/students/classroom')" class="primary-button" to="/students/classroom">
                    <i-ep-monitor aria-hidden="true" />课堂模式
                </router-link>
                <router-link v-if="session.canAccess('/students/collection-tasks')" class="ghost-button" to="/students/collection-tasks">
                    <i-ep-tickets aria-hidden="true" />
                    作业收交清单
                </router-link>
                <button type="button" class="ghost-button" :disabled="!hasActiveClass || !canPrepare" @click="openAddStudentDialog('single')">
                    <i-ep-plus aria-hidden="true" />
                    添加学生
                </button>
            </template>
        </PageHeader>

        <section v-if="studentsError" class="student-start" role="alert">
            <h2>班级名单加载失败</h2>
            <button type="button" class="ghost-button" @click="loadStudentData">重新加载</button>
        </section>
        <section v-else-if="!hasActiveClass || (!studentCards.length && !loading)" class="student-start">
            <i-ep-school aria-hidden="true" />
            <h2>{{ !hasActiveClass ? '先创建一个班级' : '添加第一位学生' }}</h2>
            <p>{{ !hasActiveClass ? '填写班级和学期名称，就能开始准备学生名单。' : canWrite ? '添加学生后，可以点名、评分和查看课堂记录。' : canPrepare ? '可以先逐个录入学生，准备好后再开启试用。' : '当前仅可查看已有名单。' }}</p>
            <div v-if="canPrepare">
                <button v-if="!hasActiveClass" type="button" class="primary-button" @click="createFirstClass">创建班级</button>
                <template v-else>
                    <button type="button" class="primary-button" @click="openAddStudentDialog('single')">添加学生</button>
                    <button v-if="canImportExport" type="button" class="ghost-button" @click="openAddStudentDialog('excel')">导入 Excel 名单</button>
                </template>
            </div>
        </section>

        <section v-else class="control-panel" aria-label="搜索与筛选学生">
            <div class="control-toolbar">
                <label class="search-box">
                    <i-ep-search class="search-box__icon" aria-hidden="true" />
                    <input v-model="keyword" type="search" class="search-box__input" aria-label="搜索学生"
                        aria-describedby="student-search-hint" placeholder="搜索姓名、拼音首字母">
                </label>
                <span id="student-search-hint" class="search-hint">多个姓名可用逗号隔开</span>
                <el-dropdown v-if="supportsStudentGroups || canImportExport" trigger="click" placement="bottom-end">
                    <button type="button" class="students-manage-button" :disabled="!hasActiveClass">
                        <i-ep-operation aria-hidden="true" />
                        管理
                        <i-ep-arrow-down aria-hidden="true" />
                    </button>
                    <template #dropdown>
                        <el-dropdown-menu>
                            <el-dropdown-item v-if="canViewGrowthReports && canImportExport" :disabled="!studentCards.length || loading" @click="classReportsVisible = true">
                                批量成长报告
                            </el-dropdown-item>
                            <el-dropdown-item v-if="supportsStudentGroups" @click="openGroupManageDialog">管理分组</el-dropdown-item>
                            <el-dropdown-item v-if="supportsStudentGroups" :disabled="!canManageGroups || !canWrite || loading || isArchivedSemester || randomGroupingSaving || !studentCards.length"
                                @click="openRandomGroupDialog">自动分组</el-dropdown-item>
                            <el-dropdown-item v-if="supportsStudentGroups" :disabled="!canManageGroups || !canImportExport" @click="openGroupImportDialog">Excel 导入分组</el-dropdown-item>
                            <el-dropdown-item divided :disabled="!canImportExport" @click="openAddStudentDialog('batch')">批量添加学生</el-dropdown-item>
                            <el-dropdown-item :disabled="!canImportExport" @click="openAddStudentDialog('excel')">Excel 导入学生</el-dropdown-item>
                        </el-dropdown-menu>
                    </template>
                </el-dropdown>
            </div>
            <div v-if="supportsStudentGroups" class="group-filter" role="group" aria-label="筛选分组">
                <button type="button" class="students-filter-button" :aria-pressed="selectedGroupId === null"
                    @click="handleSelectGroup(null)">
                    全部学生 <span>{{ studentCards.length }}</span>
                </button>
                <button v-for="group in groupChips" :key="group.id" type="button" class="students-filter-button"
                    :aria-pressed="selectedGroupId === group.id" @click="handleSelectGroup(group.id)">
                    {{ group.name }} <span>{{ group.count }}</span>
                </button>
            </div>
        </section>

        <div v-if="isArchivedSemester" class="students-view__notice">
            <i-ep-warning-filled class="students-view__notice-icon" />
            <span>当前为归档学期，可继续查看学生与分组信息，积分相关操作暂不可用。</span>
        </div>

        <section v-if="hasActiveClass && (studentCards.length || loading)" class="students-layout">
            <StudentsListPanel class="student-panel" :has-active-class="hasActiveClass"
                :groups="visibleGroupChips" :is-all-selected="isAllFilteredStudentsSelected" :layout-mode="layoutMode"
                :loading="loading" :multi-select-enabled="multiSelectEnabled" :selected-student-ids="selectedStudentIds"
                :points-feedback="pointsFeedback"
                :sort-by="sortBy" :students="filteredStudents" @edit-student="openEdit"
                @view-report="openGrowthReport"
                @remove-student="requestRemoveStudent" @select-student="handleSelectStudent"
                @toggle-group-selection="handleToggleGroupSelection" @toggle-multi-select="toggleMultiSelectEnabled"
                @toggle-select-all="toggleSelectAllStudents">
                <template #toolbar>
                    <div class="students-view-switch" role="group" aria-label="展示方式">
                        <button type="button" :aria-pressed="layoutMode === 'card'" aria-label="卡片视图" title="卡片视图"
                            @click="layoutMode = 'card'"><i-ep-grid aria-hidden="true" /></button>
                        <button type="button" :aria-pressed="layoutMode === 'list'" aria-label="列表视图" title="列表视图"
                            @click="layoutMode = 'list'"><i-ep-list aria-hidden="true" /></button>
                        <button v-if="supportsStudentGroups" type="button" :aria-pressed="layoutMode === 'group'" aria-label="分组视图" title="分组视图"
                            @click="layoutMode = 'group'"><i-ep-user-filled aria-hidden="true" /></button>
                    </div>
                    <el-select v-model="sortBy" class="students-sort" aria-label="排序方式"
                        popper-class="students-sort-menu" placement="bottom-start" :show-arrow="false" :offset="8">
                        <el-option v-for="option in studentSortOptions" :key="option.value" :value="option.value" :label="option.label">
                            <span>{{ option.label }}</span>
                            <i-ep-check v-if="sortBy === option.value" aria-hidden="true" />
                        </el-option>
                    </el-select>
                    <button v-if="scoreOrder" type="button" class="ghost-button" @click="scoreOrder = undefined">按最新积分重排</button>
                </template>
            </StudentsListPanel>

            <aside v-if="!isCompactViewport" class="side-column">
                <ScoreReceipt :result="lastScore?.label" :pending="pendingScore?.label" :disabled="pointsApplying || !canScore"
                    @undo="undoScore" @retry="retryScore" />
                <StudentsSelectionPanel :class-id="activeClassId" :is-archived-semester="isArchivedSemester"
                    :points-applying="pointsApplying || loading" :selected-student="selectedStudent"
                    :selected-students="selectedStudents" :status-label="selectionStatusLabel"
                    :title="selectedPanelTitle" :can-view-portfolio="canViewPortfolio" @portfolio="openPortfolio" @locate-student="handleLocateStudent"
                    @clear-selected-students="handleClearSelectedStudents" @open-points="openPointsSelectorForSelected"
                    @remove-selected-student="handleRemoveSelectedStudent" />
            </aside>
        </section>

        <div v-if="isCompactViewport && (selectedStudents.length || lastScore || pendingScore)" class="students-mobile-actions" aria-label="已选学生操作">
            <ScoreReceipt :result="lastScore?.label" :pending="pendingScore?.label" :disabled="pointsApplying || !canScore"
                @undo="undoScore" @retry="retryScore" />
            <template v-if="selectedStudents.length && !pendingScore">
            <button type="button" class="students-selection-summary" @click="selectionDetailsVisible = true">
                <span aria-live="polite">已选 {{ selectedStudents.length }} 人<small v-if="hiddenSelectionCount">含筛选外 {{ hiddenSelectionCount }} 人</small></span>
                <i-ep-arrow-right aria-hidden="true" />
            </button>
            <button type="button" class="students-points-button is-plus" :disabled="!canWrite || isArchivedSemester || pointsApplying || loading"
                @click="openPointsSelectorForSelected({ tab: 'plus' })"><i-ep-plus aria-hidden="true" />加分</button>
            <button type="button" class="students-points-button" :disabled="!canWrite || isArchivedSemester || pointsApplying || loading"
                @click="openPointsSelectorForSelected({ tab: 'minus' })"><i-ep-minus aria-hidden="true" />扣分</button>
            </template>
        </div>

        <AppDialogShell v-model="selectionDetailsVisible" title="当前选择" width="480px">
            <StudentsSelectionPanel v-if="selectionDetailsVisible" :class-id="activeClassId"
                :is-archived-semester="isArchivedSemester" :points-applying="pointsApplying || loading"
                :selected-student="selectedStudent" :selected-students="selectedStudents"
                :status-label="selectionStatusLabel" :title="selectedPanelTitle" :can-view-portfolio="canViewPortfolio" @portfolio="openPortfolio"
                @locate-student="handleLocateStudent" @clear-selected-students="handleClearSelectedStudents"
                @open-points="openPointsSelectorForSelected" @remove-selected-student="handleRemoveSelectedStudent" />
        </AppDialogShell>

        <StudentsAddDialog v-model="addStudentDialogVisible" :default-mode="addStudentDialogMode"
            :disabled="!hasActiveClass || !canPrepare" @add-single="handleAddSingle" @add-batch="handleAddBatch"
            @add-excel="handleAddExcel" />

        <StudentsGroupManageDialog v-if="supportsStudentGroups" v-model="groupManageVisible" :active="hasActiveClass" :class-id="activeClassId"
            :groups="uiGroups" @create-group="handleCreateGroup" @delete-group="handleDeleteGroup"
            @save-members="handleSaveGroupMembers" @open-import="openGroupImportDialog"
            @open-random="openRandomGroupDialog" />

        <StudentsRandomGroupDialog v-if="supportsStudentGroups" v-model="randomGroupVisible" :active="canManageGroups && canWrite && hasActiveClass && !isArchivedSemester && !loading"
            :busy="randomGroupingSaving" :error="randomGroupingError" :existing-group-count="groups.length"
            :students="randomGroupStudents" @confirm="handleApplyRandomGroups" @clear-error="randomGroupingError = ''" />

        <StudentsGroupImportDialog v-if="supportsStudentGroups" v-model="groupImportVisible" :active="canManageGroups && canImportExport && hasActiveClass" :students="uiAllStudents"
            :groups="uiGroups" @confirm="handleConfirmGroupImport" />

        <StudentsEditDialog v-model="editStudentVisible" :student="editingStudent" @save="handleSaveStudentEdit" />

        <StudentPortfolioDialog v-if="canViewPortfolio && portfolioVisible && selectedStudent && activeClassId && activeSemesterId"
            :key="selectedStudent.id" :class-id="activeClassId" :semester-id="activeSemesterId" :student="selectedStudent"
            :writable="canWrite && activeSemesterStatus === 1" @close="portfolioVisible = false" @report="openPortfolioReport" />

        <ClassReportsDialog v-if="canViewGrowthReports && canImportExport && classReportsVisible && activeClassId && activeSemesterId"
            :class-id="activeClassId" :semester-id="activeSemesterId" :students="studentCards" :selected="selectedStudentIds"
            @close="classReportsVisible = false" />

        <StudentGrowthReportDialog v-if="canViewGrowthReports && reportStudent && activeSemesterId && activeClassId"
            :key="`${cacheStore.profile?.id}:${activeClassId}:${activeSemesterId}:${reportStudent.id}`"
            :model-value="true" :student-id="reportStudent.id" :student-name="reportStudent.name" :class-id="activeClassId"
            :semester-id="activeSemesterId" :next-name="nextStudent?.name" :period="reportPeriod" :initial-report-id="reportId"
            @next="nextReport" @update:model-value="!$event && (reportStudent = null)" />

        <StudentsConfirmDialog v-model="deleteStudentDialogVisible" title="删除学生" eyebrow="风险操作"
            description="删除学生后将同步移除其相关分组关系，请确认当前操作。" :message="deleteStudentMessage" confirm-text="确认删除"
            @confirm="confirmRemoveStudent" />

        <StudentsPointsRuleDialog v-model="selectorVisible" v-model:tab="selectorTab" :groups="ruleGroups"
            :loading="ruleGroupsLoading" :applying="pointsApplying" :error="ruleGroupsError"
            :target-label="getPointsTargetLabel(selectorTargets)" @retry="ensureRuleGroupsLoaded" @select="handleSelectRule" />
    </div>
</template>

<script setup lang="ts">
import { useAgentPage } from '@/v3/composables/useAgentPage'
import PageHeader from "@/components/common/PageHeader.vue";
import { useBusinessAccess } from "@/composables/useBusinessAccess";
import type { UiGender, UiStudent } from "@/components/class/ClassStudentList.vue";
import { ApiRequestError } from "@/types/api";
import { useClassScoring } from "@/v3/composables/useClassScoring";
import ScoreReceipt from "@/v3/components/students/ScoreReceipt.vue";
import { pointsManager } from "@/managers/points";
import { studentManager } from "@/managers/student";
import { useCacheStore } from "@/stores/cacheStore";
import { useSessionStore } from "@/stores/sessionStore";
import { AGENT_ACTION_SUCCEEDED_EVENT, type AgentActionSucceededDetail } from "@/utils/agentEvents";
import type { RuleGroup } from "@/types/points";
import type {
    ApiGender,
    ApplyRandomGroupsReq,
    CreateStudentReq,
    StudentDTO,
    StudentGroupDTO,
    StudentsSortOption
} from "@/types/student";
import { ElMessage } from "element-plus";
import { inject } from "vue"
import { routeLocationKey } from "vue-router"
import { pinyin } from "pinyin-pro";
import StudentsAddDialog, { type StudentAddMode } from "@/v3/components/students/StudentsAddDialog.vue";
import StudentsConfirmDialog from "@/v3/components/students/StudentsConfirmDialog.vue";
import StudentsEditDialog from "@/v3/components/students/StudentsEditDialog.vue";
import StudentGrowthReportDialog from "@/v3/components/students/StudentGrowthReportDialog.vue";
import StudentsGroupImportDialog from "@/v3/components/students/StudentsGroupImportDialog.vue";
import StudentsGroupManageDialog, { type UiGroup } from "@/v3/components/students/StudentsGroupManageDialog.vue";
import StudentsRandomGroupDialog from "@/v3/components/students/StudentsRandomGroupDialog.vue";
import StudentsListPanel, {
    type StudentsListPanelItem,
    type StudentsListPanelLayoutMode
} from "@/v3/components/students/StudentsListPanel.vue";
import StudentsPointsRuleDialog from "@/v3/components/students/StudentsPointsRuleDialog.vue";
import StudentsSelectionPanel from "@/v3/components/students/StudentsSelectionPanel.vue";
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import AppDialogShell from "@/v3/components/AppDialogShell.vue";

/** 定义学生页展示布局模式。 */
type LayoutMode = StudentsListPanelLayoutMode

/** 定义分组筛选标签结构。 */
interface GroupChipItem {
    id: number
    name: string
    count: number
}

/** 定义学生卡片展示结构。 */
type StudentCardItem = StudentsListPanelItem

/** 定义积分规则选择弹窗页签。 */
type PointsSelectorTab = "all" | "plus" | "minus"

/** 定义学生搜索索引结构。 */
interface StudentSearchIndexItem {
    groupNameLower: string
    initialsLower: string
    nameLower: string
    tagsLower: string
}

const { canWrite, canPrepare, canImportExport, supportsStudentGroups, canManageGroups, canViewGrowthReports,
    allowWrite, allowPrepare, allowImportExport, allowGrowthReports, allowStudentGroups, allowManageGroups } = useBusinessAccess()
const cacheStore = useCacheStore()
const session = useSessionStore()
const route = inject(routeLocationKey, null)
const loading = ref(false)
const students = ref<StudentDTO[]>([])
const groups = ref<StudentGroupDTO[]>([])
const keyword = ref("")
const selectedGroupId = ref<number | null>(null)
const selectedStudentIds = ref<number[]>([])
const studentsError = ref(false)
const scoreOrder = ref<Map<number, number>>()
const { applying: pointsApplying, score, writable: canScore, feedback: pointsFeedback, clearFeedback: clearPointsFeedback,
    pending: pendingScore, last: lastScore, undo: undoScore, retry: retryScore } = useClassScoring(wallets => {
    if (sortBy.value.startsWith("points-") && !scoreOrder.value) {
        scoreOrder.value = new Map(studentCards.value.map(item => [item.id, item.totalPoints]))
    }
    const byId = new Map(wallets.map(wallet => [wallet.student_id, wallet]))
    students.value = students.value.map(student => {
        const wallet = byId.get(student.id)
        return wallet ? { ...student, total_points: wallet.total_points, available_points: wallet.available_points } : student
    })
})

function createFirstClass() {
    window.dispatchEvent(new Event("ta:create-class"))
}
const multiSelectEnabled = ref(false)
const studentSearchIndexMap = ref<Map<number, StudentSearchIndexItem>>(new Map())
const addStudentDialogVisible = ref(false)
const addStudentDialogMode = ref<StudentAddMode>("single")
const groupManageVisible = ref(false)
const groupImportVisible = ref(false)
const randomGroupVisible = ref(false)
const randomGroupingSaving = ref(false)
const randomGroupingError = ref("")
const editStudentVisible = ref(false)
const deleteStudentDialogVisible = ref(false)
const editingStudent = ref<UiStudent | null>(null)
const StudentPortfolioDialog = defineAsyncComponent(() => import("@/v3/components/students/StudentPortfolioDialog.vue"))
const ClassReportsDialog = defineAsyncComponent(() => import("@/v3/components/students/ClassReportsDialog.vue"))
const portfolioVisible = ref(false)
const classReportsVisible = ref(false)
const canViewPortfolio = computed(() => !session.isCommonSubscription && !session.isPreparation && session.canAccess("/points"))
const reportStudent = ref<StudentCardItem | null>(null)
const reportId = ref<number>()
const reportPeriod = ref<{ from: string; to: string }>()
const nextStudent = computed(() => {
    const index = filteredStudents.value.findIndex(student => student.id === reportStudent.value?.id)
    return index >= 0 ? filteredStudents.value[index + 1] : undefined
})

function openPortfolio() {
    if (!selectedStudent.value || !canViewPortfolio.value) return
    selectionDetailsVisible.value = false
    portfolioVisible.value = true
}

function openPortfolioReport(id?: number) {
    if (!selectedStudent.value || !canViewGrowthReports.value) return
    portfolioVisible.value = false
    openGrowthReport(selectedStudent.value)
    reportId.value = id
}

function nextReport(period: { from: string; to: string }) {
    if (!canViewGrowthReports.value || !nextStudent.value) return
    reportPeriod.value = period
    reportId.value = undefined
    reportStudent.value = nextStudent.value
}
const pendingDeleteStudent = ref<StudentCardItem | null>(null)
const ruleGroups = ref<RuleGroup[]>([])
const selectorVisible = ref(false)
const selectorTab = ref<PointsSelectorTab>("plus")
const selectorTargets = ref<number[]>([])
const ruleGroupsLoading = ref(false)
const ruleGroupsError = ref("")
const selectionDetailsVisible = ref(false)
const compactViewport = window.matchMedia("(max-width: 920px)")
const isCompactViewport = ref(compactViewport.matches)
let studentLoadRequestId = 0
let studentsViewActive = true

function syncCompactViewport(): void {
    isCompactViewport.value = compactViewport.matches
    if (!compactViewport.matches) {
        selectionDetailsVisible.value = false
    }
}

function handleAgentActionSucceeded(event: CustomEvent<AgentActionSucceededDetail>): void {
    const scope = event.detail
    if (scope.userId !== cacheStore.profile?.id || scope.classId !== cacheStore.getActiveClassId()
        || scope.semesterId !== cacheStore.getActiveSemesterId()) return
    void loadStudentData()
}

onMounted(() => {
    compactViewport.addEventListener("change", syncCompactViewport)
    window.addEventListener(AGENT_ACTION_SUCCEEDED_EVENT, handleAgentActionSucceeded)
})
onBeforeUnmount(() => {
    clearPointsFeedback()
    compactViewport.removeEventListener("change", syncCompactViewport)
    window.removeEventListener(AGENT_ACTION_SUCCEEDED_EVENT, handleAgentActionSucceeded)
    studentsViewActive = false
    studentLoadRequestId += 1
})

const activeClassId = computed<number | null>(() => cacheStore.getActiveClassId())
const activeSemesterId = computed<number | null>(() => cacheStore.getActiveSemesterId())
const hasActiveClass = computed<boolean>(() => typeof activeClassId.value === "number")
const activeSemesterStatus = computed<number | null>(() => cacheStore.getActiveSemesterStatus())
const isArchivedSemester = computed<boolean>(() => hasActiveClass.value && activeSemesterStatus.value === 2)
const randomGroupStudents = computed(() => students.value.map(student => ({
    id: student.id ?? 0,
    name: student.name?.trim() || "未命名学生"
})))

/** 返回当前学生页的布局缓存值。 */
const layoutMode = computed<LayoutMode>({
    get: () => !supportsStudentGroups.value && cacheStore.getClassLayout() === 'group' ? 'card' : cacheStore.getClassLayout() ?? "card",
    set: (value) => { if (value !== 'group' || allowStudentGroups()) cacheStore.setClassLayout(value) }
})

/** 返回当前学生页的排序缓存值。 */
const sortBy = computed<StudentsSortOption>({
    get: () => cacheStore.getStudentsSort() ?? "points-desc",
    set: (value) => {
        scoreOrder.value = undefined
        cacheStore.setStudentsSort(value)
    }
})

const studentSortOptions: Array<{ value: StudentsSortOption, label: string }> = [
    { value: "points-desc", label: "积分从高到低" },
    { value: "points-asc", label: "积分从低到高" },
    { value: "name-asc", label: "姓名正序" },
    { value: "name-desc", label: "姓名倒序" },
    { value: "default", label: "默认顺序" }
]

/** 将后端性别枚举转换为前端展示性别。 */
function toUiGender(gender?: ApiGender): UiGender {
    if (gender === 2) {
        return "female"
    }

    if (gender === 1) {
        return "male"
    }

    return "unknown"
}

/** 返回指定学生的分组信息。 */
function getGroupInfo(student: StudentDTO): { groupId: number | null, groupName: string } {
    if (!supportsStudentGroups.value) return { groupId: null, groupName: '基础名单' }
    const studentId = typeof student.id === "number" ? student.id : 0

    for (const group of groups.value) {
        const memberExists = (group.students ?? []).some((item) => item.id === studentId)
        if (memberExists) {
            return {
                groupId: typeof group.id === "number" ? group.id : null,
                groupName: group.name?.trim() || "未命名分组"
            }
        }
    }

    const rawGroupId = typeof student.group_id === "number" ? student.group_id : null
    const matchedGroup = groups.value.find((item) => item.id === rawGroupId)
    if (matchedGroup) {
        return {
            groupId: rawGroupId,
            groupName: matchedGroup.name?.trim() || "未命名分组"
        }
    }

    return {
        groupId: null,
        groupName: "未分组"
    }
}

/** 返回学生姓名的首字展示。 */
function getStudentInitials(name?: string): string {
    const safeName = name?.trim() || "生"
    return safeName.slice(0, 1)
}

/** 返回学生姓名的拼音首字母串。 */
function getStudentPinyinInitials(name?: string): string {
    const safeName = name?.trim() || ""
    if (!safeName) {
        return ""
    }

    try {
        return pinyin(safeName, {
            pattern: "first",
            toneType: "none",
            type: "string"
        }).replace(/\s+/g, "").toLowerCase()
    } catch {
        return ""
    }
}

/** 返回学生的标签集合。 */
function getStudentTags(student: StudentDTO, groupName: string): string[] {
    const tags = new Set<string>()
    const availablePoints = typeof student.available_points === "number" ? student.available_points : 0
    const totalPoints = typeof student.total_points === "number" ? student.total_points : 0

    if (groupName === "未分组") {
        tags.add("待分组")
    }

    if (availablePoints >= 120) {
        tags.add("高积分")
    } else if (availablePoints >= 90) {
        tags.add("可兑换")
    } else {
        tags.add("待鼓励")
    }

    if (totalPoints >= 140) {
        tags.add("榜单领先")
    }

    return Array.from(tags)
}

/** 重建学生姓名与拼音的搜索索引表。 */
function rebuildStudentSearchIndexMap(): void {
    const nextSearchIndexMap = new Map<number, StudentSearchIndexItem>()

    students.value.forEach((student) => {
        const studentId = typeof student.id === "number" ? student.id : 0
        const studentName = student.name?.trim() || ""
        if (!studentId || !studentName) {
            return
        }

        const groupInfo = getGroupInfo(student)
        const tags = getStudentTags(student, groupInfo.groupName)
        nextSearchIndexMap.set(studentId, {
            nameLower: studentName.toLowerCase(),
            initialsLower: getStudentPinyinInitials(studentName),
            groupNameLower: groupInfo.groupName.toLowerCase(),
            tagsLower: tags.join(" ").toLowerCase()
        })
    })

    studentSearchIndexMap.value = nextSearchIndexMap
}

/** 判断指定学生是否匹配当前搜索关键字。 */
function matchesStudentKeyword(studentId: number, token: string): boolean {
    const normalizedToken = token.trim().toLowerCase()
    if (!normalizedToken) {
        return true
    }

    const searchIndex = studentSearchIndexMap.value.get(studentId)
    if (!searchIndex) {
        return false
    }

    return searchIndex.nameLower.includes(normalizedToken)
        || searchIndex.initialsLower.includes(normalizedToken)
        || searchIndex.groupNameLower.includes(normalizedToken)
        || searchIndex.tagsLower.includes(normalizedToken)
}

/** 将接口学生数据转换为页面卡片结构。 */
function createStudentCardItem(student: StudentDTO): StudentCardItem | null {
    const studentId = typeof student.id === "number" ? student.id : 0
    const studentName = student.name?.trim() || ""

    if (!studentId || !studentName) {
        return null
    }

    const groupInfo = getGroupInfo(student)
    return {
        id: studentId,
        name: studentName,
        gender: toUiGender(student.gender),
        availablePoints: typeof student.available_points === "number" ? student.available_points : 0,
        groupId: groupInfo.groupId,
        groupName: groupInfo.groupName,
        initials: getStudentInitials(studentName),
        tags: getStudentTags(student, groupInfo.groupName),
        totalPoints: typeof student.total_points === "number" ? student.total_points : 0
    }
}

/** 返回全部学生的卡片数据。 */
const studentCards = computed<StudentCardItem[]>(() => {
    return students.value
        .map((item) => createStudentCardItem(item))
        .filter((item): item is StudentCardItem => item !== null)
})

/** 返回当前分组筛选标签列表。 */
const groupChips = computed<GroupChipItem[]>(() => {
    if (!supportsStudentGroups.value) return []
    return groups.value
        .map((group) => {
            const groupId = typeof group.id === "number" ? group.id : 0
            const count = studentCards.value.filter((student) => student.groupId === groupId).length

            return {
                id: groupId,
                name: group.name?.trim() || "未命名分组",
                count
            }
        })
        .filter((item) => item.id > 0)
})

/** 返回当前筛选条件下需要展示的分组卡片列表。 */
const visibleGroupChips = computed<GroupChipItem[]>(() => {
    if (selectedGroupId.value === null) {
        return groupChips.value
    }

    return groupChips.value.filter((group) => group.id === selectedGroupId.value)
})

/** 返回筛选并排序后的学生列表。 */
const filteredStudents = computed<StudentCardItem[]>(() => {
    const normalizedKeyword = keyword.value.trim().toLowerCase()
    const keywordTokens = normalizedKeyword
        .split(/[，,]/)
        .map((item) => item.trim())
        .filter(Boolean)
    const useMultiNameSearch = keywordTokens.length > 1

    const filteredList = studentCards.value.filter((student) => {
        const matchGroup = selectedGroupId.value === null || student.groupId === selectedGroupId.value
        const matchKeyword = !normalizedKeyword
            || (useMultiNameSearch
                ? keywordTokens.some((token) => matchesStudentKeyword(student.id, token))
                : matchesStudentKeyword(student.id, normalizedKeyword))

        return matchGroup && matchKeyword
    })

    const sortedList = [...filteredList]

    if (sortBy.value === "name-asc") {
        sortedList.sort((left, right) => left.name.localeCompare(right.name, "zh-CN"))
        return sortedList
    }

    if (sortBy.value === "name-desc") {
        sortedList.sort((left, right) => right.name.localeCompare(left.name, "zh-CN"))
        return sortedList
    }

    const scoreForSort = (student: StudentCardItem) => scoreOrder.value?.get(student.id) ?? student.totalPoints
    if (sortBy.value === "points-asc") {
        sortedList.sort((left, right) => scoreForSort(left) - scoreForSort(right))
        return sortedList
    }

    if (sortBy.value === "default") {
        return sortedList
    }

    sortedList.sort((left, right) => scoreForSort(right) - scoreForSort(left))
    return sortedList
})

const hiddenSelectionCount = computed(() => {
    const visible = new Set(filteredStudents.value.map(student => student.id))
    return selectedStudentIds.value.filter(id => !visible.has(id)).length
})

/** 返回当前全部已选中的学生。 */
const selectedStudents = computed<StudentCardItem[]>(() => {
    const studentMap = new Map<number, StudentCardItem>()

    studentCards.value.forEach((student) => {
        studentMap.set(student.id, student)
    })

    return selectedStudentIds.value
        .map((studentId) => studentMap.get(studentId) ?? null)
        .filter((student): student is StudentCardItem => student !== null)
})

/** 返回当前学生映射表。 */
const studentCardMap = computed<Map<number, StudentCardItem>>(() => {
    return new Map(studentCards.value.map((student) => [student.id, student]))
})

/** 返回当前筛选结果是否已全部选中。 */
const isAllFilteredStudentsSelected = computed<boolean>(() => {
    if (filteredStudents.value.length === 0) {
        return false
    }

    const selectedIdSet = new Set(selectedStudentIds.value)
    return filteredStudents.value.every((student) => selectedIdSet.has(student.id))
})

/** 返回当前单个选中的学生。 */
const selectedStudent = computed<StudentCardItem | null>(() => {
    if (selectedStudents.value.length !== 1) {
        return null
    }

    return selectedStudents.value[0] ?? null
})

useAgentPage(() => selectedStudent.value ? { student: selectedStudent.value.id, label: selectedStudent.value.name } : undefined)

/** 返回右侧面板标题。 */
const selectedPanelTitle = computed<string>(() => {
    if (selectedStudents.value.length > 1) {
        return "已选学生"
    }

    return "当前学生详情"
})

/** 返回右侧面板状态标签文案。 */
const selectionStatusLabel = computed<string>(() => {
    if (hiddenSelectionCount.value) return `已选 ${selectedStudents.value.length} 人，含筛选外 ${hiddenSelectionCount.value} 人`
    if (selectedStudents.value.length > 1) {
        return `已选 ${selectedStudents.value.length} 人`
    }

    if (selectedStudent.value) {
        return selectedStudent.value.groupName
    }

    if (selectedGroupId.value === null) {
        return "全部学生"
    }

    return groupChips.value.find((group) => group.id === selectedGroupId.value)?.name ?? "当前分组"
})

/** 返回学生删除确认弹窗的提示文案。 */
const deleteStudentMessage = computed<string>(() => {
    const studentName = pendingDeleteStudent.value?.name?.trim() || "当前学生"
    return `确定删除学生「${studentName}」吗？`
})

/** 返回全部学生的旧版弹窗展示结构。 */
const uiAllStudents = computed<UiStudent[]>(() => {
    return studentCards.value.map((student) => ({
        id: student.id,
        name: student.name,
        gender: student.gender
    }))
})

/** 返回全部分组的旧版弹窗展示结构。 */
const uiGroups = computed<UiGroup[]>(() => {
    return groups.value
        .map((group) => {
            const groupId = typeof group.id === "number" ? group.id : 0
            const memberIds = (group.students ?? [])
                .map((student) => student.id ?? 0)
                .filter((studentId): studentId is number => studentId > 0)

            return {
                id: groupId,
                name: group.name?.trim() || "",
                memberIds
            }
        })
        .filter((group) => group.id > 0 && group.name)
})

/** 根据当前过滤结果同步多选状态。 */
function syncSelectedStudents(): void {
    const visibleStudentIds = new Set((multiSelectEnabled.value ? studentCards.value : filteredStudents.value).map((student) => student.id))
    selectedStudentIds.value = selectedStudentIds.value.filter((studentId) => visibleStudentIds.has(studentId))
}

/** 加载当前班级的学生与分组数据。 */
async function loadStudentData(): Promise<boolean> {
    studentsError.value = false
    const requestId = ++studentLoadRequestId
    const classId = activeClassId.value
    const semesterId = cacheStore.getActiveSemesterId()
    const userId = cacheStore.profile?.id
    const isCurrent = () => requestId === studentLoadRequestId && classId === activeClassId.value
        && semesterId === cacheStore.getActiveSemesterId() && userId === cacheStore.profile?.id && studentsViewActive
    if (!classId) {
        students.value = []
        groups.value = []
        selectedStudentIds.value = []
        studentSearchIndexMap.value = new Map()
        loading.value = false
        return false
    }

    loading.value = true
    try {
        const [studentList, groupList] = await Promise.all([
            studentManager.list(classId),
            supportsStudentGroups.value ? studentManager.listGroups(classId) : Promise.resolve([])
        ])

        if (!isCurrent()) return false

        scoreOrder.value = undefined
        students.value = studentList
        groups.value = groupList

        if (selectedGroupId.value !== null) {
            const groupExists = groupList.some((group) => group.id === selectedGroupId.value)
            if (!groupExists) {
                selectedGroupId.value = null
            }
        }

        rebuildStudentSearchIndexMap()
        syncSelectedStudents()
        return true
    } catch (error) {
        if (!isCurrent()) return false
        studentsError.value = true
        console.error("加载学生管理数据失败", error)
        ElMessage.error("加载学生管理数据失败")
        return false
    } finally {
        if (requestId === studentLoadRequestId) loading.value = false
    }
}

/** 确保积分规则组已加载。 */
async function ensureRuleGroupsLoaded(): Promise<void> {
    if (ruleGroups.value.length > 0 || ruleGroupsLoading.value) {
        return
    }

    ruleGroupsLoading.value = true
    ruleGroupsError.value = ""
    try {
        ruleGroups.value = await pointsManager.listRuleGroups()
    } catch (error) {
        console.error("加载积分规则失败", error)
        ruleGroups.value = []
        ruleGroupsError.value = "积分规则加载失败，请重试。"
    } finally {
        ruleGroupsLoading.value = false
    }
}

/** 返回积分操作目标的展示文案。 */
function getPointsTargetLabel(studentIds: number[]): string {
    const studentNames = studentIds
        .map((studentId) => studentCardMap.value.get(studentId)?.name?.trim() || "")
        .filter((studentName) => Boolean(studentName))

    if (studentNames.length === 0) {
        return "所选学生"
    }

    if (studentNames.length > 3) {
        return `${studentNames.slice(0, 3).join("、")} 等${studentNames.length}人`
    }

    return studentNames.join("、")
}

/** 打开积分规则选择弹窗。 */
async function openPointsSelector(studentIds: number[], tab: Exclude<PointsSelectorTab, "all">): Promise<void> {
    if (!allowWrite()) return
    if (pointsApplying.value || pendingScore.value || loading.value) {
        return
    }
    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持积分操作")
        return
    }

    if (!activeClassId.value) {
        ElMessage.warning("请先选择班级")
        return
    }

    const validStudentIds = studentIds.filter((studentId) => studentId > 0)
    if (validStudentIds.length === 0) {
        ElMessage.info("请先选择学生")
        return
    }

    selectorTargets.value = validStudentIds
    selectorTab.value = tab
    selectionDetailsVisible.value = false
    selectorVisible.value = true
    await ensureRuleGroupsLoaded()
}

/** 打开当前选中学生的积分操作。 */
async function openPointsSelectorForSelected(payload: { tab: Exclude<PointsSelectorTab, "all"> }): Promise<void> {
    await openPointsSelector(selectedStudentIds.value, payload.tab)
}

/** 定位到当前学生在列表中的位置。 */
async function handleLocateStudent(studentId: number): Promise<void> {
    if (studentId <= 0) {
        return
    }

    selectionDetailsVisible.value = false
    await nextTick()
    const targetElement = document.getElementById(`student-card-${studentId}`)
    if (!targetElement) {
        ElMessage.info("当前学生不在筛选结果中")
        return
    }

    targetElement.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        block: "center",
        inline: "nearest"
    })
}

/** 处理积分规则选择。 */
async function handleSelectRule(rule: { id: number, name: string, sign: "plus" | "minus", points: number }, count: number): Promise<void> {
    if (!allowWrite()) return
    if (!activeClassId.value || isArchivedSemester.value || selectorTargets.value.length === 0
        || pointsApplying.value || ruleGroupsLoading.value || ruleGroupsError.value) {
        return
    }

    const targets = [...selectorTargets.value]
    const done = await score(targets, rule, count, getPointsTargetLabel(targets))
    if (done || pendingScore.value) selectorVisible.value = false
    if (done) {
        ElMessage.success(`已为 ${targets.length} 名学生${targets.length > 1 ? "各" : ""}${rule.sign === "plus" ? "加" : "减"} ${Math.abs(rule.points) * count} 分`)
    }
}

/** 处理学生卡片选中。 */
function handleSelectStudent(studentId: number): void {
    if (!multiSelectEnabled.value) {
        if (selectedStudentIds.value[0] === studentId && selectedStudentIds.value.length === 1) {
            selectedStudentIds.value = []
            return
        }

        selectedStudentIds.value = [studentId]
        return
    }

    if (selectedStudentIds.value.includes(studentId)) {
        selectedStudentIds.value = selectedStudentIds.value.filter((id) => id !== studentId)
        return
    }

    selectedStudentIds.value = [...selectedStudentIds.value, studentId]
}

/** 切换指定分组内全部学生的选中状态，并保留其他分组的选择。 */
function handleToggleGroupSelection(studentIds: number[]): void {
    const validStudentIds = Array.from(new Set(
        studentIds.filter((studentId) => studentCardMap.value.has(studentId))
    ))
    if (validStudentIds.length === 0) {
        return
    }

    const selectedIdSet = new Set(selectedStudentIds.value)
    const isGroupSelected = validStudentIds.every((studentId) => selectedIdSet.has(studentId))

    multiSelectEnabled.value = true
    if (isGroupSelected) {
        const groupIdSet = new Set(validStudentIds)
        selectedStudentIds.value = selectedStudentIds.value.filter((studentId) => !groupIdSet.has(studentId))
        return
    }

    selectedStudentIds.value = [
        ...selectedStudentIds.value,
        ...validStudentIds.filter((studentId) => !selectedIdSet.has(studentId))
    ]
}

/** 从已选列表中移除指定学生。 */
function handleRemoveSelectedStudent(studentId: number): void {
    selectedStudentIds.value = selectedStudentIds.value.filter((id) => id !== studentId)
}

/** 清空当前已选中的学生列表。 */
function handleClearSelectedStudents(): void {
    selectedStudentIds.value = []
}

/** 切换当前是否启用多选模式。 */
function toggleMultiSelectEnabled(): void {
    multiSelectEnabled.value = !multiSelectEnabled.value
    if (!multiSelectEnabled.value) {
        selectedStudentIds.value = []
    }
}

/** 切换当前筛选结果的全选状态。 */
function toggleSelectAllStudents(): void {
    handleToggleGroupSelection(filteredStudents.value.map(student => student.id))
}

/** 处理分组筛选切换。 */
function handleSelectGroup(groupId: number | null): void {
    if (groupId !== null && !allowStudentGroups()) return
    selectedGroupId.value = groupId
    syncSelectedStudents()
}

/** 打开新增学生弹窗并设置默认模式。 */
function openAddStudentDialog(mode: StudentAddMode): void {
    if (!(mode === "single" ? allowPrepare() : allowImportExport())) return
    addStudentDialogMode.value = mode
    addStudentDialogVisible.value = true
}

/** 打开分组管理弹窗。 */
function openGroupManageDialog(): void {
    if (!allowStudentGroups()) return
    groupManageVisible.value = true
}

/** 打开分组导入弹窗。 */
function openGroupImportDialog(): void {
    if (!allowManageGroups() || !allowImportExport()) return
    groupImportVisible.value = true
}

/** 预览全班随机分组，提交时由后端一次性替换。 */
function openRandomGroupDialog(): void {
    if (!allowWrite() || !allowManageGroups()) return
    if (!activeClassId.value || isArchivedSemester.value || loading.value || randomGroupingSaving.value) return
    if (!students.value.length) {
        ElMessage.info("请先添加学生")
        return
    }
    groupManageVisible.value = false
    randomGroupingError.value = ""
    randomGroupVisible.value = true
}

async function handleApplyRandomGroups(randomGroups: ApplyRandomGroupsReq["groups"]): Promise<void> {
    if (!allowWrite() || !allowManageGroups()) return
    const classId = activeClassId.value
    const semesterId = cacheStore.getActiveSemesterId()
    const userId = cacheStore.profile?.id
    if (!classId || isArchivedSemester.value || loading.value || randomGroupingSaving.value) return
    const contextIsCurrent = () => studentsViewActive && classId === activeClassId.value
        && semesterId === cacheStore.getActiveSemesterId() && userId === cacheStore.profile?.id
        && !isArchivedSemester.value && supportsStudentGroups.value
    randomGroupingSaving.value = true
    randomGroupingError.value = ""
    try {
        const savedGroups = await studentManager.applyRandomGroups({ class_id: classId, groups: randomGroups })
        if (!contextIsCurrent()) return
        studentLoadRequestId += 1
        loading.value = false
        groups.value = savedGroups
        const groupByStudentId = new Map(savedGroups.flatMap(group => (group.students ?? [])
            .map(student => [student.id, group.id] as const)))
        students.value = students.value.map(student => ({ ...student, group_id: groupByStudentId.get(student.id) }))
        selectedGroupId.value = null
        selectedStudentIds.value = []
        rebuildStudentSearchIndexMap()
        cacheStore.bumpDataVersion()
        randomGroupVisible.value = false
        ElMessage.success(`已替换为 ${savedGroups.length} 个随机分组`)
    } catch (error) {
        if (!contextIsCurrent()) return
        randomGroupingError.value = error instanceof ApiRequestError
            ? error.message : "保存结果未获确认，请刷新页面核对分组后再操作"
    } finally {
        randomGroupingSaving.value = false
    }
}

/** 打开当前学生的独立成长报告。 */
function openGrowthReport(student: StudentCardItem): void {
    if (!allowGrowthReports() || !activeClassId.value || !activeSemesterId.value || loading.value) return
    reportPeriod.value = undefined
    reportId.value = undefined
    reportStudent.value = student
}

/** 打开编辑学生弹窗。 */
function openEdit(student: StudentCardItem): void {
    if (!allowWrite()) return
    editingStudent.value = {
        id: student.id,
        name: student.name,
        gender: student.gender
    }
    editStudentVisible.value = true
}

/** 打开删除学生确认弹窗。 */
function requestRemoveStudent(student: StudentCardItem): void {
    if (!allowWrite()) return
    pendingDeleteStudent.value = student
    deleteStudentDialogVisible.value = true
}

/** 确认删除当前待删除学生。 */
async function confirmRemoveStudent(): Promise<void> {
    if (!allowWrite()) return
    if (!pendingDeleteStudent.value) {
        return
    }

    try {
        await studentManager.delete(pendingDeleteStudent.value.id)
        ElMessage.success("已删除学生")
        deleteStudentDialogVisible.value = false
        pendingDeleteStudent.value = null
        await loadStudentData()
    } catch (error) {
        console.error("删除学生失败", error)
        ElMessage.error("删除学生失败")
    }
}

/** 处理单个新增学生。 */
async function handleAddSingle(payload: { name: string, gender: ApiGender }): Promise<void> {
    if (!allowPrepare()) return
    if (!activeClassId.value) {
        ElMessage.error("请先选择班级")
        return
    }

    await studentManager.create(activeClassId.value, payload.name, payload.gender)
    ElMessage.success("已添加学生")
    await loadStudentData()
}

/** 处理批量新增学生。 */
async function handleAddBatch(payload: { students: CreateStudentReq[] }): Promise<void> {
    if (!allowImportExport()) return
    if (!activeClassId.value) {
        ElMessage.error("请先选择班级")
        return
    }

    await studentManager.createBatch(activeClassId.value, payload.students)
    ElMessage.success("已批量添加学生")
    await loadStudentData()
}

/** 处理 Excel 导入学生。 */
async function handleAddExcel(payload: { students: CreateStudentReq[] }): Promise<void> {
    await handleAddBatch(payload)
}

/** 处理保存学生编辑。 */
async function handleSaveStudentEdit(payload: { id: number, name: string, gender: ApiGender }): Promise<void> {
    if (!allowWrite()) return
    await studentManager.update(payload.id, payload.name, payload.gender)
    editStudentVisible.value = false
    editingStudent.value = null
    ElMessage.success("已保存学生信息")
    await loadStudentData()
}

/** 处理创建学生分组。 */
async function handleCreateGroup(payload: { name: string }): Promise<void> {
    if (!allowManageGroups()) return
    if (!activeClassId.value) {
        return
    }

    await studentManager.createGroup(activeClassId.value, payload.name)
    ElMessage.success("已创建分组")
    await loadStudentData()
}

/** 处理删除学生分组。 */
async function handleDeleteGroup(payload: { groupId: number }): Promise<void> {
    if (!allowWrite() || !allowManageGroups()) return
    await studentManager.deleteGroup(payload.groupId)
    ElMessage.success("已删除分组")
    await loadStudentData()
}

/** 将分组成员变更应用到接口层。 */
async function applyGroupMembers(groupId: number, targetMemberIds: number[]): Promise<boolean> {
    if (!allowManageGroups()) return false
    if (!activeClassId.value) {
        return false
    }

    const currentStudents = await studentManager.list(activeClassId.value, groupId)
    const currentIds = (currentStudents ?? [])
        .map((student) => student.id ?? 0)
        .filter((studentId): studentId is number => studentId > 0)
    const currentSet = new Set(currentIds)
    const targetSet = new Set(targetMemberIds.filter((studentId) => studentId > 0))
    const addIds: number[] = []
    const removeIds: number[] = []

    targetSet.forEach((studentId) => {
        if (!currentSet.has(studentId)) {
            addIds.push(studentId)
        }
    })

    currentSet.forEach((studentId) => {
        if (!targetSet.has(studentId)) {
            removeIds.push(studentId)
        }
    })

    if (addIds.length > 0) {
        if (!allowManageGroups()) return false
        await studentManager.addStudentsToGroup(groupId, addIds)
    }

    if (removeIds.length > 0) {
        if (!allowManageGroups()) return false
        await studentManager.removeStudentsFromGroup(groupId, removeIds)
    }
    return true
}

/** 处理保存分组成员。 */
async function handleSaveGroupMembers(payload: { groupId: number, memberIds: number[] }): Promise<void> {
    if (!allowManageGroups() || !await applyGroupMembers(payload.groupId, payload.memberIds)) return
    ElMessage.success("已保存分组成员")
    await loadStudentData()
}

/** 处理 Excel 分组导入确认。 */
async function handleConfirmGroupImport(payload: { groups: Array<{ groupName: string, memberNames: string[] }> }): Promise<void> {
    if (!allowManageGroups() || !allowImportExport()) return
    if (!activeClassId.value) {
        return
    }

    const nameToId = new Map<string, number>()
    uiAllStudents.value.forEach((student) => {
        nameToId.set(student.name, student.id)
    })

    for (const group of payload.groups) {
        if (!allowManageGroups() || !allowImportExport()) return
        const memberIds = group.memberNames
            .map((name) => nameToId.get(name) ?? 0)
            .filter((studentId) => studentId > 0)

        if (memberIds.length === 0) {
            continue
        }

        const existingGroup = uiGroups.value.find((item) => item.name === group.groupName)
        if (existingGroup) {
            if (!await applyGroupMembers(existingGroup.id, memberIds)) return
            continue
        }

        const createdGroup = await studentManager.createGroup(activeClassId.value, group.groupName)
        if (createdGroup?.id) {
            if (!allowManageGroups() || !allowImportExport()) return
            await studentManager.addStudentsToGroup(createdGroup.id, memberIds)
        }
    }

    ElMessage.success("分组导入完成")
    await loadStudentData()
}

watch([activeClassId, () => cacheStore.getActiveSemesterId(), () => cacheStore.profile?.id], async () => {
    ruleGroups.value = []
    ruleGroupsError.value = ""
    clearPointsFeedback()
    reportStudent.value = null
    portfolioVisible.value = classReportsVisible.value = false
    students.value = []
    groups.value = []
    randomGroupVisible.value = false
    selectorVisible.value = false
    selectionDetailsVisible.value = false
    selectorTargets.value = []
    selectedStudentIds.value = []
    keyword.value = ""
    selectedGroupId.value = null
    await loadStudentData()
}, { immediate: true })

watch([() => route?.query.student, loading], ([id, busy]) => {
    if (!busy && id && studentCardMap.value.has(Number(id))) {
        keyword.value = ""
        selectedGroupId.value = null
        selectedStudentIds.value = [Number(id)]
        selectionDetailsVisible.value = isCompactViewport.value
        if (!isCompactViewport.value) void handleLocateStudent(Number(id))
    }
})

watch(canViewGrowthReports, allowed => {
    if (!allowed) {
        reportStudent.value = null
        classReportsVisible.value = false
    }
})

watch(supportsStudentGroups, async supported => {
    groupManageVisible.value = false
    groupImportVisible.value = false
    randomGroupVisible.value = false
    selectedGroupId.value = null
    if (!supported) groups.value = []
    await loadStudentData()
})

watch(isArchivedSemester, () => {
    randomGroupVisible.value = false
    selectorVisible.value = false
    selectorTargets.value = []
})

watch(selectedStudentIds, (ids) => {
    if (!ids.length) selectionDetailsVisible.value = false
})

watch(filteredStudents, () => {
    syncSelectedStudents()
}, { immediate: true })
</script>

<style scoped>
.students-view {
    display: grid;
    gap: 18px;
}

.students-view :deep(.page-header__actions a) { text-decoration: none; }

.students-manage-button svg,
.students-view-switch svg,
.students-mobile-actions svg {
    width: 17px;
    height: 17px;
    flex-shrink: 0;
}

.control-panel {
    min-width: 0;
    display: grid;
    gap: 12px;
}

.control-toolbar {
    display: flex;
    align-items: center;
    gap: 10px;
}

.search-box {
    position: relative;
    min-width: 0;
    flex: 0 1 420px;
}

.search-hint {
    margin-right: auto;
    color: var(--ta-text-tertiary);
    font-size: 12px;
}

.search-box__icon {
    position: absolute;
    left: 12px;
    top: 50%;
    width: 17px;
    height: 17px;
    color: var(--ta-text-secondary);
    transform: translateY(-50%);
    pointer-events: none;
}

.search-box__input {
    width: 100%;
    min-height: 40px;
    padding: 0 12px 0 38px;
    border: 1px solid var(--ta-line-strong);
    border-radius: var(--ta-radius-small);
    color: var(--ta-text);
    background: var(--ta-surface-solid);
    font-size: 13px;
    -webkit-appearance: none;
}

.search-box__input::placeholder {
    color: var(--ta-text-secondary);
}

.students-manage-button,
.students-filter-button,
.students-view-switch button,
.students-selection-summary,
.students-points-button {
    min-height: 36px;
    padding: 0 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    border: 0;
    border-radius: var(--ta-radius-small);
    color: var(--ta-text-secondary);
    background: transparent;
    font-size: 13px;
    cursor: pointer;
    white-space: nowrap;
    transition: background-color 140ms ease, color 140ms ease, transform 100ms ease;
}

.students-manage-button {
    min-height: 40px;
    border: 1px solid var(--ta-line-strong);
    background: var(--ta-surface-solid);
}

.students-manage-button:disabled,
.students-points-button:disabled {
    opacity: 0.42;
    cursor: not-allowed;
}

.group-filter {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
}

.students-filter-button[aria-pressed="true"] {
    color: var(--ta-blue);
    background: var(--ta-blue-soft);
}

.students-filter-button span {
    font-size: 12px;
    font-variant-numeric: tabular-nums;
}

.students-view-switch {
    padding: 3px;
    display: inline-flex;
    gap: 2px;
    border-radius: var(--ta-radius-small);
    border: 1px solid var(--ta-line);
    background: var(--ta-surface-solid);
}

.students-view-switch button {
    min-width: 34px;
    min-height: 30px;
    padding: 0 9px;
    border-radius: 7px;
}

.students-view-switch button[aria-pressed="true"] {
    color: var(--ta-blue);
    background: var(--ta-blue-soft);
    box-shadow: none;
}

.students-sort {
    width: 152px;
    min-width: 0;
}

.students-sort :deep(.el-select__wrapper) {
    min-height: 36px;
    padding: 0 12px;
    border-radius: var(--ta-radius-small);
    color: var(--ta-text-secondary);
    background: transparent;
    box-shadow: none !important;
    font-size: 13px;
}

.students-sort :deep(.el-select__wrapper.is-focused) {
    box-shadow: 0 0 0 3px var(--ta-blue-soft), inset 0 0 0 1px var(--ta-blue) !important;
}

.students-sort :deep(.el-select__caret) {
    color: var(--ta-blue);
}

:global(.students-sort-menu.el-popper) {
    padding: 5px;
    border: 1px solid var(--ta-line);
    border-radius: 13px;
    background: var(--ta-surface-solid);
    box-shadow: var(--ta-shadow-2);
}

:global(.students-sort-menu .el-select-dropdown__list) {
    padding: 0;
}

:global(.students-sort-menu .el-select-dropdown__item) {
    min-height: 38px;
    margin: 2px 0;
    padding: 0 12px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 18px;
    border-radius: 8px;
    color: var(--ta-text-secondary);
    font-size: 13px;
}

:global(.students-sort-menu .el-select-dropdown__item.is-selected),
:global(.students-sort-menu .el-select-dropdown__item.is-hovering) {
    color: var(--ta-blue);
    background: var(--ta-blue-soft);
}

:global(.students-sort-menu .el-select-dropdown__item svg) {
    width: 15px;
    height: 15px;
    flex-shrink: 0;
}

.students-view__notice {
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

.students-view__notice-icon {
    width: 18px;
    height: 18px;
    flex: 0 0 auto;
}

.students-layout {
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 280px;
    gap: 24px;
    align-items: start;
}

.student-panel,
.side-column {
    min-width: 0;
}

.side-column {
    display: grid;
    gap: 12px;
    position: sticky;
    top: 84px;
}

.student-start {
    background: var(--ta-surface-solid);
    border: 1px solid var(--ta-line);
    border-radius: var(--ta-radius-large);
    padding: 48px 18px;
    text-align: center;
}
.student-start > svg { width: 38px; height: 38px; color: var(--ta-blue); }
.student-start h2 { margin: 8px 0; font-size: 20px; }
.student-start p { margin: 8px 0 20px; font-size: 14px; color: var(--ta-text-secondary); }
.student-start > div { display: flex; justify-content: center; gap: 8px; flex-wrap: wrap; }
.students-mobile-actions {
    flex-wrap: wrap;
    position: fixed;
    left: 10px;
    right: 10px;
    bottom: calc(84px + env(safe-area-inset-bottom));
    z-index: 69;
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 64px;
    padding: 8px 12px;
    border: 1px solid var(--ta-line);
    border-radius: 15px;
    background: var(--ta-surface-solid);
    box-shadow: var(--ta-shadow-1);
}

.students-selection-summary small { display: block; color: var(--ta-orange); }
.students-selection-summary {
    min-width: 0;
    margin-right: auto;
    padding-left: 0;
    color: var(--ta-blue);
}

.students-points-button {
    border: 1px solid var(--ta-line-strong);
    color: var(--ta-red);
    background: var(--ta-surface-solid);
}

.students-points-button.is-plus {
    border-color: var(--ta-blue);
    color: var(--ta-surface-solid);
    background: var(--ta-blue);
}

.students-mobile-actions button {
    min-height: 44px;
}

.students-manage-button:not(:disabled):active,
.students-filter-button:active,
.students-view-switch button:active,
.students-mobile-actions button:not(:disabled):active {
    transform: scale(0.97);
}

@media (max-width: 920px) {
    .students-layout {
        grid-template-columns: 1fr;
    }

    .students-view {
        padding-bottom: 136px;
    }

    .search-box {
        flex: 1;
    }

    .search-hint {
        display: none;
    }

    .search-box__input,
    .students-manage-button,
    .students-filter-button,
    .students-view-switch button,
    .students-sort :deep(.el-select__wrapper) {
        min-height: 44px;
    }

    :global(.students-sort-menu .el-select-dropdown__item) {
        min-height: 44px;
    }

    .students-view-switch button {
        min-width: 44px;
    }

    .search-box__input {
        font-size: 16px;
    }
}

@media (max-width: 660px) {
    .students-view { gap: 10px; min-width: 0; grid-template-columns: minmax(0, 1fr); }
    .students-view :deep(.page-header__actions) { display: grid; grid-template-columns: repeat(auto-fit,minmax(84px,1fr)); width: 100%; gap: 5px; }
    .students-view :deep(.page-header__actions > *) { min-width: 0; padding-inline: 4px; font-size: 13px; }
    .students-view :deep(.page-header__actions svg) { display: none; }
    .students-view :deep(.page-header__copy p) { display: none; }
    .group-filter { flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; }
    .students-filter-button { flex: none; }
    .control-panel { min-width: 0; gap: 6px; }
    .students-mobile-actions { padding: 7px; gap: 5px; }
    .students-mobile-actions button { padding-inline: 7px; }
    .students-selection-summary { font-size: 13px; white-space: normal; }
}
@media (prefers-reduced-motion: reduce) {
    .students-manage-button,
    .students-filter-button,
    .students-view-switch button,
    .students-mobile-actions button {
        transition: none;
        transform: none !important;
    }
}
</style>
