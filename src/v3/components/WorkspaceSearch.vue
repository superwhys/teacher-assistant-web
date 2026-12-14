<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { useRouter } from "vue-router"
import { pinyin } from "pinyin-pro"
import { pointsManager } from "@/managers/points"
import { studentManager } from "@/managers/student"
import { mallApi } from "@/api/mall"
import { useSessionStore } from "@/stores/sessionStore"
import { useCacheStore } from "@/stores/cacheStore"
import AppDialogShell from "./AppDialogShell.vue"

const props = defineProps<{ classId: number | null }>()
const emit = defineEmits<{ close: [] }>()
const session = useSessionStore()
const cache = useCacheStore()
const router = useRouter()
const searchInput = ref<HTMLInputElement>()
const keyword = ref("")
const active = ref(0)
const loading = ref(false)
const failed = ref(false)
type Result = { kind: string; label: string; path: string; initials?: string }
const records = ref<Result[]>([])
const entries = computed(() => [
    { kind: '课堂', label: '课堂模式 · 选人评分与连续点评', path: '/students/classroom' },
    ...(!session.isCommonSubscription && session.supportsStudentGroups ? [
        { kind: '课堂', label: '班级座位表', path: '/students/classroom?mode=seats' },
        ...(session.canAccess('/dashboard') ? [{ kind: '课堂', label: '小组积分 PK', path: '/students/classroom?mode=pk' }] : []),
    ] : []),
    { kind: '课堂', label: '随机点名', path: '/tools/rollcall' },
    { kind: '课堂', label: '倒计时', path: '/tools/timer' },
    { kind: '课堂', label: '作业收交清单', path: '/students/collection-tasks' },
    { kind: '课堂', label: '班级抽奖', path: '/tools/lottery' },
    { kind: '积分', label: '积分记录', path: '/points?tab=records' },
    ...(!session.isCommonSubscription ? [{ kind: '积分', label: '积分排行榜', path: '/points?tab=ranking' }] : []),
    { kind: '积分', label: '规则管理', path: '/points?tab=rules' },
    { kind: '工作台', label: '开通 / 续费', path: '/subscription' },
    ...session.sidebar.map(menu => ({ kind: '导航', label: menu.name, path: '/' + menu.route_key })),
])
const matches = computed(() => {
    const query = keyword.value.trim().toLowerCase()
    const results: Result[] = [...entries.value, ...(query ? records.value : [])]
    return results.filter(item => session.canAccess(item.path) &&
        (!query || item.label.toLowerCase().includes(query) || item.initials?.includes(query))).slice(0, 30)
})
let generation = 0

async function load() {
    const classId = props.classId
    const version = ++generation
    records.value = []
    failed.value = false
    loading.value = true
    const jobs: Promise<Result[]>[] = []
    if (classId && session.canAccess('/students')) jobs.push(studentManager.list(classId).then(rows => rows.flatMap(s =>
        s.id && s.name ? [{ kind: '学生', label: s.name, initials: pinyin(s.name, { pattern: 'first', toneType: 'none', separator: '' }).toLowerCase(),
            path: '/students?student=' + s.id }] : [])))
    if (session.canAccess('/points')) jobs.push(pointsManager.listRuleGroups().then(groups =>
        groups.flatMap(group => (group.rules ?? []).map(r => ({ kind: '积分规则', label: r.name || '未命名规则',
            path: '/points?tab=rules&group=' + group.id + '&rule=' + r.id })))))
    if (session.canAccess('/shop')) jobs.push(mallApi.listPrizes().then(({ data }) =>
        (data.items ?? []).map(p => ({ kind: '奖品', label: p.name || '未命名奖品', path: '/shop?prize=' + p.id }))))
    const settled = await Promise.allSettled(jobs)
    if (version !== generation) return
    records.value = settled.flatMap(result => result.status === "fulfilled" ? result.value : [])
    failed.value = settled.some(result => result.status === "rejected")
    loading.value = false
}

watch([() => props.classId, () => cache.profile?.id, () => cache.getActiveSemesterId()], load, { immediate: true })
onBeforeUnmount(() => { generation++ })
watch(keyword, () => { active.value = 0 })
function move(direction: number) {
    const count = matches.value.length
    if (count) {
        active.value = (active.value + direction + count) % count
        document.getElementById('search-result-' + active.value)?.scrollIntoView({ block: 'nearest' })
    }
}
function open(item?: Result) {
    if (!item || !session.canAccess(item.path)) return
    emit('close')
    if (router.currentRoute.value.path === '/students/classroom' && item.path.split('?')[0] === '/students/classroom') {
        void router.replace(item.path)
    } else {
        void router.push(item.path)
    }
}
</script>

<template>
    <AppDialogShell :model-value="true" title="全局搜索" width="550px" @opened="searchInput?.focus({ preventScroll: true })"
        @update:model-value="!$event && emit('close')">
        <div class="workspace-search">
            <input ref="searchInput" type="search" placeholder="搜索学生、规则、奖品和工具" v-model="keyword" aria-label="全局搜索关键词"
                @keydown.down.prevent="move(1)" @keydown.up.prevent="move(-1)" @keydown.enter.prevent="!$event.isComposing && open(matches[active])" />
            <p v-if="failed" role="alert">部分内容加载失败 <button type="button" @click="load">重试</button></p>
            <p v-if="!matches.length" role="status">{{ loading ? '正在查询…' : '没有匹配的结果' }}</p>
            <button v-for="(item, index) in matches" :id="'search-result-' + index" :key="item.path" type="button"
                :class="{ active: index === active }" @mouseenter="active = index" @click="open(item)">
                <span>{{ item.kind }}</span>{{ item.label }}<i-ep-arrow-right aria-hidden="true" />
            </button>
        </div>
    </AppDialogShell>
</template>

<style scoped>
.workspace-search { display: grid; gap: 4px; }
input { width: 100%; min-height: 46px; padding: 10px 12px; color: var(--ta-text); border: 1px solid var(--ta-line-strong); border-radius: 9px; background: var(--ta-surface-muted); font-size: 16px; }
button { border: 0; display: flex; align-items: center; gap: 12px; padding: 10px; min-height: 44px; border-radius: 8px; color: var(--ta-text); background: transparent; font-size: 14px; cursor: pointer; overflow-wrap: anywhere; text-align: left; }
button.active { background: var(--ta-blue-soft); color: var(--ta-blue); }
button span { font-size: 12px; color: var(--ta-text-secondary); min-width: 50px; }
button svg { margin-left: auto; width: 15px; flex: none; }
p { color: var(--ta-text-secondary); }
</style>
