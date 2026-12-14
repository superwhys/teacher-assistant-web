<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { pinyin } from 'pinyin-pro'
import type { StudentGroupDTO } from '@/types/student'
import type { CollectionStatus, CollectionTaskDetail, CollectionTaskStudent, CollectionUpdate } from '@/types/collectionTask'

const props = defineProps<{ task: CollectionTaskDetail; writable: boolean; busy: boolean; initialPending?: boolean; groups?: StudentGroupDTO[] }>()
const emit = defineEmits<{ update: [updates: CollectionUpdate[]] }>()
const labels: Record<CollectionStatus, string> = { pending: '待交', submitted: '已交', exempt: '免交' }
const filter = ref<CollectionStatus | 'all'>(props.initialPending ? 'pending' : 'all')
const keyword = ref('')
const groupId = ref(0)
const copyStatus = ref('')
const fallback = ref('')
const groupStats = computed(() => (props.groups || []).map(group => {
    const ids = new Set(group.students?.map(s => s.id))
    const required = props.task.students.filter(s => ids.has(s.student_id) && s.status !== 'exempt')
    return { id: group.id, name: group.name, ids, required: required.length, submitted: required.filter(s => s.status === 'submitted').length }
}))
const searchIndex = computed(() => props.task.students.map(s => ({
    student: s, query: (s.student_name + ' ' + pinyin(s.student_name, { pattern: 'first', toneType: 'none', separator: '' })).toLowerCase(),
})))
const matching = computed(() => {
    const selected = groupStats.value.find(g => g.id === groupId.value)
    return searchIndex.value.filter(row => (!selected || selected.ids.has(row.student.student_id)) &&
        row.query.includes(keyword.value.trim().toLowerCase())).map(row => row.student)
})
const bulk = ref(false)
const keepPending = ref<number[]>([])
const pending = computed(() => matching.value.filter(student => student.status === 'pending'))
const toSubmit = computed(() => pending.value.filter(student => !keepPending.value.includes(student.student_id)))
const displayed = computed(() => {
    if (bulk.value) return pending.value
    return filter.value === 'all' ? matching.value : matching.value.filter(student => student.status === filter.value)
})
const filters = computed(() => [
    { value: 'all', label: '全部', count: matching.value.length },
    { value: 'pending', label: labels.pending, count: pending.value.length },
    { value: 'submitted', label: labels.submitted, count: matching.value.filter(student => student.status === 'submitted').length },
    { value: 'exempt', label: labels.exempt, count: matching.value.filter(student => student.status === 'exempt').length },
] as const)

function closeBulk() {
    bulk.value = false
    keepPending.value = []
}

watch([() => props.task.version, () => props.writable, keyword, groupId], () => {
    copyStatus.value = ''
    fallback.value = ''
    closeBulk()
})

async function copyPending() {
    const text = props.task.title + '待交名单（' + pending.value.length + ' 人）\n' + pending.value.map(s => s.student_name).join('、')
    try {
        await navigator.clipboard.writeText(text)
        copyStatus.value = '已复制'
    } catch { fallback.value = text }
}

function changeStatus(student: CollectionTaskStudent, status: CollectionStatus) {
    if (props.writable && !props.busy && status !== student.status) {
        emit('update', [{ student_id: student.student_id, status }])
    }
}

function collectRemaining() {
    if (!props.writable || props.busy || !bulk.value || !toSubmit.value.length) return
    emit('update', toSubmit.value.map(student => ({ student_id: student.student_id, status: 'submitted' })))
}
</script>

<template>
    <div class="roster">
        <div v-if="!bulk" class="lookup">
            <input v-model="keyword" type="search" placeholder="姓名或拼音首字母" aria-label="搜索作业名单" />
            <el-select v-if="groupStats.length" v-model="groupId" aria-label="当前小组提交进度">
                <el-option label="全部小组" :value="0" />
                <el-option v-for="group in groupStats" :key="group.id" :value="group.id!"
                    :label="group.name + ' · 已交 ' + group.submitted + '/' + group.required" />
            </el-select>
            <button type="button" class="ghost-button copy" :disabled="!pending.length || busy" @click="copyPending"
                :aria-label="copyStatus || '复制待交名单（' + pending.length + '）'">
                <i-ep-copy-document aria-hidden="true" /><span>
                {{ copyStatus || '复制待交名单（' + pending.length + '）' }}</span>
            </button>
        </div>
        <p v-if="copyStatus" class="copy-status" role="status">{{ copyStatus }}</p>
        <textarea v-if="fallback" :value="fallback" aria-label="请手动复制待交名单" readonly @focus="($event.target as HTMLTextAreaElement).select()" />
        <div v-if="!bulk" class="toolbar">
            <div class="filters" role="group" aria-label="筛选收交状态">
                <button v-for="item in filters" :key="item.value" type="button"
                    :aria-pressed="filter === item.value" @click="filter = item.value">
                    {{ item.label }} {{ item.count }}
                </button>
            </div>
            <button v-if="writable && pending.length && (filter === 'all' || filter === 'pending')" type="button" class="action-button"
                :disabled="busy" @click="bulk = true">批量收齐</button>
        </div>
        <div v-else class="bulk-panel">
            <p>勾选仍待交的学生。仅登记本次筛选内的 {{ pending.length }} 人，未勾选的记为已交。</p>
            <div class="bulk-actions">
                <button type="button" class="action-button" :disabled="busy" @click="closeBulk">取消</button>
                <button type="button" class="primary-button" :disabled="busy || !toSubmit.length" @click="collectRemaining">
                    {{ busy ? '登记中…' : '将 ' + toSubmit.length + ' 人记为已交' }}
                </button>
            </div>
        </div>
        <p v-if="!displayed.length" class="empty" role="status">
            {{ filter === 'pending' && !task.pending_count ? '这项作业已经收齐。' : '当前没有符合条件的学生。' }}
        </p>
        <ul v-else class="students">
            <li v-for="student in displayed" :key="student.student_id" class="student">
                <div class="student-info">
                    <strong>{{ student.student_name }}</strong>
                    <small v-if="student.awarded">已发积分</small>
                    <small v-else-if="student.award_revoked">奖励已撤回</small>
                    <small v-if="student.submitted_at">
                        <i-ep-circle-check-filled aria-hidden="true" />
                        {{ !task.due_at ? '已交' : Date.parse(student.submitted_at) > Date.parse(task.due_at) ? '补交' : '按时交' }}
                        {{ new Date(student.submitted_at).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}) }}
                    </small>
                </div>
                <label v-if="bulk" class="exception">
                    <input v-model="keepPending" type="checkbox" :value="student.student_id"
                        :disabled="busy" :aria-label="student.student_name + ' 保留待交'" />
                    保留待交
                </label>
                <el-select v-else-if="writable" :class="['status-select', student.status]" :model-value="student.status"
                    :aria-label="student.student_name + '的收交状态'" :disabled="busy"
                    @update:model-value="changeStatus(student, $event)">
                    <el-option v-for="(label, value) in labels" :key="value" :label="label" :value="value" />
                </el-select>
                <span v-else :class="['status', student.status]">{{ labels[student.status] }}</span>
            </li>
        </ul>
    </div>
