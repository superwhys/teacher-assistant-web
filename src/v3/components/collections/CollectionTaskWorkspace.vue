<script setup lang="ts">
import { requestId as newRequestId } from '@/utils/requestId'
import { useAgentPage } from '@/v3/composables/useAgentPage'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { collectionTaskApi } from '@/api/collectionTask'
import { isApiRequestError } from '@/types/api'
import type { CollectionTaskDetail, CollectionTaskSummary, CollectionUpdate } from '@/types/collectionTask'
import type { StudentGroupDTO } from '@/types/student'
import CollectionFollowUp from './CollectionFollowUp.vue'
import CollectionTaskRoster from './CollectionTaskRoster.vue'
import CollectionAwardButton from './CollectionAwardButton.vue'

const props = defineProps<{
    classId: number; semesterId: number; writable: boolean; groups?: StudentGroupDTO[]
    initialId?: number; showPending?: boolean; userId?: string
}>()
const followUp = ref(false)
const pendingFilter = ref(Boolean(props.showPending))
const due = ref('')
const savedTemplates = ref<string[]>([])
const templateKey = 'ta:collection-templates:' + props.userId + ':' + props.classId
try {
    const stored: unknown = JSON.parse(localStorage.getItem(templateKey) || '[]')
    if (Array.isArray(stored)) savedTemplates.value = stored.filter(s => typeof s === 'string')
} catch { /* 浏览器禁用存储时仍可复用近期作业。 */ }
const tasks = ref<CollectionTaskSummary[]>([])
const activeId = ref<number | null>(null)
const detail = ref<CollectionTaskDetail | null>(null)
useAgentPage(() => ({
    semester: props.semesterId,
    task: followUp.value ? undefined : detail.value?.id,
    label: followUp.value ? undefined : detail.value?.title,
}))

const listLoading = ref(true)
const detailLoading = ref(false)
const listError = ref('')
const detailError = ref('')
const updateError = ref('')
const saving = ref(false)
const creating = ref(false)
const showCreate = ref(false)
const title = ref('')
const createError = ref('')
const templateOptions = computed(() => [...new Set([...savedTemplates.value, ...tasks.value.map(task => task.title)])])
const progress = computed(() => {
    if (!detail.value) return 0
    const total = detail.value.pending_count + detail.value.submitted_count
    return total ? Math.round(detail.value.submitted_count / total * 100) : 100
})
function toggleTemplate() {
    const value = title.value.trim()
    if (!value) return
    const next = savedTemplates.value.includes(value) ? savedTemplates.value.filter(name => name !== value) : [value, ...savedTemplates.value]
    try {
        localStorage.setItem(templateKey, JSON.stringify(next))
        savedTemplates.value = next
    } catch { createError.value = '无法保存本机模板' }
}
const createdDate = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' })

let active = true
let detailRequest = 0
let createIntent: { title: string; id: string; due: string } | null = null

onBeforeUnmount(() => { active = false })
watch(() => props.writable, writable => {
    if (!writable) showCreate.value = false
})

function applyDetail(task: CollectionTaskDetail) {
    if (!active || task.id !== activeId.value || (detail.value && task.version < detail.value.version)) return
    detail.value = task
    const index = tasks.value.findIndex(item => item.id === task.id)
    if (index >= 0) tasks.value[index] = task
}

async function openTask(id: number, pending = false) {
    followUp.value = false
    pendingFilter.value = pending
    const request = ++detailRequest
    activeId.value = id
    detail.value = null
    detailError.value = ''
    updateError.value = ''
    detailLoading.value = true
    try {
        const { data } = await collectionTaskApi.detail(props.classId, id, props.semesterId)
        if (active && request === detailRequest) applyDetail(data)
    } catch (error) {
        if (active && request === detailRequest) detailError.value = error instanceof Error ? error.message : '读取名单失败'
    } finally {
        if (active && request === detailRequest) detailLoading.value = false
    }
}

async function loadTasks() {
    listLoading.value = true
    listError.value = ''
    try {
        const { data } = await collectionTaskApi.list(props.classId, props.semesterId)
        if (!active) return
        tasks.value = data.tasks
        const target = tasks.value.find(task => task.id === props.initialId)
        if (target) void openTask(target.id, !!props.showPending)
        else if (tasks.value[0]) void openTask(tasks.value[0].id)
    } catch (error) {
        if (active) listError.value = error instanceof Error ? error.message : '读取作业列表失败'
    } finally {
        if (active) listLoading.value = false
    }
}

