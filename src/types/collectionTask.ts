export type CollectionStatus = 'pending' | 'submitted' | 'exempt'

export interface CollectionTaskSummary {
    id: number
    title: string
    created_at: string
    due_at?: string
    version: number
    pending_count: number
    submitted_count: number
    exempt_count: number
}

export interface CollectionUpdate {
    student_id: number
    status: CollectionStatus
}

export interface CollectionTaskStudent extends CollectionUpdate {
    student_name: string
    awarded: boolean
    award_revoked?: boolean
    submitted_at?: string
}

export interface CollectionTaskDetail extends CollectionTaskSummary {
    students: CollectionTaskStudent[]
}

export interface CollectionStudentStats {
    student_id: number
    name: string
    required: number
    submitted: number
    late: number
    pending_ids: number[]
    consecutive_pending: number
}
