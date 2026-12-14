<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { studentManager } from '@/managers/student'
import { useCacheStore } from '@/stores/cacheStore'
import type { RuleGroup } from '@/types/points'
import { orderedRules } from '@/utils/classroom'
import { useClassScoring } from '@/v3/composables/useClassScoring'
import AppDialogShell from '@/v3/components/AppDialogShell.vue'
import ScoreReceipt from '@/v3/components/students/ScoreReceipt.vue'

const visible = defineModel<boolean>({ required: true })
const props = defineProps<{
    classId: number
    semesterId: number
    initialStudentId?: number
    ruleGroups: RuleGroup[]
    rulesLoading: boolean
    rulesError: string
}>()
const emit = defineEmits<{ changed: []; retryRules: [] }>()
const cache = useCacheStore()
const context = computed(() => [cache.getActiveClassName(), cache.getActiveSemesterName()].filter(Boolean).join(' · '))
const { score, retry, applying, writable, pending, last, recentRuleId } = useClassScoring(() => emit('changed'))
const students = ref<{ id: number; name: string }[]>([])
const selectedIds = ref<number[]>([])
const ruleId = ref<number>()
const loading = ref(false)
const failed = ref(false)
const reload = ref(0)

watch([visible, () => props.classId, reload], async ([open, classId], _, onCleanup) => {
    if (!open || pending.value) return
    let current = true
    onCleanup(() => { current = false })
    students.value = []
    selectedIds.value = []
    ruleId.value = undefined
    loading.value = true
    failed.value = false
    try {
        const list = await studentManager.list(classId)
        if (!current) return
        const counts = new Map<string, number>()
        for (const { name } of list) {
            if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
        }
        students.value = list.flatMap(({ id, name }) => {
            if (!id || !name) return []
            return [{ id, name: counts.get(name) === 1 ? name : name + '（#' + id + '）' }]
        })
        const id = props.initialStudentId
        if (id && students.value.some(s => s.id === id)) selectedIds.value = [id]
    } catch {
        if (current) failed.value = true
    } finally {
        if (current) loading.value = false
    }
}, { immediate: true })

const rules = computed(() => orderedRules(props.ruleGroups, recentRuleId.value).map(rule => ({
    ...rule, delta: (rule.sign === 'plus' ? '+' : '−') + Math.abs(rule.points),
})))
const selectedRule = computed(() => rules.value.find(rule => rule.id === ruleId.value))
const inScope = computed(() => props.classId === cache.getActiveClassId() && props.semesterId === cache.getActiveSemesterId())
const ready = computed(() => visible.value && writable.value && inScope.value && !applying.value)
const canSubmit = computed(() => ready.value && !pending.value
    && !loading.value && !failed.value && !props.rulesLoading && !props.rulesError
    && selectedIds.value.length > 0 && !!selectedRule.value)

async function submit() {
    if (!ready.value) return
    if (pending.value) {
        if (!await retry()) return
    } else {
        if (!canSubmit.value || !selectedRule.value) return
        const ids = selectedIds.value
        const target = ids.length === 1 ? students.value.find(s => s.id === ids[0])?.name : ids.length + ' 名学生'
        if (!target || !await score(ids, selectedRule.value, 1, target)) return
    }
    ElMessage.success(last.value?.label)
    visible.value = false
}
</script>

<template>
    <AppDialogShell v-model="visible" title="快速评分" :description="context" width="460px" :busy="applying">
        <ScoreReceipt v-if="pending" :pending="pending.label" :disabled="applying || !writable" @retry="submit" />
        <div v-else-if="failed || rulesError" role="alert" class="load-error">
            {{ failed ? '学生名单加载失败' : rulesError }}
            <button type="button" class="ghost-button" @click="failed ? reload++ : emit('retryRules')">重新加载</button>
        </div>
        <p v-else-if="!loading && !students.length" role="status">请先在学生管理中添加学生。</p>
        <p v-else-if="!rulesLoading && !rules.length" role="status">请先在规则管理中添加或启用评分规则。</p>
        <div v-else class="score-form">
            <div>
                <span>学生</span>
                <el-select v-model="selectedIds" aria-label="评分学生" placeholder="搜索或选择学生，可多选" size="large"
                    multiple filterable clearable :reserve-keyword="false" :multiple-limit="500" :loading="loading" :disabled="applying">
                    <el-option v-for="student in students" :key="student.id" :value="student.id" :label="student.name" />
                </el-select>
            </div>
            <div>
                <span>评分规则</span>
                <el-select v-model="ruleId" aria-label="评分规则" placeholder="搜索或选择加扣分规则" size="large"
                    filterable :loading="rulesLoading" :disabled="applying">
                    <el-option v-for="rule in rules" :key="rule.id" :value="rule.id"
                        :label="(rule.groupName ? rule.groupName + ' / ' : '') + rule.name + ' ' + rule.delta + ' 分'" />
                </el-select>
            </div>
        </div>
        <template #footer>
            <div class="score-actions">
                <span v-if="selectedRule && selectedIds.length && !pending" role="status" :class="{ minus: selectedRule.sign === 'minus' }">
                    {{ selectedIds.length === 1 ? '本次' : selectedIds.length + ' 人，每人' }} {{ selectedRule.delta }} 分
                </span>
                <button type="button" class="ghost-button" :disabled="applying" @click="visible = false">{{ pending ? '关闭' : '取消' }}</button>
                <button v-if="!pending" type="button" class="primary-button" :disabled="!canSubmit" @click="submit">
                    {{ applying ? '评分中…' : '确认评分' }}
                </button>
            </div>
        </template>
    </AppDialogShell>
</template>

<style scoped>
.score-form, .score-form > div { display:grid; grid-template-columns:minmax(0,1fr); gap:8px; color:var(--ta-text); font-size:14px; }
.score-form { gap:18px; }
.score-form :deep(.el-select__wrapper.is-focused input:focus-visible) { outline:none; }
.score-actions, .load-error { display:flex; align-items:center; justify-content:flex-end; gap:10px; flex-wrap:wrap; font-size:14px; }
.score-actions span { margin-right:auto; color:var(--ta-blue); font-weight:600; }
.load-error { justify-content:space-between; }
.load-error, .score-actions .minus { color:var(--ta-red); }
@media (max-width:390px) {
    .score-actions span { flex-basis:100%; text-align:left; }
}
</style>