async function createTask() {
    const name = title.value.trim()
    if (!active || !props.writable || creating.value || saving.value) return
    if (!name || [...name].length > 100) {
        createError.value = '请输入 1 至 100 个字的作业名称'
        return
    }
    creating.value = true
    createError.value = ''
    try {
        if (createIntent?.title !== name || createIntent.due !== due.value) {
            createIntent = { title: name, due: due.value, id: newRequestId() }
        }
        const { data } = await collectionTaskApi.create(props.classId, {
            title: name, semester_id: props.semesterId, client_request_id: createIntent.id,
            ...(due.value ? { due_at: new Date(due.value).toISOString() } : {}),
        })
        if (!active) return
        ++detailRequest
        activeId.value = data.id
        detail.value = data
        detailLoading.value = false
        detailError.value = ''
        updateError.value = ''
        tasks.value = [data, ...tasks.value.filter(task => task.id !== data.id)]
        showCreate.value = false
        title.value = ''
        due.value = ''
        pendingFilter.value = false
        createIntent = null
    } catch (error) {
        if (active) createError.value = error instanceof Error ? error.message : '创建作业失败，可重试'
    } finally {
        if (active) creating.value = false
    }
}

async function updateStudents(updates: CollectionUpdate[]) {
    const task = detail.value
    if (!active || !props.writable || !task || !updates.length || saving.value || creating.value) return
    saving.value = true
    updateError.value = ''
    try {
        const { data } = await collectionTaskApi.update(props.classId, task.id, {
            semester_id: props.semesterId, version: task.version, updates,
        })
        applyDetail(data)
    } catch (error) {
        if (!active || task.id !== activeId.value) return
        if (isApiRequestError(error) && error.code === 100409) {
            await openTask(task.id)
            if (active && task.id === activeId.value) updateError.value = '名单已更新，请核对最新状态后重新登记。'
        } else {
            updateError.value = error instanceof Error ? error.message : '登记失败，请重试'
        }
    } finally {
        if (active) saving.value = false
    }
}

void loadTasks()
</script>

<template>
    <nav class="task-tabs" aria-label="查看方式">
        <button type="button" :aria-pressed="!followUp" :disabled="creating || saving" @click="followUp = false">按作业登记</button>
        <button type="button" :aria-pressed="followUp" :disabled="creating || saving" @click="followUp = true">按学生跟进</button>
    </nav>
    <CollectionFollowUp v-if="followUp" :class-id="classId" :semester-id="semesterId" :tasks="tasks" @open="openTask($event, true)" />
    <div v-else class="workspace">
        <section class="task-list" aria-label="作业列表">
            <header>
                <h2>作业列表</h2>
                <el-select v-if="tasks.length" class="mobile-tasks" aria-label="切换作业" :model-value="activeId"
                    :disabled="saving || creating" @change="openTask">
                    <el-option v-for="task in tasks" :key="task.id" :value="task.id"
                        :label="task.title + ' · ' + task.pending_count + ' 人待交'" />
                </el-select>
                <button v-if="writable && !showCreate" type="button" class="action-button"
                    :disabled="listLoading || !!listError || saving" @click="showCreate = true">新建作业</button>
            </header>
            <form v-if="showCreate && writable" class="create-form" @submit.prevent="createTask">
                <el-select v-if="templateOptions.length" aria-label="复用作业" :disabled="creating"
                    :model-value="templateOptions.includes(title) ? title : ''" :empty-values="[null, undefined]" @change="title = $event">
                    <el-option label="从模板或近期作业选择" value="" />
                    <el-option v-for="name in templateOptions" :key="name" :value="name"
                        :label="savedTemplates.includes(name) ? '★ ' + name : name" />
                </el-select>
                <label for="collection-title">作业名称</label>
                <input id="collection-title" v-model="title" required maxlength="100"
                    placeholder="例如：周五口算本" :disabled="creating" />
                <button v-if="title.trim()" type="button" class="template-action" :disabled="creating" @click="toggleTemplate">
                    {{ savedTemplates.includes(title.trim()) ? '移除本机模板' : '保存为本机模板' }}
                </button>
                <label for="collection-deadline">截止时间（可选）</label>
                <input id="collection-deadline" v-model="due" type="datetime-local" :disabled="creating" />
                <p v-if="createError" class="error" role="alert">{{ createError }}</p>
                <div class="form-actions">
                    <button type="button" class="action-button" :disabled="creating" @click="showCreate = false">收起</button>
                    <button type="submit" class="primary-button" :disabled="creating || saving || !title.trim()">
                        {{ creating ? '创建中…' : '创建清单' }}
                    </button>
                </div>
            </form>
            <p v-if="listLoading" role="status">正在读取作业…</p>
            <div v-else-if="listError" class="error" role="alert">
                {{ listError }} <button class="action-button" type="button" @click="loadTasks">重试</button>
            </div>
            <p v-else-if="!tasks.length" role="status">本学期还没有收交清单。</p>
            <div v-else class="task-items">
                <button v-for="task in tasks" :key="task.id" type="button" class="task-item"
                    :aria-pressed="task.id === activeId" :disabled="saving || creating" @click="task.id !== activeId && openTask(task.id)">
                    <strong>{{ task.title }}</strong>
                    <span><time :datetime="task.created_at">{{ createdDate.format(new Date(task.created_at)) }}</time>
                        · {{ task.pending_count ? task.pending_count + ' 人待交' : '已收齐' }}</span>
                </button>
            </div>
        </section>

        <section v-if="activeId" class="task-detail" aria-label="作业登记">
            <p v-if="detailLoading" role="status">正在读取收交名单…</p>
            <div v-else-if="detailError" class="error" role="alert">
                {{ detailError }} <button class="action-button" type="button" @click="openTask(activeId)">重试</button>
            </div>
            <template v-else-if="detail">
                <header class="detail-header">
                    <h2>{{ detail.title }}</h2>
                    <CollectionAwardButton v-if="writable" :key="[classId, semesterId, detail.id].join(':')"
                        :class-id="classId" :semester-id="semesterId" :task="detail" :disabled="saving || creating"
                        @updated="applyDetail" @reload="openTask(detail.id)" />
                </header>
                <div class="progress">
                    <strong>完成 {{ progress }}%</strong>
                    <span class="track" role="progressbar" aria-label="作业完成率" :aria-valuenow="progress"><span :style="{ transform: 'scaleX(' + progress / 100 + ')' }"></span></span>
                    <small v-if="detail.due_at">
                        {{ new Date(detail.due_at).toLocaleString('zh-CN') }} 截止
                        <strong v-if="detail.pending_count && Date.parse(detail.due_at) < Date.now()" class="error"> · 已逾期</strong>
                    </small>
                </div>
                <p v-if="updateError" class="error" role="alert">{{ updateError }}</p>
                <CollectionTaskRoster :key="detail.id" :initial-pending="pendingFilter" :groups="groups" :task="detail" :writable="writable" :busy="saving || creating"
                    @update="updateStudents" />
            </template>
        </section>
    </div>
