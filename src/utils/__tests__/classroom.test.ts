import { describe, it, expect, vi } from 'vitest'
import { groupResults, reconcileSeats, toggleRange, orderedRules } from '../classroom'
import type { StudentActivity } from '@/types/classroom'

vi.mock('@/api/points', () => ({ pointsApi: {} }))

describe('课堂模式', () => {
    it('删人保留空位，新同学优先入空位，后续座次不变', () => {
        expect(reconcileSeats([1, 0, 3, 4], [1, 3, 4, 6, 7])).toEqual([1, 6, 3, 4, 7])
        expect(reconcileSeats([1, 2, 3, 4], [1, 3, 4])).toEqual([1, 0, 3, 4])
    })
    it('仅反选可见项，搜索不改变其他人的选择', () => {
        expect(toggleRange([2, 3], [1, 2])).toEqual([2, 3, 1])
        expect(toggleRange([1, 2, 3], [1, 2])).toEqual([3])
    })
    it('人均按当前小组全员计算，零分学生也计入', () => {
        const student = (group_id:number, awarded:number, deducted=0) => ({ group_id, awarded, deducted } as StudentActivity)
        const members = [student(1, 7, 1), student(1, 0), student(2, 4), student(0, 98)]
        expect(groupResults(members, false).map(row => row.value)).toEqual([6, 4])
        expect(groupResults(members, true).map(row => row.value)).toEqual([4, 3])
    })
    it('置顶优先，其次为最近使用，过滤停用规则', () => {
        const groups = [{ id: 1, rules: [1, 2, 3, 4].map(id => ({ id, name: '项目' + id, points: 1, pinned: id === 3, disabled:id === 2 })) }]
        expect(orderedRules(groups, 4).map(rule => rule.id)).toEqual([3, 4, 1])
    })
})
