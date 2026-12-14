<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { classroomApi } from '@/api/classroom'
import { useSessionStore } from '@/stores/sessionStore'
import { useCacheStore } from '@/stores/cacheStore'
import type { ClassroomActivity, ClassroomPeriod } from '@/types/classroom'
import ClassGoalProgress from './ClassGoalProgress.vue'
import ActivityTrend from './ActivityTrend.vue'

const props = defineProps<{ classId: number; semesterId: number; refresh?: number; dashboard?: boolean }>()
const session = useSessionStore()
const cache = useCacheStore()
const period = ref<ClassroomPeriod>(props.dashboard ? 'recent' : 'week')
const data = ref<ClassroomActivity>()
const error = ref("")
const loading = ref(false)
const retry = ref(0)
const expanded = ref(false)
const copied = ref(false)
const periods = [
    { key: 'recent', label: '近七天' }, { key: 'week', label: '本周' },
    { key: 'previous_week', label: '上周周报' }, { key: 'month', label: '本月' },
] as const

watch([() => props.classId, () => props.semesterId, period, () => props.refresh, retry], async ([id,semester,range], previous, onCleanup) => {
    let current = true
    onCleanup(() => { current = false })
    if (previous[0] !== id || previous[1] !== semester || previous[2] !== range) data.value = undefined
    loading.value = true
    copied.value = expanded.value = false
    error.value = ""
    try {
        const result = await classroomApi.activity(id, semester, range)
        if (current) data.value = result.data
    } catch {
        if (current) error.value = "评价数据加载失败"
    } finally {
        if (current) loading.value = false
    }
}, { immediate: true })

const today = computed(() => props.dashboard && period.value === 'recent')
const unscored = computed(() => data.value?.students.filter(s => !(today.value ? s.today_records : s.records)) ?? [])
const improved = computed(() => (data.value?.students ?? []).map(s => ({
    ...s, change: s.awarded - s.deducted - s.previous_net,
})).filter(s => s.records && s.change > 0).sort((a,b) => b.change - a.change || a.student_id - b.student_id).slice(0,5))
const popular = computed(() => Object.entries(data.value?.rules ?? {}).sort((a,b) => b[1] - a[1]).slice(0,4))
const totals = computed(() => {
    const days = data.value?.daily ?? []
    return (today.value ? days.slice(-1) : days).reduce((sum, d) => ({
        plus: sum.plus + d.awarded, minus: sum.minus + d.deducted, times: sum.times + d.records,
    }), { plus: 0, minus: 0, times: 0 })
})
const report = computed(() => {
    const days = data.value?.daily
    if (!days?.length) return ''
    const n = data.value!.students.length
    const { plus, minus, times } = totals.value
    const common = popular.value.map(([name, count]) => name + ' ' + count + ' 次').join('、')
    return `${cache.getActiveClassName()} · 班级周报（${days[0]!.date} 至 ${days[days.length - 1]!.date}）\n` +
        `共有 ${n - unscored.value.length} 名学生收到了课堂评价，共 ${times} 次。累计加 ${plus} 分，扣 ${minus} 分。` +
        (common ? '\n记录较多的项目有' + common + '。' : '') +
        (unscored.value.length ? '\n下周可多关注尚未收到评价的 ' + unscored.value.length + ' 名学生。' : '')
})
async function copyReport() {
    try {
        await navigator.clipboard.writeText(report.value)
        copied.value = true
    } catch {
        error.value = '未能复制，可直接选中周报文字复制'
    }
}
</script>

