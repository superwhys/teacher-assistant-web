import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, nextTick, reactive, ssrContextKey, type App } from 'vue'
import StudentsView from '../StudentsView.vue'
import { ApiRequestError } from '@/types/api'
import type { ApplyRandomGroupsReq, StudentDTO, StudentGroupDTO } from '@/types/student'
import { notifyAgentActionSucceeded } from '@/utils/agentEvents'

const mocks = vi.hoisted(() => ({
    list: vi.fn(),
    listGroups: vi.fn(),
    applyRandomGroups: vi.fn(),
    create: vi.fn(), createBatch: vi.fn(), createGroup: vi.fn(), update: vi.fn(), delete: vi.fn(), deleteGroup: vi.fn(),
    addMembers: vi.fn(), removeMembers: vi.fn(), warning: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    applyRuleBatch: vi.fn(), undoBatch: vi.fn(),
    bumpDataVersion: vi.fn(),
    cache: {} as {
        classId: number
        semesterId: number
        getActiveClassId: () => number
        getActiveSemesterId: () => number
        getActiveSemesterStatus: () => number
        getClassLayout: () => string
        getStudentsSort: () => string
        profile: { id: string }
        bumpDataVersion: () => void
    },
}))

vi.mock('@/managers/student', () => ({ studentManager: {
    list: mocks.list, listGroups: mocks.listGroups, applyRandomGroups: mocks.applyRandomGroups,
    create: mocks.create, createBatch: mocks.createBatch, createGroup: mocks.createGroup,
    update: mocks.update, delete: mocks.delete, deleteGroup: mocks.deleteGroup,
    addStudentsToGroup: mocks.addMembers, removeStudentsFromGroup: mocks.removeMembers,
} }))
vi.mock('@/managers/points', () => ({ pointsManager: { applyRuleBatch: mocks.applyRuleBatch, undoBatch: mocks.undoBatch } }))
const businessSession = reactive({ canAccess: () => true, canWrite: true, canPrepare: true, canImportExport: true,
    supportsStudentGroups: true, canManageGroups: true, canViewGrowthReports: true, groupingDisabledReason: '学生分组仅限 Pro 版，普通版提供基础学生名单。',
    entitlementMessage: '试用已到期，仅可查看' })
vi.mock('@/stores/sessionStore', () => ({ useSessionStore: () => businessSession }))
vi.mock('@/stores/cacheStore', () => ({ useCacheStore: () => mocks.cache }))
vi.mock('element-plus', () => ({ ElMessage: {
    success: mocks.success, error: mocks.error, info: vi.fn(), warning: mocks.warning,
} }))
vi.mock('element-plus/es', () => ({ ElMessage: { success: mocks.success, error: mocks.error, info: vi.fn(), warning: mocks.warning } }))
vi.mock('element-plus/es/components/base/style/css', () => ({}))
vi.mock('element-plus/es/components/dropdown/style/css', () => ({}))
vi.mock('element-plus/es/components/dropdown-menu/style/css', () => ({}))
vi.mock('element-plus/es/components/dropdown-item/style/css', () => ({}))
vi.mock('element-plus/es/components/select/style/css', () => ({}))
vi.mock('element-plus/es/components/option/style/css', () => ({}))
vi.mock('@/v3/components/AppDialogShell.vue', () => ({ default: { render: () => null } }))
vi.mock('@/v3/components/students/StudentsAddDialog.vue', () => ({ default: { render: () => null } }))
vi.mock('@/v3/components/students/StudentsConfirmDialog.vue', () => ({ default: { render: () => null } }))
vi.mock('@/v3/components/students/StudentsEditDialog.vue', () => ({ default: { render: () => null } }))
vi.mock('@/v3/components/students/StudentGrowthReportDialog.vue', () => ({ default: { render: () => null } }))
vi.mock('@/v3/components/students/StudentsGroupImportDialog.vue', () => ({ default: { render: () => null } }))
vi.mock('@/v3/components/students/StudentsGroupManageDialog.vue', () => ({ default: { render: () => null } }))
vi.mock('@/v3/components/students/StudentsListPanel.vue', () => ({ default: { render: () => null } }))
vi.mock('@/v3/components/students/StudentsPointsRuleDialog.vue', () => ({ default: { render: () => null } }))
vi.mock('@/v3/components/students/StudentsRandomGroupDialog.vue', () => ({ default: { render: () => null } }))
vi.mock('@/v3/components/students/StudentsSelectionPanel.vue', () => ({ default: { render: () => null } }))

