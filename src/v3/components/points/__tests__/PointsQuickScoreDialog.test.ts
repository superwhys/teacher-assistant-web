import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, nextTick, reactive, ssrContextKey, type App } from 'vue'
import PointsQuickScoreDialog from '../PointsQuickScoreDialog.vue'

const api = vi.hoisted(() => ({ list: vi.fn(), applyRuleBatch: vi.fn(), changed: vi.fn(), close: vi.fn() }))
const session = reactive({ canWrite: true })
const cache = reactive({
    profile: { id: 'teacher' }, status: 1, classId: 7,
    getActiveClassId() { return this.classId },
    semesterId: 70,
    getActiveSemesterId() { return this.semesterId },
    getActiveSemesterStatus() { return this.status },
})
vi.mock('@/api/points', () => ({ pointsApi: api }))
vi.mock('@/managers/student', () => ({ studentManager: api }))
vi.mock('@/stores/cacheStore', () => ({ useCacheStore: () => cache }))
vi.mock('@/stores/sessionStore', () => ({ useSessionStore: () => session }))
vi.mock('element-plus', () => ({ ElMessage: { success: vi.fn() } }))
vi.mock('@/v3/components/AppDialogShell.vue', () => ({ default: { render: () => null } }))

const renderer = createRenderer<object, object>({
    patchProp: () => {}, insert: () => {}, remove: () => {}, createElement: () => ({}),
    createText: () => ({}), createComment: () => ({}), setText: () => {}, setElementText: () => {},
    parentNode: () => null, nextSibling: () => null,
})
let app: App
interface Dialog {
    selectedIds: number[]
    students: { id: number; name: string }[]
    ruleId?: number
    canSubmit: boolean
    submit(): Promise<void>
}

async function mount(initialStudentId?: number, open = true) {
    app = renderer.createApp({ ...PointsQuickScoreDialog, render: () => null }, {
        modelValue: open, classId: 7, semesterId: 70, initialStudentId,
        rulesLoading: false, rulesError: '', ruleGroups: [{ id: 8, name: '课堂', rules: [
            { id: 1, name: '朗读', points: 2, points_type: 1 },
            { id: 2, name: '未订正', points: 3, points_type: 2 },
            { id: 3, name: '停用', points: 5, points_type: 1, disabled: true },
        ] }],
        onChanged: api.changed, 'onUpdate:modelValue': api.close,
    })
    app.provide(ssrContextKey, { modules: new Set() })
    const vm = app.mount({})
    await nextTick()
    return (vm.$ as unknown as { setupState: Dialog }).setupState
}

beforeEach(() => {
    vi.resetAllMocks()
    session.canWrite = true
    cache.status = 1
    cache.classId = 7
    cache.semesterId = 70
    api.list.mockResolvedValue([{ id: 11, name: '小明' }, { id: 15, name: '小明' }])
    api.applyRuleBatch.mockResolvedValue({ data: { operation_id: 19, wallets: [] } })
})
afterEach(() => app.unmount())

describe('积分中心快速评分', () => {
    it('未打开时不请求学生名单', async () => {
        await mount(undefined, false)
        expect(api.list).not.toHaveBeenCalled()
    })

    it('按记录中的学生编号预选，同名学生分别显示，确认前不写入', async () => {
        const dialog = await mount(15)
        expect(dialog.selectedIds).toEqual([15])
        expect(dialog.students[0]?.name).not.toBe(dialog.students[1]?.name)
        expect(dialog.canSubmit).toBe(false)
        dialog.ruleId = 3
        await dialog.submit()
        expect(api.applyRuleBatch).not.toHaveBeenCalled()
        dialog.ruleId = 1
        expect(dialog.canSubmit).toBe(true)
        await dialog.submit()
        expect(api.applyRuleBatch).toHaveBeenCalledWith(expect.objectContaining({
            student_ids: [15], rule_id: 1, expected_points: 2, class_id: 7, semester_id: 70,
        }))
        expect(api.changed).toHaveBeenCalledOnce()
        expect(api.close).toHaveBeenCalledWith(false)
    })

    it('离班学生不会被预选，多人扣分超时后重试同一请求，只刷新一次', async () => {
        const dialog = await mount(99)
        expect(dialog.selectedIds).toEqual([])
        dialog.selectedIds = [11, 15]
        dialog.ruleId = 2
        api.applyRuleBatch.mockRejectedValueOnce(new Error('timeout'))
        await dialog.submit()
        expect(api.changed).not.toHaveBeenCalled()
        expect(api.close).not.toHaveBeenCalled()
        expect(dialog.canSubmit).toBe(false)
        await dialog.submit()
        expect(api.applyRuleBatch.mock.calls[0]).toEqual(api.applyRuleBatch.mock.calls[1])
        expect(api.applyRuleBatch).toHaveBeenCalledWith(expect.objectContaining({
            student_ids: [11, 15], count: 1, rule_id: 2, expected_points: -3, client_request_id: expect.any(String),
        }))
        expect(api.changed).toHaveBeenCalledOnce()
    })

    it.each(['归档', '只读', '切换班级', '切换学期'])('%s后不提交旧名单', async reason => {
        const dialog = await mount(11)
        dialog.ruleId = 1
        if (reason === '归档') cache.status = 2
        if (reason === '只读') session.canWrite = false
        if (reason === '切换班级') cache.classId = 8
        if (reason === '切换学期') cache.semesterId = 71
        await dialog.submit()
        expect(api.applyRuleBatch).not.toHaveBeenCalled()
    })
})