<template>
    <section class="activity" :aria-busy="loading">
        <div class="panel-heading">
            <h2>{{ today ? '今日课堂' : '课堂评价' }}</h2>
            <div class="periods">
                <button v-for="item in periods" type="button" :key="item.key" :aria-pressed="period === item.key" @click="period = item.key">{{ item.label }}</button>
            </div>
        </div>
        <div v-if="error" class="warning" role="alert">{{ error }} <button type="button" @click="retry++">重新加载</button></div>
        <p v-if="!data && loading" role="status">正在统计课堂评价…</p>
        <template v-if="data">
            <div class="activity-summary">
                <div>已评价学生<strong>{{ data.students.length - unscored.length }}<small> / {{ data.students.length }}</small></strong></div>
                <div>加分<strong>+{{ totals.plus }}</strong></div>
                <div>扣分<strong>−{{ totals.minus }}</strong></div>
                <div>评价次数<strong>{{ totals.times }}</strong></div>
            </div>
            <ClassGoalProgress v-if="dashboard && today" :data="data" />
            <div v-if="period === 'previous_week'" class="week-report">
                <p>{{ report }}</p>
                <small>按北京时间周一至周日统计</small>
                <button type="button" class="ghost-button" @click="copyReport">{{ copied ? '已复制' : '复制周报' }}</button>
            </div>
            <div class="analysis-grid">
                <div class="chart">
                    <h3>{{ periods.find(p => p.key === period)?.label }} · 规则加减分</h3>
                    <ActivityTrend :days="data.daily" />
                </div>
                <div class="attention">
                    <h3>{{ today ? '今天' : '本期' }}尚未评价 <small>{{ unscored.length }} 人</small></h3>
                    <div class="names">
                        <RouterLink v-for="s in unscored.slice(0, expanded ? undefined : 6)" :key="s.student_id"
                            :to="{path:'/students',query:{student:s.student_id}}">{{ s.name }}</RouterLink>
                        <span v-if="!unscored.length">{{ data.students.length ? '全班都收到了评价' : '暂无学生' }}</span>
                        <button v-if="unscored.length > 6" type="button" @click="expanded = !expanded">{{ expanded ? '收起' : '查看全部' }}</button>
                    </div>
                    <template v-if="improved.length">
                        <h3>{{ today ? '近七天' : '' }}进步明显 <small>较上期净增</small></h3>
                        <div class="names">
                            <RouterLink v-for="s in improved" :key="s.student_id" :to="{path:'/points',query:{tab:'records',student:s.student_id,source:2}}">
                                {{ s.name }} +{{ s.change }}
                            </RouterLink>
                        </div>
                    </template>
                    <template v-if="popular.length && !dashboard">
                        <h3>常用规则</h3>
                        <div class="names"><span v-for="[title,count] in popular" :key="title">{{ title }} {{ count }} 次</span></div>
                    </template>
                </div>
            </div>
            <RouterLink v-if="session.canAccess('/points') && (today || period === 'week' || period === 'month')" class="detail"
                :to="{path:'/points', query:{tab:'records',source:2,period:today ? 'today' : period}}">查看{{ today ? '今日' : '本期' }}评价记录 →</RouterLink>
        </template>
    </section>
</template>

<style scoped>
.activity { display:grid; grid-template-columns:minmax(0,1fr); gap:18px; background:var(--ta-surface-solid); border-radius:15px; border:1px solid var(--ta-line); padding:clamp(14px,1.7vw,24px); }
h2,h3,p { margin:0; }
h2 { font-size:19px; font-weight:620; }
h3 { font-size:15px; margin-bottom:10px; font-weight:600; }
small,p { font-size:13px; color:var(--ta-text-secondary); font-weight:400; }
.panel-heading,.periods,.names { display:flex; align-items:center; gap:6px; flex-wrap:wrap; }
.panel-heading { justify-content:space-between; }
.activity button,.names a { display:inline-flex; align-items:center; font-size:13px; padding:7px 9px; border-radius:7px; background:var(--ta-surface-muted); color:var(--ta-text-secondary); cursor:pointer; border:0; text-decoration:none; }
.periods button { background:transparent; }
.periods button[aria-pressed=true],.names a:hover { background:var(--ta-blue-soft); color:var(--ta-blue); }
.activity-summary { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:8px; }
.activity-summary div { display:grid; gap:6px; font-size:13px; color:var(--ta-text-secondary); }
.activity-summary strong { font-size:clamp(22px,2.3vw,31px); line-height:1.25; font-weight:630; color:var(--ta-text); font-variant-numeric:tabular-nums; }
.activity-summary div:nth-child(2) strong { color:var(--ta-blue); }
.activity-summary div:nth-child(3) strong { color:var(--ta-red); }
.analysis-grid { display:grid; grid-template-columns:minmax(0,1.3fr) minmax(0,1fr); gap:18px; }
.chart,.attention { min-width:0; }
.names + h3 { margin-top:18px; }
.names { font-size:13px; color:var(--ta-text-secondary); gap:6px; }
.week-report { padding:16px; background:var(--ta-surface-muted); border-radius:10px; }
.week-report p { white-space:pre-line; line-height:1.8; color:var(--ta-text); margin-bottom:10px; }
.detail { text-decoration:none; color:var(--ta-blue); font-size:14px; justify-self:start; }
@media(max-width:1080px) { .analysis-grid { grid-template-columns:minmax(0,1fr); } }
@media(max-width:660px) {
    .periods { gap:2px; }
    .periods button,.names a { min-height:42px; padding:5px 8px; }
    .activity-summary { gap:4px; }
    .activity-summary div { font-size:12px; }
    .activity-summary strong { font-size:20px; }
}
@media(max-width:360px) { .activity-summary { grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; } }
</style>