interface StudentsState {
    keyword: string
    selectedStudentIds: number[]
    multiSelectEnabled: boolean
    hiddenSelectionCount: number
    toggleSelectAllStudents(): void
    retryScore(): Promise<void>
    undoScore(): Promise<void>
    reportStudent: { id: number, name: string } | null
    openGrowthReport: (student: { id: number, name: string }) => void
    pointsFeedback: { studentIds: number[], sign: 'plus' | 'minus' } | null
    loading: boolean
    students: StudentDTO[]
    filteredStudents: { id: number; totalPoints: number }[]
    groups: StudentGroupDTO[]
    randomGroupVisible: boolean
    groupManageVisible: boolean
    groupImportVisible: boolean
    randomGroupingSaving: boolean
    randomGroupingError: string
    pointsApplying: boolean
    selectorVisible: boolean
    selectorTargets: number[]
    handleSelectRule: (rule: { id: number, name: string, sign: 'plus' | 'minus', points: number }, count: number) => Promise<void>
    loadStudentData: () => Promise<void>
    handleAddSingle: (payload: { name: string, gender: 1 }) => Promise<void>
    handleAddBatch: (payload: { students: { name: string, gender: 1 }[] }) => Promise<void>
    handleCreateGroup: (payload: { name: string }) => Promise<void>
    handleSaveGroupMembers: (payload: { groupId: number, memberIds: number[] }) => Promise<void>
    handleConfirmGroupImport: (payload: { groups: { groupName: string, memberNames: string[] }[] }) => Promise<void>
    handleSaveStudentEdit: (payload: { id: number, name: string, gender: 1 }) => Promise<void>
    handleDeleteGroup: (payload: { groupId: number }) => Promise<void>
    openRandomGroupDialog: () => void
    openGroupManageDialog: () => void
    openGroupImportDialog: () => void
    handleApplyRandomGroups: (groups: ApplyRandomGroupsReq['groups']) => Promise<void>
}

// Run the actual setup, watchers and request orchestration without rendering child dialogs.
const renderer = createRenderer<object, object>({
    patchProp: () => {}, insert: () => {}, remove: () => {},
    createElement: () => ({}), createText: () => ({}), createComment: () => ({}),
    setText: () => {}, setElementText: () => {}, parentNode: () => null, nextSibling: () => null,
})

let app: App | undefined
const initialStudents: StudentDTO[] = [{ id: 1, name: '甲', group_id: 10 }, { id: 2, name: '乙', group_id: 10 }]
const initialGroups: StudentGroupDTO[] = [{ id: 10, name: '原分组', students: initialStudents }]
const preview: ApplyRandomGroupsReq['groups'] = [{ name: '第一组', student_ids: [2, 1] }]
const savedGroups: StudentGroupDTO[] = [{ id: 20, name: '第一组', students: [{ id: 2, name: '乙' }, { id: 1, name: '甲' }] }]

function deferred<T>() {
    let resolve!: (value: T) => void
    let reject!: (error: Error) => void
    const promise = new Promise<T>((finish, fail) => { resolve = finish; reject = fail })
    return { promise, resolve, reject }
}

async function mountStudents(): Promise<StudentsState> {
    app = renderer.createApp({ ...StudentsView, render: () => null })
    app.provide(ssrContextKey, { modules: new Set() })
    const vm = app.mount({})
    await Promise.resolve()
    await nextTick()
    const state = (vm.$ as unknown as { setupState: StudentsState }).setupState
    expect(state.loading).toBe(false)
    state.openRandomGroupDialog()
    return state
}

