<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import AppDialogShell from '@/v3/components/AppDialogShell.vue'
import { useBusinessAccess } from '@/composables/useBusinessAccess'
import { classManager } from '@/managers/class'
import { studentGrowthApi } from '@/api/studentGrowth'
import type { GrowthReport } from '@/types/studentGrowth'
import { constrainGrowthPeriod, growthPeriodError, growthSemesterDate, previousGrowthPeriod, shanghaiToday } from '@/utils/studentGrowth'

const props = defineProps<{
    students: { id: number; name: string }[]
    selected: number[]
    classId: number
    semesterId: number
}>()
const emit = defineEmits<{ close: [] }>()
const { canViewGrowthReports, canImportExport } = useBusinessAccess()
const allowed = computed(() => canViewGrowthReports.value && canImportExport.value)
const all = ref(!props.selected.length)
const family = ref(true)
const period = ref(previousGrowthPeriod('week'))
const start = ref('')
const end = ref(shanghaiToday())
const preparing = ref(true)
const busy = ref(false)
const status = ref('')
const error = ref('')
const targets = computed(() => all.value ? props.students : props.students.filter(s => props.selected.includes(s.id)))
const invalid = computed(() => growthPeriodError(period.value) ||
    (period.value.from < start.value || period.value.to > end.value ? '日期须在当前学期内' : ''))
const init = new AbortController()
let running: AbortController | undefined
function cancel() { running?.abort() }

async function initialize() {
    preparing.value = true
    error.value = ''
    try {
        const terms = await classManager.listSemesters(props.classId, init.signal)
        const term = terms.find(item => item.id === props.semesterId)
        if (!term) throw new Error('找不到当前学期')
        start.value = growthSemesterDate(term.start_date)
        const last = growthSemesterDate(term.end_date)
        if (last && last < end.value) end.value = last
        period.value = constrainGrowthPeriod(period.value, start.value, end.value, 7)
    } catch { error.value = '未能读取学期范围' }
    finally { preparing.value = false }
}
void initialize()
onBeforeUnmount(() => { init.abort(); running?.abort() })
watch(allowed, value => { if (!value) running?.abort() })

async function generate() {
    if (busy.value || !allowed.value || !start.value || invalid.value || !targets.value.length) return
    const controller = new AbortController()
    running = controller
    busy.value = true
    error.value = ''
    const list = [...targets.value]
    const reports: GrowthReport[] = []
    try {
        // 每批共用一次课堂流水查询。整班准备成功才下载，不保存快照或提交 AI 任务。
        const range = { ...period.value }
        for (let offset = 0; offset < list.length; offset += 12) {
            if (!allowed.value || controller.signal.aborted) return
            const ids = list.slice(offset, offset + 12).map(student => student.id)
            status.value = `正在整理第 ${offset + 1} 至 ${offset + ids.length} 份报告 · 共 ${list.length} 份`
            const { data } = await studentGrowthApi.previewClassReports({
                class_id: props.classId, semester_id: props.semesterId, student_ids: ids, ...range,
            }, controller.signal)
            if (data.reports.length !== ids.length || data.reports.some((report, i) => report.student_id !== ids[i] ||
                report.class_id !== props.classId || report.semester_id !== props.semesterId ||
                report.from !== range.from || report.to !== range.to)) {
                throw new Error('报告范围已变化，请重新打开')
            }
            reports.push(...data.reports)
        }
        status.value = '正在准备 PDF…'
        const { downloadClassReports } = await import('@/utils/studentGrowthPdf')
        await downloadClassReports(reports, { signal: controller.signal, family: family.value, canDownload: () => allowed.value },
            count => { status.value = `正在打包 PDF · ${count} / ${reports.length}` })
        status.value = `已生成 ${reports.length} 份报告`
    } catch (cause) {
        if (!controller.signal.aborted) error.value = cause instanceof Error ? cause.message : '导出失败，请重试'
    } finally {
        if (controller.signal.aborted) status.value = '本次生成已取消'
        running = undefined
        busy.value = false
    }
}
</script>

<template>
    <AppDialogShell :model-value="true" title="批量成长报告" width="540px" :busy="busy"
        description="每位学生单独一份 PDF，打包为 ZIP。使用实时统计，不会调用 AI 或写入历史快照。" @update:model-value="!$event && emit('close')">
        <div class="report-batch">
            <fieldset :disabled="busy || preparing">
                <legend>学生范围</legend>
                <label><input type="radio" v-model="all" :value="true" />全班 {{ students.length }} 人</label>
                <label><input type="radio" v-model="all" :value="false" :disabled="!selected.length" />已选 {{ selected.length }} 人</label>
            </fieldset>
            <fieldset :disabled="busy || preparing">
                <legend>报告版本</legend>
                <label><input type="radio" v-model="family" :value="true" />家长简版</label>
                <label><input type="radio" v-model="family" :value="false" />教师完整版</label>
            </fieldset>
            <div class="range">
                <label>开始日期<input v-model="period.from" type="date" :disabled="busy || preparing" :min="start" :max="end" /></label>
                <label>结束日期<input v-model="period.to" type="date" :disabled="busy || preparing" :min="start" :max="end" /></label>
            </div>
            <div v-if="error || invalid" role="alert">{{ error || invalid }} <button v-if="!start" type="button" class="ghost-button" @click="initialize">重试</button></div>
            <span v-if="status" role="status">{{ status }}</span>
        </div>
        <template #footer>
            <button v-if="busy" class="ghost-button" type="button" @click="cancel">取消生成</button>
            <button v-else type="button" class="primary-button" :disabled="preparing || !allowed || !start || !!invalid || !targets.length" @click="generate">
                生成并下载 {{ targets.length }} 份报告
            </button>
        </template>
    </AppDialogShell>
</template>

<style scoped>
.report-batch { display:grid; gap:20px; }
fieldset,.range { display:flex; flex-wrap:wrap; gap:12px; border:0; padding:0; margin:0; min-width:0; }
legend { font-weight:600; padding:0 0 8px; }
label { display:flex; align-items:center; gap:6px; font-size:14px; min-height:38px; }
.range label { flex:1; min-width:120px; display:grid; }
input { accent-color:var(--ta-blue); }
input[type=date] { min-width:0; max-width:100%; min-height:44px; border-radius:8px; padding:6px; border:1px solid var(--ta-line); background:var(--ta-surface); color:var(--ta-text); }
[role=alert] { color:var(--ta-red); }
</style>
