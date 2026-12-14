import { requestId as newRequestId } from '@/utils/requestId'
import { computed, onScopeDispose, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { pointsManager, type UiPointsRule } from '@/managers/points'
import { useCacheStore } from '@/stores/cacheStore'
import { useBusinessAccess } from '@/composables/useBusinessAccess'
import { isApiRequestError } from '@/types/api'
import type { BatchPointsReq, Wallet } from '@/types/points'

export type ScoringRule = Pick<UiPointsRule, 'id' | 'name' | 'points' | 'sign'>
type Attempt = { request: BatchPointsReq; label: string; rule: ScoringRule }

export function useClassScoring(updateWallets: (wallets: Wallet[]) => void) {
    const cache = useCacheStore()
    const { canWrite, allowWrite } = useBusinessAccess()
    const pending = ref<Attempt | null>(null)
    const applying = ref(false)
    const last = ref<{ operationId: number; label: string; ids: number[]; delta: number } | null>(null)
    const feedback = ref<{ studentIds: number[]; sign: 'plus' | 'minus'; delta: number } | null>(null)
    const recentRuleId = ref<number | null>(null)
    const classId = computed(() => cache.getActiveClassId())
    const semesterId = computed(() => cache.getActiveSemesterId())
    const writable = computed(() => canWrite.value && !!classId.value && !!semesterId.value && cache.getActiveSemesterStatus() === 1)
    let generation = 0
    let timer: ReturnType<typeof setTimeout> | undefined

    function clearFeedback() {
        clearTimeout(timer)
        feedback.value = null
    }

    function showFeedback(studentIds: number[], delta: number) {
        clearFeedback()
        feedback.value = { studentIds, sign: delta > 0 ? 'plus' : 'minus', delta }
        timer = setTimeout(clearFeedback, 1400)
    }

    function recentRuleKey() {
        return cache.profile?.id && classId.value ? `ta:recent-rule:${cache.profile.id}:${classId.value}` : ''
    }

    function reset() {
        generation++
        clearFeedback()
        applying.value = false
        last.value = null
        pending.value = null
        recentRuleId.value = null
        const key = recentRuleKey()
        try {
            const id = key && Number(localStorage.getItem(key))
            if (id && Number.isSafeInteger(id) && id > 0) recentRuleId.value = id
        } catch { /* 禁用存储时仅在当前页面记忆。 */ }
    }

    watch([classId, semesterId, () => cache.profile?.id, () => cache.token, writable], reset, { flush: 'sync', immediate: true })
    onScopeDispose(() => { generation++; clearFeedback() })

    // 断网时只重放同一请求，避免老师点击重试产生第二笔评分。
    async function submit(attempt: Attempt): Promise<boolean> {
        if (!allowWrite() || !writable.value || applying.value) return false
        const version = generation
        const { request, rule, label } = attempt
        applying.value = true
        try {
            const result = await pointsManager.applyRuleBatch(request)
            if (generation !== version) return false
            if (!result?.operation_id || !Array.isArray(result.wallets)) throw new Error('未收到评分凭据')
            pending.value = null
            updateWallets(result.wallets)
            const delta = request.count * request.expected_points
            last.value = { operationId: result.operation_id, ids: request.student_ids, label, delta }
            recentRuleId.value = rule.id
            const key = recentRuleKey()
            try { if (key) localStorage.setItem(key, String(rule.id)) } catch { /* 记忆偏好失败不影响评分。 */ }
            showFeedback(request.student_ids, delta)
            return true
        } catch (error) {
            if (generation === version) {
                if (isApiRequestError(error) && error.code !== undefined) pending.value = null
                else pending.value = attempt
            }
            return false
        } finally {
            if (generation === version) applying.value = false
        }
    }

    async function score(ids: number[], rule: ScoringRule, count: number, target: string) {
        if (pending.value || !classId.value || !semesterId.value || !ids.length || !Number.isInteger(count) || count < 1 || count > 100) return false
        const points = (rule.sign === 'plus' ? 1 : -1) * Math.abs(rule.points)
        return submit({
            request: {
                class_id: classId.value, semester_id: semesterId.value, rule_id: rule.id,
                student_ids: [...ids], count, expected_points: points, client_request_id: newRequestId(),
            },
            rule,
            label: `${target} · ${rule.name} ${ids.length > 1 ? '各 ' : ''}${points > 0 ? '+' : ''}${points * count} 分`,
        })
    }

    async function retry() {
        return pending.value ? submit(pending.value) : false
    }

    async function undo() {
        const receipt = last.value
        if (!receipt || !classId.value || !semesterId.value || pending.value || !allowWrite() || !writable.value || applying.value) return
        const version = generation
        applying.value = true
        try {
            const result = await pointsManager.undoBatch(receipt.operationId, classId.value, semesterId.value)
            if (generation !== version) return
            updateWallets(result.wallets)
            showFeedback(receipt.ids, -receipt.delta)
            last.value = null
            ElMessage.success("已撤回本次评分")
        } catch (error) {
            if (generation === version && !isApiRequestError(error)) ElMessage.warning("撤回结果未确认，请核对积分记录")
        } finally {
            if (generation === version) applying.value = false
        }
    }

    return { applying, writable, last, pending, feedback, recentRuleId, score, undo, retry, clearFeedback }
}
