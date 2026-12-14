import { describe, it, expect } from 'vitest'
import { rangeFor, ledgerFilter, ledgerQuery, undoLabel } from '../ledger'

import { getStartOfWeek } from '../date'
import { previousGrowthPeriod } from '../studentGrowth'

describe('积分中心筛选', () => {
    it.each([
        ['2026-11-01T15:59:59.999Z', '2026-10-26', '2026-10-19', '2026-10-25'],
        ['2026-11-01T16:00:00Z', '2026-11-02', '2026-10-26', '2026-11-01'],
    ])('北京时间周一零点同步切换积分筛选和报告周期 %s', (iso, monday, from, to) => {
        const instant = new Date(iso)
        expect(getStartOfWeek(instant)).toEqual(new Date(monday + 'T00:00:00+08:00'))
        expect(rangeFor('week', '', '', instant)?.from).toBe(monday + 'T00:00:00+08:00')
        expect(previousGrowthPeriod('week', instant)).toEqual({ from, to })
    })
    it('北京时间自然周跨年且截止为当天结束', () => {
        expect(rangeFor('week', '', '', new Date('2026-12-31T16:20:00Z'))).toEqual({
            from: '2026-12-28T00:00:00+08:00', to: '2027-01-01T23:59:59.999+08:00',
        })
    })
    it('历史学期和筛选条件共同生效，非法时间不会请求全班', () => {
        const filter = { ...ledgerFilter(), group: 4, source: 2, student: 8, rule: 5, semester: 9 }
        expect(ledgerQuery(filter, '学 生 ', 'minus', 12)).toMatchObject({
            group_id: 4, source: 2, student_id: 8, rule_id: 5, semester_id: 9, type: 2, name: '学 生',
        })
        expect(ledgerQuery({ ...filter, period: 'custom' }, '', 'all', 12)).toBeNull()
    })
    it('展示整批撤回的准确人数和每人分值', () => {
        expect(undoLabel({ student_count: 4, amount: 3, type: 2, rule_desc: '提醒', repetitions: 3 })).toBe('4 名学生各 −9 分 · 提醒（每人 3 次）')
    })
})
