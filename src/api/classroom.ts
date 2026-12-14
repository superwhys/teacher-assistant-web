import { del, get, post, put } from './api'
import type { BoardChange, ClassroomActivity, ClassroomBoard, ClassroomPeriod, Observation, StudentPortfolio } from '@/types/classroom'

export const classroomApi = {
    board(classId: number, semesterId: number) {
        return get<ClassroomBoard>(`/class/${classId}/board`, { semester_id: semesterId })
    },
    update(classId: number, semesterId: number, version: number, change: BoardChange) {
        return put<ClassroomBoard>(`/class/${classId}/board`, { semester_id: semesterId, version, ...change })
    },
    activity(classId: number, semesterId: number, period: ClassroomPeriod) {
        return get<ClassroomActivity>('/dashboard/activity', { class_id: classId, semester_id: semesterId, period })
    },
    portfolio(classId: number, semesterId: number, studentId: number) {
        return get<StudentPortfolio>(`/student/${studentId}/portfolio`, { class_id: classId, semester_id: semesterId })
    },
    observations(classId: number, semesterId: number, studentId: number) {
        return get<{ entries: Observation[] }>(`/student/${studentId}/observations`, { class_id: classId, semester_id: semesterId })
    },
    addObservation(classId: number, semesterId: number, studentId: number, text: string, badge: string) {
        return post<Observation>(`/student/${studentId}/observations`, { class_id: classId, semester_id: semesterId, text, badge })
    },
    removeObservation(classId: number, semesterId: number, studentId: number, id: number) {
        return del(`/student/${studentId}/observations/${id}?class_id=${classId}&semester_id=${semesterId}`)
    },
}