beforeEach(() => {
    Object.assign(businessSession, { canWrite: true, canPrepare: true, canImportExport: true, supportsStudentGroups: true, canManageGroups: true, canViewGrowthReports: true })
    vi.resetAllMocks()
    const events = new EventTarget()
    vi.stubGlobal('window', {
        addEventListener: events.addEventListener.bind(events),
        removeEventListener: events.removeEventListener.bind(events),
        dispatchEvent: events.dispatchEvent.bind(events),
        matchMedia: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }),
    })
    mocks.cache = reactive({
        classId: 7,
        getActiveClassId() { return this.classId },
        semesterId: 70,
        getActiveSemesterId() { return this.semesterId },
        getActiveSemesterStatus: () => 1,
        getClassLayout: () => 'card',
        getStudentsSort: () => 'default',
        profile: { id: 'teacher' },
        bumpDataVersion: mocks.bumpDataVersion,
    })
    mocks.applyRuleBatch.mockResolvedValue({ operation_id: 34, wallets: [{ student_id: 1, available_points: 9, total_points: 15 }] })
    mocks.list.mockResolvedValue(initialStudents)
    mocks.listGroups.mockResolvedValue(initialGroups)
    mocks.applyRandomGroups.mockResolvedValue(savedGroups)
})

afterEach(() => {
    app?.unmount()
    app = undefined
    vi.unstubAllGlobals()
})

describe('StudentsView random grouping', () => {
    it('refuses report events without Pro access and clears an open report when access is revoked', async () => {
        const state = await mountStudents()
        businessSession.canViewGrowthReports = false
        state.openGrowthReport({ id: 1, name: '甲' })
        expect(state.reportStudent).toBeNull()
        businessSession.canViewGrowthReports = true
        state.openGrowthReport({ id: 1, name: '甲' })
        expect(state.reportStudent).toEqual({ id: 1, name: '甲' })
        businessSession.canViewGrowthReports = false
        await nextTick()
        expect(state.reportStudent).toBeNull()
    })

    it('opens reports without changing student selection and clears the target on semester changes', async () => {
        const state = await mountStudents()
        state.openGrowthReport({ id: 1, name: '甲' })
        expect(state.reportStudent).toEqual({ id: 1, name: '甲' })
        mocks.cache.semesterId = 71
        await nextTick()
        expect(state.reportStudent).toBeNull()
    })
    it('refreshes only the matching agent action scope and removes its listener on unmount', async () => {
        await mountStudents()
        mocks.list.mockClear()
        const scope = { userId: 'teacher', classId: 7, semesterId: 70, kind: 'points' as const }
        notifyAgentActionSucceeded({ ...scope, userId: 'other' })
        notifyAgentActionSucceeded({ ...scope, classId: 8 })
        notifyAgentActionSucceeded({ ...scope, semesterId: 71 })
        expect(mocks.list).not.toHaveBeenCalled()
        notifyAgentActionSucceeded(scope)
        expect(mocks.list).toHaveBeenCalledTimes(1)
        await nextTick()
        app?.unmount()
        app = undefined
        notifyAgentActionSucceeded(scope)
        expect(mocks.list).toHaveBeenCalledTimes(1)
        expect(mocks.bumpDataVersion).not.toHaveBeenCalled()
    })

    it('releases loading when saving replaces an in-flight refresh and ignores the stale response', async () => {
        const state = await mountStudents()
        const saving = deferred<StudentGroupDTO[]>()
        const oldStudents = deferred<StudentDTO[]>()
        const oldGroups = deferred<StudentGroupDTO[]>()
        mocks.applyRandomGroups.mockReturnValueOnce(saving.promise)
        const pendingSave = state.handleApplyRandomGroups(preview)
        mocks.list.mockReturnValueOnce(oldStudents.promise)
        mocks.listGroups.mockReturnValueOnce(oldGroups.promise)
        const pendingRefresh = state.loadStudentData()
        expect(state.loading).toBe(true)

        saving.resolve(savedGroups)
        await pendingSave
        oldStudents.resolve(initialStudents)
        oldGroups.resolve(initialGroups)
        await pendingRefresh

        expect(mocks.applyRandomGroups).toHaveBeenCalledWith({ class_id: 7, groups: preview })
        expect(state.groups).toEqual(savedGroups)
        expect(state.students.map(student => student.group_id)).toEqual([20, 20])
        expect(state.randomGroupingSaving).toBe(false)
        expect(state.randomGroupVisible).toBe(false)
        expect(state.loading).toBe(false)
    })

    it('keeps the dialog and original groups after a save failure so the preview can be retried', async () => {
        const state = await mountStudents()
        mocks.applyRandomGroups.mockRejectedValueOnce(new ApiRequestError('名单已变化'))

        await state.handleApplyRandomGroups(preview)

        expect(state.groups).toEqual(initialGroups)
        expect(state.students).toEqual(initialStudents)
        expect(state.randomGroupVisible).toBe(true)
        expect(state.randomGroupingSaving).toBe(false)
        expect(state.randomGroupingError).toBe('名单已变化')
        expect(mocks.success).not.toHaveBeenCalled()
        expect(mocks.bumpDataVersion).not.toHaveBeenCalled()
    })

    it('ignores a late save response after switching classes', async () => {
        const state = await mountStudents()
        const saving = deferred<StudentGroupDTO[]>()
        mocks.applyRandomGroups.mockReturnValueOnce(saving.promise)
        const pendingSave = state.handleApplyRandomGroups(preview)
        const otherStudents: StudentDTO[] = [{ id: 3, name: '丙', group_id: 30 }]
        const otherGroups: StudentGroupDTO[] = [{ id: 30, name: '另一班分组', students: otherStudents }]
        mocks.list.mockResolvedValue(otherStudents)
        mocks.listGroups.mockResolvedValue(otherGroups)
        mocks.cache.classId = 8
        await nextTick()
        await Promise.resolve()
        await nextTick()

        saving.resolve(savedGroups)
        await pendingSave

        expect(state.groups).toEqual(otherGroups)
        expect(state.students).toEqual(otherStudents)
        expect(state.randomGroupVisible).toBe(false)
        expect(state.randomGroupingSaving).toBe(false)
        expect(mocks.success).not.toHaveBeenCalled()
        expect(mocks.bumpDataVersion).not.toHaveBeenCalled()
    })
})


