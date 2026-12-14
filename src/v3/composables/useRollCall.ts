import { computed, onScopeDispose, ref, watch } from "vue"
import { useBusinessAccess } from "@/composables/useBusinessAccess"
import { pointsManager, type UiPointsRule } from "@/managers/points"
import { orderedRules } from "@/utils/classroom"
import { studentManager } from "@/managers/student"
import { useCacheStore } from "@/stores/cacheStore"
import type { RuleGroup } from "@/types/points"
import { useClassScoring } from "./useClassScoring"

type RollCallStudent = { id: number; name: string; availablePoints: number; groupId?: number }
type RuleSelection = Pick<UiPointsRule, "id">
type ScoreFeedback = { text: string; uncertain: boolean }
const storageKey = 'ta:rollcall:round'

export function useRollCall() {
    const cache = useCacheStore()
    const { canWrite, allowWrite } = useBusinessAccess()
    const classId = computed(() => cache.getActiveClassId())
    const semesterId = computed(() => cache.getActiveSemesterId())
    const students = ref<RollCallStudent[]>([])
    const picked = ref<RollCallStudent[]>([])
    const selected = computed(() => picked.value[0] ?? null)
    const groupId = ref(0)
    const drawCount = ref(1)
    const noRepeat = ref(true)
    const called = ref<number[]>([])
    const excluded = ref<number[]>([])
    const loading = ref(false)
    const rosterError = ref(false)
    const groups = ref<RuleGroup[]>([])
    const rulesLoading = ref(false)
    const rulesError = ref("")
    const selectorVisible = ref(false)
    const selectorTab = ref<"all" | "plus" | "minus">("plus")
    const feedback = ref<ScoreFeedback | null>(null)
    const lastRuleId = ref<number | null>(null)
    const { applying, score, writable: canScore, last, pending, undo, retry, recentRuleId } = useClassScoring(wallets => {
        for (const wallet of wallets) {
            const student = students.value.find(s => s.id === wallet.student_id)
            if (student && wallet.available_points !== undefined) student.availablePoints = wallet.available_points
        }
    })
    let scopeVersion = 0
    let rulesLoaded = false

    const rules = computed(() => orderedRules(groups.value, recentRuleId.value))
    const quickRules = computed(() => {
        const recent = rules.value.find(rule => rule.id === lastRuleId.value)
        const positive = rules.value.filter(rule => rule.sign === "plus" && rule.id !== recent?.id)
        return (recent ? [recent, ...positive] : positive).slice(0, 2)
    })
    const eligible = computed(() => students.value.filter(s => (!groupId.value || s.groupId === groupId.value) && !excluded.value.includes(s.id)))
    const remaining = computed(() => eligible.value.filter(s => !noRepeat.value || !called.value.includes(s.id)))
    const progress = computed(() => eligible.value.filter(s => called.value.includes(s.id)).length)
    const scope = computed(() => JSON.stringify([cache.profile?.id, classId.value, semesterId.value]))

    // 卡片和完整页共享同一标签页的轮次，姓名和余额只从当前名册读取。
    function remember() {
        if (!classId.value || !semesterId.value || loading.value) return
        try {
            sessionStorage.setItem(storageKey, JSON.stringify({
                scope: scope.value, picked: picked.value.map(s => s.id), called: called.value, excluded: excluded.value,
                group: groupId.value, count: drawCount.value, noRepeat: noRepeat.value, lastRule: lastRuleId.value,
                scored: !!feedback.value, uncertain: !!pending.value || !!feedback.value?.uncertain || applying.value,
            }))
        } catch { /* 存储不可用时仍可在当前页面点名。 */ }
    }

    function restore() {
        try {
            const state = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null')
            if (!state || state.scope !== scope.value) return
            const current = new Map(students.value.map(s => [s.id, s]))
            const valid = (ids: number[]) => Array.isArray(ids) ? ids.filter(id => current.has(id)) : []
            groupId.value = students.value.some(s => s.groupId === state.group) ? state.group : 0
            drawCount.value = Number.isInteger(state.count) ? Math.max(1, Math.min(state.count, 12)) : 1
            noRepeat.value = state.noRepeat !== false
            excluded.value = valid(state.excluded)
            called.value = valid(state.called)
            picked.value = valid(state.picked).map(id => current.get(id)!)
            if (picked.value.some(student => !eligible.value.some(row => row.id === student.id))) picked.value = []
            lastRuleId.value = state.lastRule
            if (picked.value.length && (state.uncertain || state.scored)) {
                feedback.value = { text: state.uncertain ? '上次评分结果未确认，请先核对积分记录。' : '已完成本轮评分', uncertain: !!state.uncertain }
            }
            if (picked.value.length) void loadRules()
        } catch { /* 忽略损坏或不可用的缓存。 */ }
    }

    async function loadRoster() {
        const version = scopeVersion
        const id = classId.value
        if (!id || loading.value) return
        loading.value = true
        rosterError.value = false
        try {
            const list = await studentManager.list(id)
            if (version !== scopeVersion) return
            students.value = list.flatMap(student => student.id && student.name?.trim()
                ? [{ id: student.id, name: student.name.trim(), availablePoints: Number(student.available_points) || 0, groupId: student.group_id }] : [])
            restore()
        } catch {
            if (version === scopeVersion) rosterError.value = true
        } finally {
            if (version === scopeVersion) loading.value = false
        }
    }

    async function loadRules() {
        if (rulesLoaded || rulesLoading.value || !selected.value || !canScore.value) return
        const version = scopeVersion
        rulesError.value = ""
        rulesLoading.value = true
        try {
            const result = await pointsManager.listRuleGroups()
            if (version !== scopeVersion) return
            groups.value = result
            rulesLoaded = true
        } catch {
            if (version === scopeVersion) rulesError.value = "积分规则加载失败，请重试。"
        } finally {
            if (version === scopeVersion) rulesLoading.value = false
        }
    }

    function resetRound(keepCalled = false) {
        if (applying.value || pending.value) return
        picked.value = []
        if (!keepCalled) called.value = []
        feedback.value = null
        selectorVisible.value = false
        remember()
    }

    function draw() {
        if (!allowWrite() || applying.value || pending.value || loading.value || !remaining.value.length) return []
        const choices = [...remaining.value]
        const result: RollCallStudent[] = []
        const size = Math.min(choices.length, Math.max(1, Math.min(12, Math.trunc(drawCount.value) || 1)))
        while (result.length < size) {
            const index = Math.floor(Math.random() * choices.length)
            result.push(choices.splice(index, 1)[0]!)
        }
        picked.value = result
        const ids = result.map(s => s.id)
        called.value = [...new Set([...called.value, ...ids])]
        feedback.value = null
        selectorVisible.value = false
        remember()
        void loadRules()
        return ids
    }

    function openSelector() {
        if (!allowWrite() || !canScore.value || !selected.value || applying.value || feedback.value?.uncertain) return
        selectorTab.value = "plus"
        selectorVisible.value = true
        void loadRules()
    }

    async function applyRule(selection: RuleSelection, count = 1) {
        const rule = rules.value.find(item => item.id === selection.id)
        if (!allowWrite() || !canScore.value || !picked.value.length || !rule || applying.value || feedback.value?.uncertain ||
            (feedback.value && !selectorVisible.value) || !Number.isInteger(count) || count < 1 || count > 100) return
        const version = scopeVersion
        const label = picked.value.map(s => s.name).join('、')
        const completed = await score(picked.value.map(s => s.id), rule, count, label)
        if (version !== scopeVersion) return
        if (completed && last.value) {
            lastRuleId.value = rule.id
            feedback.value = { text: last.value.label.replace(' -', ' −'), uncertain: false }
            selectorVisible.value = false
        } else if (pending.value) {
            feedback.value = { text: '评分结果未确认，请重试本次请求或核对记录。', uncertain: true }
            selectorVisible.value = false
        }
        remember()
    }

    async function retryScore() {
        const version = scopeVersion
        const ok = await retry()
        if (version !== scopeVersion) return
        if (ok && last.value) feedback.value = { text: last.value.label, uncertain: false }
        else if (!pending.value) feedback.value = null
        remember()
    }

    async function undoScore() {
        await undo()
        if (!last.value) feedback.value = null
        remember()
    }

    watch([classId, semesterId, () => cache.token, () => cache.profile?.id], (_, previous) => {
        scopeVersion++
        if (previous.length) {
            try { sessionStorage.removeItem(storageKey) } catch { /* 仅当前轮 */ }
        }
        students.value = []
        picked.value = []
        called.value = []
        excluded.value = []
        groupId.value = 0
        drawCount.value = 1
        loading.value = false
        rosterError.value = false
        groups.value = []
        rulesLoaded = false
        rulesLoading.value = false
        rulesError.value = ""
        selectorVisible.value = false
        selectorTab.value = "plus"
        feedback.value = null
        lastRuleId.value = null
        void loadRoster()
    }, { immediate: true, flush: "sync" })
    watch(canScore, allowed => {
        if (!allowed) selectorVisible.value = false
        else if (selected.value) void loadRules()
    })
    watch([noRepeat, drawCount, groupId, excluded], remember, { deep: true })
    onScopeDispose(() => { remember(); scopeVersion++ })

    return {
        students, selected, picked, called, excluded, drawCount, noRepeat, groupId, eligible, remaining, progress, resetRound,
        loading, rosterError, canWrite, canScore, groups, quickRules, rulesLoading, rulesError, pending, last, undoScore, retryScore,
        selectorVisible, selectorTab, applying, feedback, loadRoster, loadRules, draw, openSelector, applyRule,
    }
}
