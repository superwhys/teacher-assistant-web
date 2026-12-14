<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { useSessionStore } from '@/stores/sessionStore'
import { classroomApi } from '@/api/classroom'
import { collectionTaskApi } from '@/api/collectionTask'
import { studentGrowthApi } from '@/api/studentGrowth'
import { shopManager } from '@/managers/shop'
import { confirmDialog } from '@/utils/confirmDialog'
import { formatChineseDateTime } from '@/utils/date'
import type { StudentPortfolio, Observation } from '@/types/classroom'
import type { CollectionStudentStats, CollectionTaskSummary } from '@/types/collectionTask'
import type { GrowthReportHistoryItem } from '@/types/studentGrowth'
import type { PrizeRecord } from '@/types/mall'
import type { StudentsListCardItem } from './StudentsListCard.vue'
import AppDialogShell from '../AppDialogShell.vue'
import GrowthReportComparison from './GrowthReportComparison.vue'
import ActivityTrend from '../ActivityTrend.vue'

const props = defineProps<{ classId: number; semesterId: number; student: StudentsListCardItem; writable: boolean }>()
const emit = defineEmits<{ close: []; report: [id?:number] }>()
const session = useSessionStore()
const portfolio = ref<StudentPortfolio>()
const notes = ref<Observation[]>([])
const history = ref<GrowthReportHistoryItem[]>([])
const tasks = ref<CollectionTaskSummary[]>([])
const work = ref<CollectionStudentStats>()
const purchases = ref<PrizeRecord[]>([])
const text = ref('')
const badge = ref('')
const loading = ref(false)
const saving = ref(false)
const loadError = ref('')
const saveError = ref('')
const pages = computed(() => [
    { key: 'overview', title: '课堂表现' },
    { key: 'notes', title: '观察与徽章' },
    { key: 'records', title: '相关记录' },
])
const tab = ref('overview')
const pending = computed(() => tasks.value.filter(t => work.value?.pending_ids.includes(t.id)))
const { classId, semesterId, student } = props
const stamp = (value: string | number) => formatChineseDateTime(new Date(value)).slice(0,16)
const canOpenTasks = computed(() => session.canAccess('/students/collection-tasks'))
const canOpenShop = computed(() => session.canAccess('/shop'))
const totalBadges = computed(() => notes.value.filter(n => n.badge).length)
let active = true
onBeforeUnmount(() => { active = false })

async function load() {
    if (loading.value) return
    loading.value = true
    const jobs = [
        classroomApi.portfolio(classId, semesterId, student.id).then(r => { portfolio.value = r.data }),
        classroomApi.observations(classId, semesterId, student.id).then(r => { notes.value = r.data.entries }),
    ]
    if (canOpenTasks.value) {
        jobs.push(collectionTaskApi.summary(classId, semesterId).then(r => { work.value = r.data.students.find(s => s.student_id === student.id) }))
        jobs.push(collectionTaskApi.list(classId, semesterId).then(r => { tasks.value = r.data.tasks }))
    }
    if (session.canViewGrowthReports) jobs.push(studentGrowthApi.listReports(student.id, semesterId)
        .then(r => { history.value = r.data.reports ?? [] }))
    if (canOpenShop.value) jobs.push(shopManager.listPrizeRecords({ class_id: classId, student_id: student.id, limit: 5, offset: 0 })
        .then(r => { purchases.value = r.items ?? [] }))
    const results = await Promise.allSettled(jobs)
    loadError.value = results.some(r => r.status === 'rejected') ? '部分记录加载失败，请重试' : ''
    loading.value = false
}
void load()

async function save() {
    if (!active || !props.writable || !session.canWrite || saving.value || loading.value || (!text.value.trim() && !badge.value)) return
    saving.value = true
    saveError.value = ''
    try {
        const result = await classroomApi.addObservation(classId, semesterId, student.id, text.value.trim(), badge.value)
        notes.value = [result.data, ...notes.value]
        text.value = badge.value = ''
    } catch { saveError.value = '保存结果未确认，请先刷新档案核对再试' }
    finally { saving.value = false }
}