describe('StudentsView commercial access', () => {
    it('denies common grouping even when its dialogs were opened before the downgrade, while preserving daily student and points writes', async () => {
        const state = await mountStudents()
        expect(state.randomGroupVisible).toBe(true)
        Object.assign(businessSession, { canWrite: true, canPrepare: true, canImportExport: false,
            supportsStudentGroups: false, canManageGroups: false })
        await nextTick()
        await Promise.resolve()
        state.openGroupManageDialog()
        state.openGroupImportDialog()
        state.openRandomGroupDialog()
        expect(state.groupManageVisible).toBe(false)
        expect(state.groupImportVisible).toBe(false)
        expect(state.randomGroupVisible).toBe(false)
        await state.handleCreateGroup({ name: '禁用分组' })
        await state.handleDeleteGroup({ groupId: 10 })
        await state.handleSaveGroupMembers({ groupId: 10, memberIds: [1] })
        await state.handleApplyRandomGroups(preview)
        await state.handleConfirmGroupImport({ groups: [{ groupName: '导入组', memberNames: ['甲'] }] })
        expect(mocks.createGroup).not.toHaveBeenCalled()
        expect(mocks.deleteGroup).not.toHaveBeenCalled()
        expect(mocks.addMembers).not.toHaveBeenCalled()
        expect(mocks.removeMembers).not.toHaveBeenCalled()
        expect(mocks.applyRandomGroups).not.toHaveBeenCalled()
        await state.handleAddSingle({ name: '丙', gender: 1 })
        await state.handleSaveStudentEdit({ id: 1, name: '甲修改', gender: 1 })
        state.selectorTargets = [1, 2]
        await state.handleSelectRule({ id: 3, name: '课堂发言', sign: 'plus', points: 2 }, 1)
        expect(mocks.create).toHaveBeenCalledWith(7, '丙', 1)
        expect(mocks.update).toHaveBeenCalled()
        expect(mocks.applyRuleBatch).toHaveBeenCalledWith(expect.objectContaining({class_id:7, semester_id:70, rule_id:3, student_ids:[1,2], count:1}))
    })

    it('rechecks grouping access after member lookup before changing membership', async () => {
        const state = await mountStudents()
        const members = deferred<StudentDTO[]>()
        mocks.list.mockReturnValueOnce(members.promise)
        const saving = state.handleSaveGroupMembers({ groupId: 10, memberIds: [3] })
        Object.assign(businessSession, { supportsStudentGroups: false, canManageGroups: false, canImportExport: false })
        members.resolve(initialStudents)
        await saving
        expect(mocks.addMembers).not.toHaveBeenCalled()
        expect(mocks.removeMembers).not.toHaveBeenCalled()
        expect(mocks.success).not.toHaveBeenCalled()
    })

    it('allows preparation additions and member maintenance, but rejects batch/import/edit/delete before trial starts', async () => {
        const state = await mountStudents()
        Object.assign(businessSession, { canWrite: false, canPrepare: true, canImportExport: false, canManageGroups: true })
        await state.handleAddSingle({ name: '丙', gender: 1 })
        await state.handleCreateGroup({ name: '新分组' })
        await state.handleSaveGroupMembers({ groupId: 10, memberIds: [1] })
        expect(mocks.create).toHaveBeenCalledWith(7, '丙', 1)
        expect(mocks.createGroup).toHaveBeenCalledWith(7, '新分组')
        expect(mocks.removeMembers).toHaveBeenCalledWith(10, [2])
        mocks.createGroup.mockClear()

        await state.handleAddBatch({ students: [{ name: '丁', gender: 1 }] })
        await state.handleConfirmGroupImport({ groups: [{ groupName: '导入分组', memberNames: ['甲'] }] })
        await state.handleSaveStudentEdit({ id: 1, name: '修改姓名', gender: 1 })
        await state.handleDeleteGroup({ groupId: 10 })
        await state.handleApplyRandomGroups(preview)
        expect(mocks.createBatch).not.toHaveBeenCalled()
        expect(mocks.createGroup).not.toHaveBeenCalled()
        expect(mocks.update).not.toHaveBeenCalled()
        expect(mocks.deleteGroup).not.toHaveBeenCalled()
        expect(mocks.applyRandomGroups).not.toHaveBeenCalled()
    })

    it('rechecks expired access at submission even when its dialog opened while active', async () => {
        const state = await mountStudents()
        expect(state.randomGroupVisible).toBe(true)
        Object.assign(businessSession, { canWrite: false, canPrepare: false, canImportExport: false, canManageGroups: false })
        await state.handleApplyRandomGroups(preview)
        await state.handleAddSingle({ name: '丙', gender: 1 })
        await state.handleCreateGroup({ name: '新分组' })
        await state.handleSaveGroupMembers({ groupId: 10, memberIds: [] })
        expect(mocks.applyRandomGroups).not.toHaveBeenCalled()
        expect(mocks.create).not.toHaveBeenCalled()
        expect(mocks.createGroup).not.toHaveBeenCalled()
        expect(mocks.addMembers).not.toHaveBeenCalled()
        expect(mocks.removeMembers).not.toHaveBeenCalled()
        expect(mocks.warning).toHaveBeenCalledWith(businessSession.entitlementMessage)
    })
})

