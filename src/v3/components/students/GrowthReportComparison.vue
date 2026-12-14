<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { studentGrowthApi } from '@/api/studentGrowth'
import { formatChineseDateTime } from '@/utils/date'
import type { GrowthReportHistoryItem, GrowthSummary } from '@/types/studentGrowth'

const props = defineProps<{
    studentId: number
    classId: number
    semesterId: number
    history: GrowthReportHistoryItem[]
}>()
const open = ref(false)
const current = ref(props.history[0]?.id)
const other = ref(props.history[1]?.id)
const error = ref('')
const data = ref<GrowthSummary[]>([])
const retry = ref(0)
const metrics = [
    { label: '评价次数', key: 'records' },
    { label: '记录天数', key: 'recorded_days' },
    { label: '加分', key: 'awarded_points' },
    { label: '扣分', key: 'deducted_points' },
] as const
const rows = computed(() => {
    const [a, b] = data.value
    return a && b ? metrics.map(({ label, key }) => ({ label, before: a[key], after: b[key], change: b[key] - a[key] })) : []
})

watch([open, other, current, retry], async ([visible, a, b], _, onCleanup) => {
    data.value = []
    error.value = ''
    if (!visible || !a || !b || a === b) return
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    try {
        const summaries = await Promise.all([a, b].map(async id => {
            const { data: report } = await studentGrowthApi.getSavedReport(props.studentId, id, controller.signal)
            if (report.id !== id || report.student_id !== props.studentId || report.class_id !== props.classId ||
                report.semester_id !== props.semesterId) throw new Error('报告范围不符')
            return report.summary
        }))
        if (!controller.signal.aborted) data.value = summaries
    } catch {
        if (!controller.signal.aborted) error.value = '无法对比这两份报告'
    }
})
</script>

<template>
    <button class="ghost-button" type="button" :aria-expanded="open" @click="open = !open">
        {{ open ? '收起对比' : '对比两份报告' }}
    </button>
    <div v-if="open" class="comparison">
        <label v-for="(id, i) in [other, current]" :key="i">
            {{ i ? 'B' : 'A' }}
            <el-select :model-value="id" :aria-label="i ? '报告 B' : '报告 A'" size="large"
                @change="i ? current = $event : other = $event">
                <el-option v-for="item in history" :key="item.id" :value="item.id"
                    :label="item.from + ' 至 ' + item.to + ' · ' + formatChineseDateTime(new Date(item.created_at)) + ' 保存'" />
            </el-select>
        </label>
        <span v-if="current === other" role="status">请选择两份不同的报告。</span>
        <span v-else-if="error" role="alert">{{ error }} <button class="ghost-button" type="button" @click="retry++">重试</button></span>
        <table v-else-if="rows.length">
            <caption>按各自报告周期统计，变化为 B 减 A</caption>
            <thead><tr><th>指标</th><th>A</th><th>B</th><th>变化</th></tr></thead>
            <tbody>
                <tr v-for="row in rows" :key="row.label">
                    <th scope="row">{{ row.label }}</th><td>{{ row.before }}</td><td>{{ row.after }}</td>
                    <td>{{ row.change > 0 ? '+' : '' }}{{ row.change }}</td>
                </tr>
            </tbody>
        </table>
        <span v-else role="status">正在读取已保存的报告…</span>
    </div>
</template>

<style scoped>
.comparison { margin-block:10px; display:grid; gap:8px; grid-template-columns:minmax(0,1fr); font-size:14px; }
label { display:flex; align-items:center; gap:8px; }
.el-select { min-width:0; flex:1; }
table { width:100%; border-collapse:collapse; font-variant-numeric:tabular-nums; }
caption { text-align:left; font-size:13px; color:var(--ta-text-secondary); padding:6px 0; }
td, th { text-align:right; padding-block:7px; border-bottom:1px solid var(--ta-line); }
th:first-child { text-align:left; }
</style>
