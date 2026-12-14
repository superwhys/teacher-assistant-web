<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { collectionTaskApi } from '@/api/collectionTask'
import type { CollectionTaskSummary } from '@/types/collectionTask'

const props = defineProps<{ classId: number; semesterId: number; refresh: number }>()
const tasks = ref<CollectionTaskSummary[]>([])
const loading = ref(false)
const failed = ref(false)
const retry = ref(0)
const dueTime = (task: CollectionTaskSummary) => task.due_at ? Date.parse(task.due_at) : Number.MAX_SAFE_INTEGER
const pending = computed(() => tasks.value.filter(task => task.pending_count > 0).sort((a, b) => dueTime(a) - dueTime(b)))
watch([() => props.classId, () => props.semesterId, retry, () => props.refresh], async ([id, semester], previous, onCleanup) => {
    let current = true
    onCleanup(() => { current = false })
    if (id !== previous[0] || semester !== previous[1]) tasks.value = []
    loading.value = true
    failed.value = false
    try {
        const { data } = await collectionTaskApi.list(id, semester)
        if (current) tasks.value = data.tasks ?? []
    } catch {
        if (current) failed.value = true
    } finally {
        if (current) loading.value = false
    }
}, { immediate: true })
</script>
<template>
    <section class="home-tasks">
        <header>
            <h2>待收作业 <small v-if="pending.length">{{ pending.length }} 份</small></h2>
            <RouterLink to="/students/collection-tasks">全部清单 →</RouterLink>
        </header>
        <p v-if="failed" role="alert">作业加载失败 <button type="button" class="ghost-button" @click="retry++">重试</button></p>
        <p v-else-if="loading && !tasks.length" role="status">正在读取作业…</p>
        <p v-else-if="!pending.length">{{ tasks.length ? '作业已全部收齐' : '本学期尚未创建作业' }}</p>
        <div v-else class="task-links">
            <RouterLink v-for="task in pending.slice(0,3)" :key="task.id" :to="{path:'/students/collection-tasks',query:{task:task.id,filter:'pending'}}">
                <span>{{ task.title }}</span>
                <strong :class="{ late: dueTime(task) < Date.now() }">{{ dueTime(task) < Date.now() ? '已逾期 · ' : '' }}{{ task.pending_count }} 人待交</strong>
            </RouterLink>
        </div>
    </section>
</template>
<style scoped>
.home-tasks { display:grid; gap:12px; border-radius:14px; background:var(--ta-surface); padding:16px 20px; border:1px solid var(--ta-line); }
header,.task-links a { display:flex; align-items:center; justify-content:space-between; gap:12px; }
h2,p { margin:0; }
h2 { font-size:16px; }
small,p { font-size:13px; color:var(--ta-text-secondary); font-weight:400; }
a { color:var(--ta-blue); text-decoration:none; font-size:14px; }
.task-links { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(225px,100%),1fr)); gap:10px; }
.task-links a { padding:12px; border-radius:9px; color:var(--ta-text); background:var(--ta-surface-muted); }
.task-links a:hover { background:var(--ta-blue-soft); }
.task-links span { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
strong.late { color:var(--ta-red); }
strong { color:var(--ta-orange); flex:none; font-weight:550; }
@media(max-width:660px){.home-tasks{ padding:12px; gap:6px; }.task-links{gap:5px;}}
</style>