describe('StudentsView repeat points application', () => {
    const rule = { id: 3, name: '课堂发言', sign: 'plus' as const, points: 2 }

    it('sends one scoped request with the expected score and patches balances in place', async () => {
        const state = await mountStudents()
        state.selectorTargets = [1]
        state.selectorVisible = true
        await state.handleSelectRule(rule, 3)
        expect(mocks.applyRuleBatch).toHaveBeenCalledExactlyOnceWith({class_id:7, semester_id:70, rule_id:3, student_ids:[1], count:3, expected_points:2, client_request_id:expect.any(String)})
        expect(state.students[0]?.available_points).toBe(9)
        expect(mocks.list).toHaveBeenCalledOnce()
        expect(mocks.success).toHaveBeenCalledWith('已为 1 名学生加 6 分')
        expect(state.pointsFeedback).toEqual({ studentIds: [1], sign: 'plus', delta: 6 })
        expect(state.selectorVisible).toBe(false)
        expect(state.pointsApplying).toBe(false)
    })

    it('keeps card positions stable after a score changes the order until an explicit refresh', async () => {
        mocks.cache.getStudentsSort = () => 'points-desc'
        mocks.list.mockResolvedValueOnce([{id: 1, name: '甲', total_points: 9}, {id: 2, name: '乙', total_points: 10}])
        const state = await mountStudents()
        expect(state.filteredStudents.map(item => item.id)).toEqual([2, 1])
        state.selectorTargets = [1]
        state.selectorVisible = true
        await state.handleSelectRule(rule, 3)
        expect(state.filteredStudents.map(item => item.totalPoints)).toEqual([10, 15])
        mocks.list.mockResolvedValueOnce(state.students)
        await state.loadStudentData()
        expect(state.filteredStudents.map(item => item.id)).toEqual([1, 2])
    })

    it('blocks duplicate submissions and keeps the dialog open on failure', async () => {
        const state = await mountStudents()
        state.selectorTargets = [1]
        state.selectorVisible = true
        const applying = deferred<void>()
        mocks.applyRuleBatch.mockReturnValueOnce(applying.promise)
        const pending = state.handleSelectRule(rule, 3)
        await state.handleSelectRule(rule, 3)
        expect(mocks.applyRuleBatch).toHaveBeenCalledOnce()
        expect(state.pointsApplying).toBe(true)
        applying.reject(new ApiRequestError('积分不足', 400))
        await pending
        expect(state.selectorVisible).toBe(true)
        expect(state.pointsApplying).toBe(false)
        expect(mocks.success).not.toHaveBeenCalled()
        expect(mocks.error).not.toHaveBeenCalled()
    })

    it('preserves offscreen selections and only toggles the filtered set', async () => {
        const state = await mountStudents()
        state.multiSelectEnabled = true
        state.selectedStudentIds = [1, 2]
        state.keyword = '甲'
        await nextTick()
        expect(state.selectedStudentIds).toEqual([1, 2])
        expect(state.hiddenSelectionCount).toBe(1)
        state.toggleSelectAllStudents()
        expect(state.selectedStudentIds).toEqual([2])
        state.keyword = ''
        await nextTick()
        expect(state.hiddenSelectionCount).toBe(0)
    })

    it('retries the same timed-out intent and undoes only its receipt', async () => {
        const state = await mountStudents()
        state.selectorTargets = [1]
        mocks.applyRuleBatch.mockRejectedValueOnce(new TypeError('offline'))
        await state.handleSelectRule(rule, 3)
        expect(mocks.success).not.toHaveBeenCalled()
        await state.retryScore()
        expect(mocks.applyRuleBatch.mock.calls[1]).toEqual(mocks.applyRuleBatch.mock.calls[0])
        mocks.undoBatch.mockResolvedValue({ operation_id: 34, wallets: [{ student_id: 1, available_points: 3, total_points: 9 }] })
        await state.undoScore()
        expect(mocks.undoBatch).toHaveBeenCalledExactlyOnceWith(34, 7, 70)
        expect(state.students[0]?.available_points).toBe(3)
    })

    it('does not show feedback from an operation completed in another class', async () => {
        const state = await mountStudents()
        state.selectorTargets = [1, 2]
        state.selectorVisible = true
        const applying = deferred<void>()
        mocks.applyRuleBatch.mockReturnValueOnce(applying.promise)
        const pending = state.handleSelectRule(rule, 1)
        mocks.cache.classId = 8
        await nextTick()
        applying.resolve()
        await pending
        expect(mocks.success).not.toHaveBeenCalled()
        expect(state.pointsFeedback).toBeNull()
    })

    it('ignores a late student refresh after changing semester in the same class', async () => {
        const state = await mountStudents()
        const old = deferred<StudentDTO[]>()
        mocks.list.mockReturnValueOnce(old.promise)
        const pending = state.loadStudentData()
        mocks.cache.semesterId = 71
        await nextTick()
        await vi.waitFor(() => expect(state.loading).toBe(false))
        old.resolve([{ id: 1, name: '旧学期积分', available_points: 999 }])
        await pending
        expect(state.students[0]?.name).toBe('甲')
    })
})
