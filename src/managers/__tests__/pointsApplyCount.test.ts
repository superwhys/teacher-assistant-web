import { beforeEach, describe, expect, it, vi } from 'vitest'
import { pointsManager } from '../points'

const mocks = vi.hoisted(() => ({ applyRule: vi.fn(), applyRuleBatch: vi.fn() }))
vi.mock('@/api/points', () => ({ pointsApi: mocks }))

beforeEach(() => {
    vi.resetAllMocks()
    mocks.applyRule.mockResolvedValue({ data: { available_points: 20 } })
})

describe('points rule application count', () => {
    it('defaults to one application for existing callers', async () => {
        await pointsManager.applyRule(7, 3, 1)
        expect(mocks.applyRule).toHaveBeenCalledWith({ class_id: 7, rule_id: 3, student_id: 1, count: 1 })
    })

    it.each([1, 5, 100])('submits one atomic request for %s applications per student', async (count) => {
        mocks.applyRuleBatch.mockResolvedValue({ data: {operation_id: 10, wallets: []} })
        const request = { class_id: 7, semester_id: 9, rule_id: 3, student_ids: [1, 2], count, client_request_id: crypto.randomUUID(), expected_points: 2 }
        const result = await pointsManager.applyRuleBatch(request)
        expect(mocks.applyRule).not.toHaveBeenCalled()
        expect(mocks.applyRuleBatch).toHaveBeenCalledExactlyOnceWith(request)
        expect(result.operation_id).toBe(10)
    })

    it.each([0, -1, 1.5, 101, NaN, Infinity])('rejects invalid count %s before requesting', async (count) => {
        await expect(pointsManager.applyRule(7, 3, 1, count)).rejects.toThrow('1–100')
        expect(mocks.applyRule).not.toHaveBeenCalled()
    })
})
