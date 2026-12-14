<script setup lang="ts">
import { requestId as newRequestId } from '@/utils/requestId'
import { ref, computed, watch, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { useRouter } from 'vue-router'

import { useCacheStore } from '@/stores/cacheStore'
import { studentManager } from '@/managers/student'
import { pointsManager } from '@/managers/points'

import type { ApiGender, Student, StudentDTO, StudentGroupDTO } from '@/types/student'
import type { RankingTimeRange, StudentRankingItem, RuleGroup } from '@/types/points'

import PointsRankingPanel from '@/components/points/PointsRankingPanel.vue'
import PointsStudentList, { type UiPointsStudent } from '@/components/points/PointsStudentList.vue'
import PointsBottomActions, { type SortOption } from '@/components/points/PointsBottomActions.vue'
import PointsRuleSelectorDialog from '@/components/points/PointsRuleSelectorDialog.vue'
import PointsHeaderActionsPanel from '@/components/points/PointsHeaderActionsPanel.vue'

defineOptions({ name: 'PointsView' })

const router = useRouter()
const cacheStore = useCacheStore()

const students = ref<StudentDTO[]>([])
const groups = ref<StudentGroupDTO[]>([])
const ruleGroups = ref<RuleGroup[]>([])
const classRankingItems = ref<StudentRankingItem[]>([])

const activeClassId = computed<number | null>(() => cacheStore.getActiveClassId())
const activeClassName = computed(() => cacheStore.getActiveClassName() ?? '')
const activeSemesterIsLatest = computed(() => cacheStore.getActiveSemesterIsLatest())
const activeClassIdStr = computed<string | null>(() => activeClassId.value ? String(activeClassId.value) : null)
const isArchivedSemester = computed(() => !!activeClassId.value && activeSemesterIsLatest.value === false)

function toUiGender(gender?: ApiGender): UiPointsStudent['gender'] {
    if (gender === 2) return 'female'
    if (gender === 1) return 'male'
    return 'unknown'
}

function toRankingGender(gender?: ApiGender): Student['gender'] {
    const g = toUiGender(gender)
    return g === 'female' ? 'female' : 'male'
}

const uiStudents = computed<UiPointsStudent[]>(() => {
    return (students.value ?? [])
        .map(s => ({
            id: s.id ?? 0,
            name: s.name ?? '',
            gender: toUiGender(s.gender),
        }))
        .filter(s => s.id > 0 && !!s.name)
})

const classStudentsForRanking = computed<StudentDTO[]>(() => {
    const byId = new Map<number, StudentDTO>()

    function addStudent(dto: StudentDTO) {
        const id = dto.id ?? 0
        const name = (dto.name ?? '').trim()
        if (!id || !name) return
        if (!byId.has(id)) byId.set(id, dto)
    }

    for (const g of groups.value ?? []) {
        for (const s of g.students ?? []) addStudent(s)
    }
    for (const s of students.value ?? []) addStudent(s)

    return Array.from(byId.values())
})

const rankingPanelStudents = computed<Student[]>(() => {
    return classStudentsForRanking.value.map(s => ({
        studentName: s.name ?? '',
        gender: toRankingGender(s.gender),
    })).filter(s => !!s.studentName)
})

const studentIdNameMap = computed<Record<number, string>>(() => {
    const map: Record<number, string> = {}
    for (const s of classStudentsForRanking.value) {
        const id = s.id ?? 0
        const name = (s.name ?? '').trim()
        if (!id || !name) continue
        map[id] = name
    }
    return map
})

const groupOptions = computed(() => {
    return (groups.value ?? [])
        .map(g => ({
            id: g.id ?? 0,
            name: g.name ?? '',
            memberCount: (g.students ?? []).length,
            memberIds: (g.students ?? []).map(s => s.id ?? 0).filter(id => id > 0),
        }))
        .filter(g => g.id > 0 && !!g.name)
})

function toNumber(v: unknown, fallback = 0): number {
    const n = typeof v === 'number' ? v : Number(v)
    return Number.isFinite(n) ? n : fallback
}

const activeRankingTab = ref<'total' | 'item'>(cacheStore.getPointsRankingTab())
const rankingTimeRange = ref<RankingTimeRange>(cacheStore.getPointsRankingTimeRange())

watch(activeRankingTab, (val) => {
    cacheStore.setPointsRankingTab(val)
})

watch(rankingTimeRange, (val) => {
    cacheStore.setPointsRankingTimeRange(val)
})

const rulesFlat = computed(() => {
    const flat: Array<{ id: number; name: string; sign: 'plus' | 'minus'; points: number }> = []
    for (const g of ruleGroups.value ?? []) {
        for (const r of g.rules ?? []) {
            const id = toNumber(r.id, 0)
            const name = (r.name ?? '').trim()
            if (!id || !name) continue
            const points = toNumber(r.points, 0)
            const t = toNumber(r.points_type, 0)
            const sign = t === 2 ? 'minus' : (t === 1 ? 'plus' : (points < 0 ? 'minus' : 'plus'))
            flat.push({ id, name, sign, points })
        }
    }
    return flat
})

const totalPointsById = computed<Record<number, number>>(() => {
    const map: Record<number, number> = {}
    for (const s of students.value ?? []) {
        const id = s.id ?? 0
        if (!id) continue
        map[id] = toNumber(s.total_points, 0)
    }
    return map
})

const availablePointsById = computed<Record<number, number>>(() => {
    const map: Record<number, number> = {}
    for (const s of students.value ?? []) {
        const id = s.id ?? 0
        if (!id) continue
        map[id] = toNumber(s.available_points, 0)
    }
    return map
})

const classTotalPointsById = computed<Record<number, number>>(() => {
    const map: Record<number, number> = {}
    for (const s of classStudentsForRanking.value ?? []) {
        const id = s.id ?? 0
        if (!id) continue
        map[id] = toNumber(s.total_points, 0)
    }
    return map
})

const rankingPointsMapByName = computed<Record<string, number>>(() => {
    const map: Record<string, number> = {}
    if ((classRankingItems.value ?? []).length > 0) {
        for (const it of classRankingItems.value ?? []) {
            const sid = toNumber(it.student_id, 0)
            const name = studentIdNameMap.value[sid] ?? ''
            if (!name) continue
            map[name] = toNumber(it.score, 0)
        }
        return map
    }

    // 后端排行榜未接入前兜底：使用学生列表返回的 total_points
    for (const s of classStudentsForRanking.value) {
        const name = (s.name ?? '').trim()
        const id = s.id ?? 0
        if (!id || !name) continue
        map[name] = classTotalPointsById.value[id] ?? 0
    }
    return map
})

const selectedGroupId = ref<number | null>(null)
const keyword = ref('')
const sortBy = ref<SortOption>('default')
const layoutMode = ref<'card' | 'list'>('card')

const listLoading = ref(false)
const minListLoadingMs = 200
let listLoadingSeq = 0

function cancelListLoading() {
    listLoadingSeq += 1
    listLoading.value = false
}

async function withListLoading<T>(fn: () => Promise<T>): Promise<T> {
    const seq = ++listLoadingSeq
    const startedAt = Date.now()
    listLoading.value = true
    try {
        return await fn()
    } finally {
        if (seq === listLoadingSeq) {
            const elapsed = Date.now() - startedAt
            const remain = minListLoadingMs - elapsed
            if (remain > 0) {
                await new Promise<void>(resolve => window.setTimeout(resolve, remain))
            }
            if (seq === listLoadingSeq) listLoading.value = false
        }
    }
}

function loadSavedSelectedGroupId(classId: number): { exists: boolean; groupId: number | null } {
    return cacheStore.getPointsSelectedGroupId(classId)
}

function persistSelectedGroupId(classId: number, groupId: number | null) {
    cacheStore.setPointsSelectedGroupId(classId, groupId)
}

onMounted(async () => {
    const valid: SortOption[] = ['default', 'name-asc', 'name-desc', 'available-asc', 'available-desc', 'total-asc', 'total-desc']
    const savedSort = cacheStore.getPointsSortBy()
    if ((valid as string[]).includes(savedSort)) sortBy.value = savedSort as SortOption
    const savedLayout = cacheStore.getPointsLayoutMode()
    if (savedLayout === 'card' || savedLayout === 'list') layoutMode.value = savedLayout

    await refreshBase()
    if (activeRankingTab.value === 'item') {
        await ensureRuleGroupsLoaded()
    }
})

watch(sortBy, (val) => {
    cacheStore.setPointsSortBy(val)
})

watch(layoutMode, (val) => {
    cacheStore.setPointsLayoutMode(val)
})

watch(activeClassId, async () => {
    cancelListLoading()
    keyword.value = ''
    selectedIds.value = []
    ruleGroups.value = []
    classRankingItems.value = []
    await refreshBase()
    if (activeRankingTab.value === 'item') {
        await ensureRuleGroupsLoaded()
    }
})

watch(rankingTimeRange, async () => {
    await loadRanking()
})

watch(activeRankingTab, async (tab) => {
    if (tab === 'item') {
        await ensureRuleGroupsLoaded()
        return
    }
    await loadRanking()
})

let lastStudentsReqId = 0
async function loadStudentsForCurrentGroup() {
    if (!activeClassId.value) {
        students.value = []
        return
    }
    const reqId = ++lastStudentsReqId
    try {
        const clsId = activeClassId.value
        const groupId = selectedGroupId.value ?? undefined
        const list = await studentManager.list(clsId, groupId)
        if (reqId !== lastStudentsReqId) return
        students.value = list
    } catch (err) {
        console.error(err)
        if (reqId !== lastStudentsReqId) return
        students.value = []
    }
}

async function onSelectedGroupChange(groupId: number | null) {
    if (!activeClassId.value) {
        selectedGroupId.value = groupId
        selectedIds.value = []
        students.value = []
        return
    }
    selectedGroupId.value = groupId
    persistSelectedGroupId(activeClassId.value!, groupId)
    selectedIds.value = []
    await withListLoading(async () => {
        await loadStudentsForCurrentGroup()
    })
}

async function refreshBase() {
    if (!activeClassId.value) {
        cancelListLoading()
        students.value = []
        groups.value = []
        classRankingItems.value = []
        return
    }

    await withListLoading(async () => {
        try {
            const clsId = activeClassId.value!
            groups.value = await studentManager.listGroups(clsId)

            const saved = loadSavedSelectedGroupId(clsId)
            const availableGroupIds = new Set(groupOptions.value.map(g => g.id))
            const nextGroupId = saved.exists
                ? (saved.groupId ? (availableGroupIds.has(saved.groupId) ? saved.groupId : (groupOptions.value[0]?.id ?? null)) : null)
                : (groupOptions.value[0]?.id ?? null)

            selectedGroupId.value = nextGroupId
            persistSelectedGroupId(clsId, nextGroupId)

            await Promise.all([
                loadStudentsForCurrentGroup(),
                loadRanking(),
            ])
        } catch (err) {
            console.error(err)
        }
    })
}

async function loadRanking() {
    if (!activeClassId.value) {
        classRankingItems.value = []
        return
    }
    try {
        const resp = await pointsManager.getClassRanking({
            class_id: activeClassId.value,
            time_range: rankingTimeRange.value,
            limit: 10,
        })
        classRankingItems.value = resp.items ?? []
    } catch (err) {
        console.error(err)
        classRankingItems.value = []
    }
}

const ruleGroupsLoading = ref(false)
async function ensureRuleGroupsLoaded() {
    if (ruleGroups.value.length > 0) return
    if (ruleGroupsLoading.value) return
    ruleGroupsLoading.value = true
    try {
        ruleGroups.value = await pointsManager.listRuleGroups()
    } catch (err) {
        console.error(err)
        ruleGroups.value = []
    } finally {
        ruleGroupsLoading.value = false
    }
}

async function refreshRuleGroups() {
    ruleGroups.value = []
    await ensureRuleGroupsLoaded()
}

async function onRuleGroupsChanged(groups?: RuleGroup[]) {
    if (Array.isArray(groups) && groups.length > 0) {
        ruleGroups.value = groups
        return
    }
    await refreshRuleGroups()
}

const filteredStudents = computed<UiPointsStudent[]>(() => {
    let list = uiStudents.value

    const kw = keyword.value.trim().toLowerCase()
    if (kw) {
        list = list.filter(s => s.name.toLowerCase().includes(kw))
    }

    const sort = sortBy.value
    if (sort === 'default') return list

    const sorted = [...list]
    if (sort === 'name-asc') {
        sorted.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    } else if (sort === 'name-desc') {
        sorted.sort((a, b) => b.name.localeCompare(a.name, 'zh-CN'))
    } else if (sort === 'available-asc') {
        sorted.sort((a, b) => (availablePointsById.value[a.id] ?? 0) - (availablePointsById.value[b.id] ?? 0))
    } else if (sort === 'available-desc') {
        sorted.sort((a, b) => (availablePointsById.value[b.id] ?? 0) - (availablePointsById.value[a.id] ?? 0))
    } else if (sort === 'total-asc') {
        sorted.sort((a, b) => (totalPointsById.value[a.id] ?? 0) - (totalPointsById.value[b.id] ?? 0))
    } else if (sort === 'total-desc') {
        sorted.sort((a, b) => (totalPointsById.value[b.id] ?? 0) - (totalPointsById.value[a.id] ?? 0))
    }
    return sorted
})

const selectedIds = ref<number[]>([])
const pointsApplying = ref(false)

function clearSelection() {
    selectedIds.value = []
}

type SelectorTab = 'all' | 'plus' | 'minus'
const selectorVisible = ref(false)
const selectorTab = ref<SelectorTab>('plus')
const selectorTargets = ref<number[]>([])

async function openSelectorForStudents(studentIds: number[], tab: SelectorTab) {
    if (pointsApplying.value) return
    await ensureRuleGroupsLoaded()
    selectorTargets.value = studentIds
    selectorTab.value = tab
    selectorVisible.value = true
}

async function openSelectorForAll(tab: SelectorTab) {
    if (isArchivedSemester.value) {
        ElMessage.warning('归档学期无法查看积分余额也不支持操作')
        return
    }
    const ids = selectedIds.value.length > 0 ? selectedIds.value : filteredStudents.value.map(s => s.id)
    if (!activeClassId.value || ids.length === 0) {
        ElMessage.info('没有可操作的学生')
        return
    }
    await openSelectorForStudents(ids, tab)
}

async function refreshStudentsAndRanking() {
    if (!activeClassId.value) return
    await withListLoading(async () => {
        await loadStudentsForCurrentGroup()
        await loadRanking()
    })
}

async function onSelectRule(rule: { id: number; name: string; sign: 'plus' | 'minus'; points: number }) {
    if (isArchivedSemester.value) {
        ElMessage.warning('归档学期无法查看积分余额也不支持操作')
        return
    }
    if (!activeClassId.value) return
    const ids = selectorTargets.value.filter(id => id > 0)
    if (ids.length === 0) return
    if (pointsApplying.value) return

    pointsApplying.value = true
    try {
        await pointsManager.applyRuleBatch({ class_id: activeClassId.value, semester_id: cacheStore.getActiveSemesterId() ?? 0,
            rule_id: rule.id, student_ids: ids, expected_points: rule.sign === 'plus' ? rule.points : -rule.points,
            count: 1, client_request_id: newRequestId() })
        await refreshStudentsAndRanking()
        selectorVisible.value = false
        const target = ids.length > 3
            ? `${ids.slice(0, 3).map(id => studentIdNameMap.value[id]).filter(Boolean).join('、')} 等${ids.length}人`
            : ids.map(id => studentIdNameMap.value[id]).filter(Boolean).join('、')
        ElMessage.success(`已对「${target}」${rule.sign === 'plus' ? '加' : '减'}${Math.abs(rule.points)} 分（${rule.name}）`)
        if (selectedIds.value.length > 0) clearSelection()
    } catch {
    } finally {
        pointsApplying.value = false
    }
}

async function undoOnce() {
    if (isArchivedSemester.value) {
        ElMessage.warning('归档学期无法查看积分余额也不支持操作')
        return
    }
    if (!activeClassId.value) return
    const resp = await pointsManager.listApplyRecords({
        class_id: activeClassId.value,
        limit: 1,
        offset: 0,
    })
    const latestId = toNumber(resp.items?.[0]?.id, 0)
    if (!latestId) {
        ElMessage.info('没有可撤回的操作')
        return
    }
    try {
        await pointsManager.undoApply(latestId)
        await refreshStudentsAndRanking()
        ElMessage.success('已撤回最近一次操作')
    } catch {
    }
}

function openHistory(studentName: string) {
    router.push({ path: '/points/history', query: { q: studentName } })
}
</script>

<template>
    <div class="points-page">
        <PointsRankingPanel
            :students="rankingPanelStudents"
            :class-id="activeClassId"
            :total-points-map="rankingPointsMapByName"
            :rules="rulesFlat"
            :student-id-name-map="studentIdNameMap"
            v-model:time-range="rankingTimeRange"
            v-model:active-tab="activeRankingTab"
        >
            <div
                class="students-list-wrap"
                v-loading="listLoading"
                element-loading-text="加载中..."
                element-loading-background="rgba(255, 255, 255, 0.65)"
            >
                <div v-if="isArchivedSemester" class="archived-semester-tip">
                    <i-ep-warning-filled class="archived-semester-icon" />
                    <div class="archived-semester-title">当前为归档学期</div>
                    <div class="archived-semester-text">归档学期无法查看积分余额也不支持操作</div>
                </div>
                <PointsStudentList
                    v-else
                    :active="!!activeClassId"
                    :class-name="activeClassName"
                    :students="filteredStudents"
                    :layout-mode="layoutMode"
                    :selected-ids="selectedIds"
                    :available-points-map="availablePointsById"
                    :total-points-map="totalPointsById"
                    @update:layout-mode="layoutMode = $event"
                    @update:selected-ids="selectedIds = $event"
                    @open-apply="openSelectorForStudents($event.studentIds, $event.tab)"
                    @open-history="openHistory($event.studentName)"
                >
                    <template #header-actions>
                        <PointsHeaderActionsPanel
                            :active-class-id="activeClassIdStr"
                            :active-class-name="activeClassName"
                            @changed="onRuleGroupsChanged"
                        />
                    </template>
                </PointsStudentList>
            </div>
        </PointsRankingPanel>

        <PointsBottomActions
            :active-class-id="isArchivedSemester ? null : activeClassId"
            :groups="groupOptions.map(g => ({ id: g.id, name: g.name, memberCount: g.memberCount }))"
            :selected-group-id="selectedGroupId"
            :sort-by="sortBy"
            :keyword="keyword"
            :selected-count="selectedIds.length"
            :can-undo="!!activeClassId && !isArchivedSemester"
            :has-students="!isArchivedSemester && filteredStudents.length > 0"
            @update:selected-group-id="onSelectedGroupChange($event)"
            @update:sort-by="sortBy = $event"
            @update:keyword="keyword = $event"
            @open-apply-all="openSelectorForAll($event.tab)"
            @clear-selection="clearSelection"
            @undo-once="undoOnce"
        />

        <PointsRuleSelectorDialog
            v-model="selectorVisible"
            v-model:tab="selectorTab"
            :groups="ruleGroups"
            :loading="pointsApplying"
            @select="onSelectRule"
        />
    </div>
</template>

<style scoped>
.points-page {
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    padding: 0;
}

.students-list-wrap {
    position: relative;
    flex: 1;
    min-height: 40vh;
    min-width: 0;
}

.archived-semester-tip {
    height: 100%;
    min-height: 320px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    border: 1px dashed #f3d19e;
    border-radius: 14px;
    background: #fffaf2;
    color: #8a4b07;
    text-align: center;
    padding: 24px 16px;
}

.archived-semester-icon {
    font-size: 28px;
}

.archived-semester-title {
    font-size: 18px;
    font-weight: 700;
    color: #d46b08;
}

.archived-semester-text {
    font-size: 14px;
    line-height: 1.6;
}
</style>