</template>

<style scoped>
.task-tabs, .progress { display:flex; flex-wrap:wrap; gap:8px; align-items:center; }
.task-tabs button,.template-action { cursor:pointer; color:var(--ta-text-secondary); padding:9px 12px; min-height:42px; border:0; background:transparent; border-radius:9px; }
.task-tabs button[aria-pressed=true],.template-action { background:var(--ta-blue-soft); color:var(--ta-blue); }
.template-action { font-size:13px; }
.mobile-tasks { display:none; }
.progress { font-size:14px; color:var(--ta-blue); }
.progress small { color:var(--ta-text-secondary); font-size:13px; }
.track { min-width:90px; flex:1; height:8px; border-radius:6px; background:var(--ta-line); overflow:hidden; }
.track span { display:block; height:100%; background:var(--ta-blue); transform-origin:left; transition:transform 210ms cubic-bezier(.23,1,.32,1); }
.task-list :deep(.el-select__wrapper) { min-height:44px; }
.workspace input { min-width:0; max-width:100%; padding:7px 9px; min-height:44px; background:var(--ta-surface-solid); color:var(--ta-text); border:1px solid var(--ta-line-strong); border-radius:8px; }
.workspace {
    display: grid;
    grid-template-columns: minmax(230px, 1fr) minmax(0, 2.5fr);
    align-items: start;
    gap: 16px;
}
.task-list, .task-detail {
    display: grid;
    min-width: 0;
    gap: 16px;
    padding: 20px;
    border: 1px solid var(--ta-line);
    border-radius: var(--ta-radius-large);
    background: var(--ta-surface);
}
header, .form-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 8px;
}
h2, p { margin: 0; }
h2 { font-size: 18px; overflow-wrap: anywhere; }
p, .task-item span { font-size: 13px; color: var(--ta-text-secondary); }
.error { color: var(--ta-red); }
.create-form, .task-items { display: grid; gap: 8px; }
.create-form label { font-size: 13px; font-weight: 600; }
.create-form input {
    width: 100%;
    box-sizing: border-box;
    padding: 8px 10px;
    border: 1px solid var(--ta-line-strong);
    border-radius: var(--ta-radius-small);
}
.form-actions { justify-content: flex-end; }
.task-items { max-height: 60vh; overflow-y: auto; }
.task-item {
    display: grid;
    gap: 4px;
    padding: 10px 12px;
    text-align: left;
    color: var(--ta-text);
    border: 1px solid transparent;
    border-radius: var(--ta-radius-small);
    background: var(--ta-surface-muted);
    cursor: pointer;
}
.task-item strong { overflow-wrap: anywhere; }
.task-item[aria-pressed="true"] { border-color: var(--ta-blue); background: var(--ta-blue-soft); }
@media (max-width: 850px) {
    .workspace { grid-template-columns: minmax(0, 1fr); }
    .task-items,.task-list header h2 { display:none; }
    .mobile-tasks { display:block; flex:1; min-width:0; }
    .task-list, .task-detail { padding:12px; gap:12px; }
    .task-list header { flex-wrap:nowrap; }
    .task-list header:empty { display:none; }
    .workspace { gap:10px; }
}
</style>