async function remove(id: number) {
    if (!props.writable || !session.canWrite || saving.value) return
    try { await confirmDialog("确认移除这条观察及所附徽章？", "移除记录") } catch { return }
    if (!active || !props.writable || !session.canWrite || saving.value) return
    saving.value = true
    saveError.value = ''
    try {
        await classroomApi.removeObservation(classId, semesterId, student.id, id)
        notes.value = notes.value.filter(n => n.id !== id)
    } catch { saveError.value = '未能移除记录，请重试' }
    finally { saving.value = false }
}

async function canLeave() {
    if (saving.value) return false
    if (text.value.trim() || badge.value) {
        try { await confirmDialog("尚有未保存的观察，确定放弃修改吗？","离开学生档案") } catch { return false }
    }
    return active
}
onBeforeRouteLeave(canLeave)

async function close(done: () => void) {
    if (await canLeave()) done()
}
</script>

<template>
    <AppDialogShell :model-value="true" :title="student.name + '的档案'" :description="student.groupName + ' · 本学期'"
        :before-close="close" :busy="saving" width="800px" @update:model-value="!$event && emit('close')">
        <div class="portfolio">
            <nav>
                <button v-for="item in pages" :key="item.key" type="button" :aria-pressed="tab === item.key" @click="tab=item.key">{{ item.title }}</button>
            </nav>
            <p v-if="loading" role="status">正在整理个人记录…</p>
            <div v-if="loadError" role="alert">{{ loadError }} <button type="button" class="ghost-button" @click="load">重试</button></div>
            <template v-if="tab === 'overview' && portfolio">
                <div class="score-grid">
                    <div>可用积分<strong>{{ student.availablePoints }}</strong></div>
                    <div>累计获得<strong>{{ portfolio.earned }}</strong></div>
                    <div>兑换净消费<strong>{{ portfolio.spent }}</strong></div>
                    <div>荣誉徽章<strong>{{ totalBadges }}</strong></div>
                </div>
                <h3>近 30 天积分变化</h3>
                <ActivityTrend :days="portfolio.daily" />
                <div class="rule-lists">
                    <section v-for="item in [{title:'课堂奖励',items:portfolio.awards},{title:'课堂提醒',items:portfolio.reminders}]" :key="item.title">
                        <h3>{{ item.title }}</h3>
                        <p v-if="!Object.keys(item.items).length">本学期暂无记录</p>
                        <p v-for="[name,count] in Object.entries(item.items).sort((a,b) => b[1]-a[1])" :key="name">{{ name }} · {{ count }} 次</p>
                    </section>
                </div>
                <RouterLink :to="{path:'/points',query:{tab:'records',student:student.id}}">查看个人积分明细 →</RouterLink>
            </template>

            <template v-if="tab === 'notes'">
                <form v-if="writable" @submit.prevent="save">
                    <label>教师个人观察<textarea v-model="text" rows="3" maxlength="500" placeholder="记录一件具体的小事，不会自动加入报告或 AI 对话" /></label>
                    <label>荣誉徽章<input v-model.trim="badge" maxlength="24" placeholder="选择下方徽章或自定义名称" /></label>
                    <div class="badges">
                        <button v-for="name in ['乐于助人','积极发言','坚持不懈','小小领读员']" :key="name" :aria-pressed="badge===name"
                            type="button" @click="badge=badge===name?'':name">{{ name }}</button>
                    </div>
                    <button class="primary-button" type="submit" :disabled="loading || saving || (!text.trim() && !badge)">保存记录</button>
                </form>
                <p v-if="saveError" role="alert">{{ saveError }} <button type="button" class="ghost-button" @click="load">刷新档案</button></p>
                <p v-if="!notes.length && !loading">还没有观察记录和徽章。</p>
                <article v-for="entry in notes" :key="entry.id">
                    <header>
                        <span v-if="entry.badge" class="badge"><i-ep-medal aria-hidden="true" />{{ entry.badge }}</span>
                        <small>{{ stamp(entry.created_at) }}</small>
                        <button v-if="writable" type="button" :disabled="saving" @click="remove(entry.id)">移除</button>
                    </header>
                    <p v-if="entry.text">{{ entry.text }}</p>
                </article>
            </template>

            <template v-if="tab === 'records'">
                <section v-if="canOpenTasks">
                    <h3>作业收交</h3>
                    <p>{{ work ? '已交 ' + work.submitted + ' / ' + work.required + ' 份，补交 ' + work.late + ' 份' : '暂无作业记录' }}</p>
                    <RouterLink v-for="task in pending" :key="task.id"
                        :to="{path:'/students/collection-tasks',query:{task:task.id,filter:'pending'}}">{{ task.title }} · 待交 →</RouterLink>
                </section>
                <section v-if="canOpenShop">
                    <h3>最近兑换</h3>
                    <p v-if="!purchases.length">暂无兑换记录</p>
                    <p v-for="item in purchases" :key="item.id">{{ item.description }} · {{ item.points }} 分</p>
                    <RouterLink :to="{path:'/shop',query:{tab:'records',student:student.id}}">全部兑换记录 →</RouterLink>
                </section>
                <section v-if="session.canViewGrowthReports">
                    <h3>历史成长报告</h3>
                    <p v-if="!history.length">尚未保存报告快照</p>
                    <GrowthReportComparison v-if="history.length > 1" :history="history" :student-id="student.id"
                        :class-id="classId" :semester-id="semesterId" />
                    <button class="snapshot" v-for="item in history" :key="item.id" type="button" @click="close(() => emit('report',item.id))">
                        {{ item.from }} 至 {{ item.to }} · {{ stamp(item.created_at) }} 保存
                    </button>
                </section>
            </template>
        </div>
        <template #footer>
            <button v-if="session.canViewGrowthReports" type="button" class="primary-button" @click="close(() => emit('report'))">查看成长报告</button>
        </template>
    </AppDialogShell>