</template>

<style scoped>
.lookup { display:flex; flex-wrap:wrap; align-items:center; gap:8px; min-width:0; }
.lookup input, textarea { min-height:44px; padding:7px 10px; flex:1 1 145px; min-width:0; border-radius:8px; background:var(--ta-surface-solid); border:1px solid var(--ta-line); color:var(--ta-text); }
.lookup input { font-size:16px; }
.lookup .el-select { flex:1 1 145px; min-width:0; }
.lookup :deep(.el-select__wrapper) { min-height:44px; }
.filters button { min-height:40px; font-size:14px; }
.roster { grid-template-columns:minmax(0,1fr); }
.student-info small svg { width:14px; height:14px; color:var(--ta-green); vertical-align:-2px; }
@media(prefers-reduced-motion:no-preference) {
    .student-info small svg { animation:submitted 200ms ease-out; }
    @keyframes submitted { from { transform:scale(.7); opacity:.3; } }
}
.copy-status { font-size:13px; color:var(--ta-green); margin:0; }
@media(min-width:521px) { .copy-status { display:none; } }
.copy svg { width:16px; height:16px; }
@media(max-width:520px) {
    .lookup { flex-wrap:nowrap; }
    .lookup .el-select { min-width:104px; }
    .lookup .copy { min-width:44px; padding:0!important; }
    .copy span { display:none; }
    .filters button { padding-inline:5px!important; }
    .roster .filters { gap:0; }
    .roster .filters button { font-size:13px; min-height:44px; }
    .roster .toolbar .action-button { font-size:13px; padding-inline:8px!important; }
    .roster.roster { gap:8px; }
}

.roster { display: grid; gap: 16px; min-width: 0; }
.toolbar, .bulk-panel, .filters, .bulk-actions, .student, .student-info, .exception {
    display: flex;
    align-items: center;
    gap: 8px;
}
.toolbar, .bulk-panel { justify-content: space-between; flex-wrap: wrap; }
.filters { flex-wrap: wrap; gap: 4px; }
.filters button {
    padding: 6px 10px;
    color: var(--ta-text-secondary);
    border: 1px solid transparent;
    border-radius: var(--ta-radius-small);
    background: transparent;
    cursor: pointer;
}
.filters button[aria-pressed="true"] { background: var(--ta-blue-soft); color: var(--ta-blue-hover); font-weight: 600; }
.bulk-panel { padding: 12px; border-radius: var(--ta-radius-small); background: var(--ta-blue-soft); }
p { margin: 0; color: var(--ta-text-secondary); font-size: 13px; }
.students { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(225px, 100%), 1fr)); gap: 8px; margin: 0; padding: 0; list-style: none; }
.student { justify-content: space-between; min-width: 0; padding: 10px 12px; border: 1px solid var(--ta-line); border-radius: var(--ta-radius-small); }
.student-info { min-width: 0; flex-wrap: wrap; }
.student-info strong { font-size: 14px; overflow-wrap: anywhere; }
.student-info small { color: var(--ta-text-secondary); }
.status, .exception { flex-shrink: 0; font-size: 13px; }
.status { padding: 4px 6px; border: 1px solid var(--ta-line); border-radius: var(--ta-radius-small); color: var(--status-color); background: var(--status-bg); }
.pending { --status-color: var(--ta-orange); --status-bg: var(--ta-orange-soft); }
.submitted { --status-color: var(--ta-green); --status-bg: var(--ta-green-soft); }
.exempt { --status-color: var(--ta-text-secondary); --status-bg: var(--ta-surface-muted); }
.status-select {
    flex: 0 0 92px;
    --el-input-text-color: var(--status-color);
    --el-fill-color-blank: var(--status-bg);
    --el-border-radius-base: var(--ta-radius-small);
}
.exception input { accent-color: var(--ta-blue); }
</style>
