import { afterEach, describe, expect, it, vi } from 'vitest'
import { createRenderer, nextTick, ssrContextKey, type App } from 'vue'
import GrowthReportComparison from '../GrowthReportComparison.vue'

const getSavedReport = vi.hoisted(() => vi.fn())
vi.mock('@/api/studentGrowth', () => ({ studentGrowthApi: { getSavedReport } }))

const renderer = createRenderer<object, object>({
    patchProp() {}, insert() {}, remove() {}, createElement: () => ({}), createText: () => ({}),
    createComment: () => ({}), setText() {}, setElementText() {}, parentNode: () => null, nextSibling: () => null,
})
let app: App
function mount() {
    app = renderer.createApp({ ...GrowthReportComparison, render: () => null }, {
        studentId: 3, classId: 4, semesterId: 5,
        history: [8, 7, 6].map(id => ({ id, from: '2026-10-19', to: '2026-10-25', created_at: '2026-10-27T04:00:00Z' })),
    })
    app.provide(ssrContextKey, { modules: new Set() })
    return (app.mount({}).$ as unknown as {setupState: {
        open: boolean; other: number; rows: { label: string; change: number }[]; error: string
    }}).setupState
}
afterEach(() => { app?.unmount(); getSavedReport.mockReset() })

function result(id: number, studentId = 3) {
    return { data: { id, class_id: 4, student_id: studentId, semester_id: 5, summary: {
        records: id, awarded_points: id * 2, deducted_points: 1, recorded_days: 3,
    } } }
}

describe('学生历史报告对比', () => {
    it('只在老师展开时读取两份快照，展示后一份相对前一份的变化', async () => {
        getSavedReport.mockImplementation(async (_, id) => result(id))
        const page = mount()
        expect(getSavedReport).not.toHaveBeenCalled()
        page.open = true
        await vi.waitFor(() => expect(page.rows).toContainEqual(expect.objectContaining({ label: '加分', change: 2 })))
        expect(getSavedReport).toHaveBeenCalledTimes(2)
        page.other = 6
        await vi.waitFor(() => expect(page.rows).toContainEqual(expect.objectContaining({ label: '加分', change: 4 })))
        page.open = false
        await nextTick()
        expect(page.rows).toEqual([])
    })
    it('拒绝另一名学生的快照', async () => {
        getSavedReport.mockImplementation(async (_, id) => result(id, 99))
        const page = mount()
        page.open = true
        await vi.waitFor(() => expect(page.error).toBeTruthy())
        expect(page.rows).toEqual([])
    })
})