</template>

<style scoped>
.portfolio { display:grid; gap:16px; grid-template-columns:minmax(0,1fr); color:var(--ta-text); }
nav,.badges,header { display:flex; align-items:center; flex-wrap:wrap; gap:6px; }
button { border:0; background:var(--ta-surface-muted); color:var(--ta-text-secondary); padding:8px; min-height:40px; border-radius:7px; cursor:pointer; font-size:14px; }
button[aria-pressed=true] { background:var(--ta-blue-soft); color:var(--ta-blue); }
.score-grid,.rule-lists { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:10px; }
.snapshot { display:block; width:100%; text-align:left; color:var(--ta-blue); }
.rule-lists { grid-template-columns:repeat(2,minmax(0,1fr)); }
.score-grid div, section,article { padding:14px; border-radius:10px; background:var(--ta-surface-muted); font-size:14px; overflow-wrap:anywhere; }
.score-grid strong { display:block; margin-top:6px; font-size:24px; color:var(--ta-blue); }
form,label { display:grid; gap:8px; }
form { gap:14px; }
textarea,input { width:100%; padding:10px; background:var(--ta-surface-solid); color:var(--ta-text); border:1px solid var(--ta-line); border-radius:9px; min-height:44px; }
h3,p { margin:0; }
h3 { font-size:16px; }
p { margin-top:6px; white-space:pre-wrap; color:var(--ta-text-secondary); }
a { display:block; color:var(--ta-blue); text-decoration:none; padding:7px 0; font-size:14px; }
header button { margin-left:auto; }
.badge { display:flex; align-items:center; color:var(--ta-orange); background:var(--ta-orange-soft); padding:6px 9px; border-radius:9px; gap:5px; }
.badge svg { width:18px; flex:none; }
@media(max-width:570px){.score-grid {grid-template-columns:repeat(2,minmax(0,1fr));}.portfolio nav button{font-size:13px; padding-inline:5px;}}
</style>
