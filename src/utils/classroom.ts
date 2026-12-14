import { flattenRuleGroups } from '@/managers/points'
import type { RuleGroup } from '@/types/points'
import type { StudentActivity } from '@/types/classroom'

export function reconcileSeats(seats: number[], members: number[]) {
    const remaining = new Set(members)
    const cells = seats.map(id => remaining.delete(id) ? id : 0)
    const newcomers = Array.from(remaining)
    let index = 0
    for (let i = 0; i < cells.length && index < newcomers.length; i++) {
        if (!cells[i]) cells[i] = newcomers[index++]!
    }
    return [...cells, ...newcomers.slice(index)]
}

export function toggleRange(selected: number[], visible: number[]) {
    const removed = new Set(visible)
    const next = new Set(selected)
    if (visible.every(id => next.has(id))) return selected.filter(id => !removed.has(id))
    return Array.from(new Set([...selected, ...visible]))
}

export function orderedRules(groups: RuleGroup[], recentId?: number | null) {
    const priority = (rule: { id: number; pinned?: boolean }) => (rule.pinned ? 2 : 0) + Number(rule.id === recentId)
    return flattenRuleGroups(groups).sort((a,b) => priority(b) - priority(a))
}

export function groupResults(students: StudentActivity[], average: boolean) {
    const groups = new Map<number, { total: number; count: number }>()
    for (const student of students) {
        if (!student.group_id) continue
        const group = groups.get(student.group_id) ?? { total: 0, count: 0 }
        group.total += student.awarded - student.deducted
        group.count++
        groups.set(student.group_id, group)
    }
    return Array.from(groups, ([id, group]) => ({
        id, ...group, value: average ? Math.round(group.total / group.count * 100) / 100 : group.total,
    })).sort((a,b) => b.value - a.value || a.id - b.id)
}
