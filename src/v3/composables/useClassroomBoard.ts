import { computed, onScopeDispose, ref, watch } from 'vue'
import { useSessionStore } from '@/stores/sessionStore'
import { useCacheStore } from '@/stores/cacheStore'
import { classroomApi } from '@/api/classroom'
import type { BoardChange, ClassroomBoard } from '@/types/classroom'

export function useClassroomBoard() {
    const cache = useCacheStore()
    const session = useSessionStore()
    const board = ref<ClassroomBoard | null>(null)
    const lesson = computed(() => board.value?.lessons.find(row => !row.ended_at))
    const classId = computed(() => cache.getActiveClassId())
    const semesterId = computed(() => cache.getActiveSemesterId())
    const enabled = computed(() => !!cache.profile?.id && !session.isCommonSubscription && session.canAccess('/students')
        && !!classId.value && !!semesterId.value && !session.isPreparation)
    const loading = ref(false)
    const saving = ref(false)
    const error = ref('')
    let generation = 0

    async function reload() {
        const version = ++generation
        error.value = ''
        saving.value = false
        loading.value = false
        if (!enabled.value || !classId.value || !semesterId.value) return
        loading.value = true
        try {
            const { data } = await classroomApi.board(classId.value, semesterId.value)
            if (version === generation) board.value = data
        } catch {
            if (version === generation) error.value = '课堂设置加载失败'
        } finally {
            if (version === generation) loading.value = false
        }
    }

    async function change(payload: BoardChange) {
        if (!board.value || !enabled.value || !session.canWrite || !classId.value || !semesterId.value ||
            cache.getActiveSemesterStatus() !== 1 || saving.value || loading.value) return false
        const version = generation
        saving.value = true
        error.value = ''
        try {
            const { data } = await classroomApi.update(classId.value, semesterId.value, board.value.version, payload)
            if (version !== generation) return false
            board.value = data
            return true
        } catch (err) {
            if (version === generation) error.value = err instanceof Error ? err.message : '未能确认更改，请刷新课堂'
            return false
        } finally {
            if (version === generation) saving.value = false
        }
    }

    watch([enabled, classId, semesterId, () => cache.profile?.id], () => {
        board.value = null
        void reload()
    }, { immediate: true })
    onScopeDispose(() => { generation++ })
    return { board, enabled, lesson, loading, saving, error, change, reload }
}
