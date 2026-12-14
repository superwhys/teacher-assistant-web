import { formatChineseDateTime, getStartOfMonth, getStartOfWeek } from './date'
import type { ListApplyRecordsQuery, Record as LedgerRow } from '@/types/points'

export type DatePreset = 'all' | 'today' | 'week' | 'month' | 'custom'
export type LedgerFilter = {
    period: DatePreset
    from: string
    to: string
    source: number
    group: number
    rule: number
    student: number
    semester: number
}

export function ledgerFilter(): LedgerFilter {
    return { period: 'all', from: '', to: '', source: 0, group: 0, rule: 0, student: 0, semester: 0 }
}

export function rangeFor(period: DatePreset, start = '', end = '', now = new Date()) {
    if (period === 'all') return {}
    if (period === 'custom' && (!start || !end || start > end)) return null
    const date = period === 'week' ? getStartOfWeek(now) : period === 'month' ? getStartOfMonth(now) : now
    const today = formatChineseDateTime(now).slice(0, 10)
    return {
        from: (period === 'custom' ? start : formatChineseDateTime(date).slice(0, 10)) + 'T00:00:00+08:00',
        to: (period === 'custom' ? end : today) + 'T23:59:59.999+08:00',
    }
}

export function ledgerQuery(filter: LedgerFilter, name: string, sign: 'all' | 'plus' | 'minus', currentSemester: number | null): ListApplyRecordsQuery | null {
    const range = rangeFor(filter.period, filter.from, filter.to)
    if (!range) return null
    return {
        ...range, name: name.trim() || undefined, student_id: filter.student || undefined,
        type: sign === 'plus' ? 1 : sign === 'minus' ? 2 : undefined,
        source: filter.source || undefined, group_id: filter.group || undefined, rule_id: filter.rule || undefined,
        semester_id: filter.semester || currentSemester || undefined,
    }
}

export function undoLabel(record: LedgerRow) {
    const count = record.student_count || 1
    const copies = record.repetitions || 1
    const amount = Math.abs(record.amount ?? 0) * copies
    const target = count > 1 ? count + ' 名学生各' : (record.student_name || '学生 ' + record.student_id)
    return `${target} ${record.type === 2 ? '−' : '+'}${amount} 分 · ${record.rule_desc || '积分记录'}` + (copies > 1 ? `（每人 ${copies} 次）` : '')
}
