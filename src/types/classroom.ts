export type ClassroomPeriod = 'today' | 'recent' | 'week' | 'previous_week' | 'month' | 'lesson'

export interface ClassroomLesson {
    id: number
    started_at: string
    ended_at?: string
    draws: { at: string; students: number[] }[]
}

export interface ClassroomBoard {
    version: number
    seats: number[]
    columns: number
    goal_title: string
    goal_points: number
    goal_since?: string
    lessons: ClassroomLesson[]
}

export type BoardChange =
    | { action: 'seats'; columns: number; seats: number[] }
    | { action: 'goal'; goal_title: string; goal_points: number }
    | { action: 'start' }
    | { action: 'finish'; lesson_id: number }
    | { action: 'draw'; lesson_id: number; student_ids: number[] }

export interface StudentActivity {
    student_id: number
    name: string
    group_id: number
    records: number
    awarded: number
    deducted: number
    previous_net: number
    today_records: number
}

export interface DailyActivity {
    date: string
    awarded: number
    deducted: number
    records: number
}

export interface ClassroomActivity {
    from: string
    to: string
    daily: DailyActivity[]
    students: StudentActivity[]
    rules: Record<string, number>
    goal_earned: number
    goal_points: number
    goal_title: string
}

export interface StudentPortfolio {
    earned: number
    spent: number
    awards: Record<string, number>
    reminders: Record<string, number>
    daily: DailyActivity[]
}

export interface Observation {
    id: number
    text: string
    badge: string
    created_at: string
}
