<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { CollectionStudentStats, CollectionTaskSummary } from '@/types/collectionTask'
import { collectionTaskApi } from '@/api/collectionTask'

const props = defineProps<{ classId: number; semesterId: number; tasks: CollectionTaskSummary[] }>()
defineEmits<{ open: [id: number] }>()
const keyword = ref('')
const pendingOnly = ref(false)
const rows = ref<CollectionStudentStats[]>([])
const loading = ref(false)
const failed = ref(false)
const list = computed(() => rows.value.filter(item => item.name.includes(keyword.value.trim()) &&
    (!pendingOnly.value || item.pending_ids.length)).sort((a,b) => b.pending_ids.length - a.pending_ids.length || a.student_id - b.student_id))
const names = computed(() => new Map(props.tasks.map(task => [task.id, task.title])))
let active = true

async function load() {
    loading.value = true
    failed.value = false
    try {
        const { data } = await collectionTaskApi.summary(props.classId, props.semesterId)
        if (active) rows.value = data.students
    } catch {
        failed.value = true
    } finally {
        loading.value = false
    }
}
void load()
onBeforeUnmount(() => { active = false })
</script>

<template>
    <section class="follow-up">
        <div class="toolbar">
            <input v-model="keyword" type="search" placeholder="按姓名查询" aria-label="按姓名查询作业" />
            <label><input type="checkbox" v-model="pendingOnly" />只看有待交的学生</label>
        </div>
        <p v-if="loading" role="status">正在核对本学期作业…</p>
        <p v-else-if="failed" role="alert">加载失败 <button type="button" class="ghost-button" @click="load">重试</button></p>
        <p v-else-if="!list.length">没有符合条件的作业记录。</p>
        <article v-for="s in list" :key="s.student_id">
            <header>
                <strong>{{ s.name }}</strong>
                <span>已交 {{ s.submitted }} / {{ s.required }}</span>
                <span v-if="s.required">完成率 {{ Math.round(s.submitted / s.required * 100) }}%</span>
                <span v-if="s.late">补交 {{ s.late }} 份</span>
                <em v-if="s.consecutive_pending >= 2">连续 {{ s.consecutive_pending }} 份待交</em>
            </header>
            <div v-if="s.pending_ids.length" class="pending">
                <button v-for="id in s.pending_ids" :key="id" type="button" @click="$emit('open', id)">
                    {{ names.get(id) || '作业 ' + id }} →
                </button>
            </div>
        </article>
    </section>
</template>

<style scoped>
.follow-up { padding:16px; background:var(--ta-surface); border-radius:14px; border:1px solid var(--ta-line); }
article { padding:16px 0; border-bottom:1px solid var(--ta-line); }
article:last-child { border:0; }
.toolbar, header, .pending, label { display:flex; align-items:center; gap:8px 14px; flex-wrap:wrap; }
label, header { font-size:14px; color:var(--ta-text-secondary); }
input[type=search] { width:min(100%,340px); padding:8px 10px; color:var(--ta-text); background:var(--ta-surface-muted); border:1px solid var(--ta-line); border-radius:9px; min-height:44px; }
strong { color:var(--ta-text); font-size:16px; }
em { font-style:normal; color:var(--ta-red); }
.pending { margin-top:9px; gap:6px; }
.pending button { border:0; border-radius:8px; background:var(--ta-orange-soft); color:var(--ta-orange); cursor:pointer; font-size:14px; min-height:40px; padding:8px 12px; overflow-wrap:anywhere; }
</style>
