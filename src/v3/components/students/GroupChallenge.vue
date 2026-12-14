<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount } from 'vue'
import ClassGoalProgress from '../ClassGoalProgress.vue'
import { classroomApi } from '@/api/classroom'
import type { ClassroomActivity, ClassroomPeriod } from '@/types/classroom'
import { groupResults } from '@/utils/classroom'

const props = defineProps<{
    classId: number; semesterId: number
    groups: {id?: number; name?: string}[]
    hasLesson: boolean
    inClass: boolean
    refresh: number
}>()
const period = ref<ClassroomPeriod>(props.hasLesson ? 'lesson' : 'week')
const average = ref(false)
const stats = ref<ClassroomActivity>()
const failed = ref(false)
const rows = computed(() => groupResults(stats.value?.students ?? [], average.value))
const maxScore = computed(() => Math.max(1, ...rows.value.map(row => Math.abs(row.value))))
const leaders = computed(() => {
    const high = rows.value[0]?.value ?? 0
    if (high <= 0) return ''
    return rows.value.filter(row => row.value === high)
        .map(row => props.groups.find(g => g.id === row.id)?.name || '小组 ' + row.id).join('、')
})
let seq = 0

async function refresh() {
    const version = ++seq
    try {
        const { data } = await classroomApi.activity(props.classId, props.semesterId, period.value)
        if (seq === version) {
            stats.value = data
            failed.value = false
        }
    } catch {
        if (seq === version) failed.value = true
    }
}

watch([period, () => props.classId, () => props.semesterId], () => {
    stats.value = undefined
    void refresh()
}, { immediate: true })
watch(() => props.refresh, refresh)
watch(() => props.hasLesson, available => {
    if (available) period.value = 'lesson'
    else if (period.value === 'lesson') period.value = 'week'
})
const poll = setInterval(() => { if (!document.hidden) void refresh() }, 15000)
onBeforeUnmount(() => { seq++; clearInterval(poll) })
</script>

<template>
    <section class="competition">
        <div class="choices">
            <h2>小组积分 PK</h2>
            <el-select aria-label="比赛周期" v-model="period">
                <el-option v-if="hasLesson" value="lesson" :label="inClass ? '本节课' : '上节课'" />
                <el-option label="今天" value="today" />
                <el-option label="本周" value="week" />
                <el-option label="本月" value="month" />
            </el-select>
            <button type="button" :aria-pressed="!average" @click="average = false">总分</button>
            <button type="button" :aria-pressed="average" @click="average = true">人均</button>
        </div>
        <p v-if="failed" role="alert">小组得分更新失败 <button type="button" @click="refresh">重新加载</button></p>
        <p v-else-if="!stats" role="status">正在统计得分…</p>
        <p v-else-if="!rows.length">先在学生管理中为学生分组，即可开始小组比赛。</p>
        <div v-else class="standings">
            <ClassGoalProgress :data="stats" />
            <div v-if="leaders" class="winners" role="status">
                <i-ep-trophy aria-hidden="true" /> {{ period === 'lesson' && !inClass ? '本节获胜' : '目前领先' }} · {{ leaders }}
            </div>
            <div v-for="(row, index) in rows" :key="row.id" class="team" :class="{ leading: row.value > 0 && row.value === rows[0]?.value }">
                <span class="rank">{{ rows.findIndex(r => r.value === row.value) + 1 }}</span>
                <div class="team-name">
                    <strong>{{ groups.find(g => g.id === row.id)?.name || '第 ' + (index + 1) + ' 组' }}</strong>
                    <small>{{ row.count }} 人</small>
                </div>
                <div class="track"><span :style="{ transform: 'scaleX(' + Math.abs(row.value) / maxScore + ')' }" :class="{ negative: row.value < 0 }" /></div>
                <strong>{{ row.value }} 分</strong>
            </div>
            <small>按当前小组成员的规则加减分统计，每 15 秒更新。</small>
        </div>
    </section>
</template>

<style scoped>
.winners { color:var(--ta-orange); display:flex; gap:8px; align-items:center; font-size:18px; font-weight:650; overflow-wrap:anywhere; }
.winners svg { width:22px; height:22px; flex:none; }
@media(prefers-reduced-motion:no-preference) {
    .winners svg { animation:reveal-cup 280ms ease-out; }
    @keyframes reveal-cup { from { opacity:0; transform:translateY(6px) scale(.9); } }
}
:global(html.ta-projecting .competition .winners) { font-size:clamp(22px,2vw,38px); }
:global(html.ta-projecting .competition .team strong) { font-size:clamp(20px,2vw,36px); }
.competition { display:grid; gap:20px; padding:clamp(12px,2vw,30px); border:1px solid var(--ta-line); background:var(--ta-surface); border-radius:16px; }
.choices { display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
h2 { margin:0 auto 0 0; font-size:21px; }
.choices .el-select { width:100px; }
.choices :deep(.el-select__wrapper) { min-height:44px; }
button { background:var(--ta-surface); border:1px solid var(--ta-line); min-height:44px; border-radius:9px; padding:0 12px; font-size:14px; color:var(--ta-text); cursor:pointer; }
button[aria-pressed=true] { color:var(--ta-blue); background:var(--ta-blue-soft); border-color:currentColor; }
.standings { display:grid; gap:18px; }
.team { display:grid; grid-template-columns:auto minmax(100px,22%) 1fr minmax(90px,auto); align-items:center; gap:14px; font-size:clamp(16px,1.7vw,28px); }
.team-name { display:grid; gap:2px; overflow-wrap:anywhere; }
small { color:var(--ta-text-secondary); font-size:13px; }
.rank { width:2em; height:2em; display:grid; place-items:center; border-radius:50%; background:var(--ta-surface-muted); color:var(--ta-text-secondary); }
.leading .rank { background:var(--ta-orange-soft); color:var(--ta-orange); }
.team > strong { text-align:right; font-variant-numeric:tabular-nums; }
.track { background:var(--ta-surface-muted); border-radius:24px; overflow:hidden; height:16px; }
.track span { display:block; height:100%; background:var(--ta-blue); transform-origin:left; transition:transform 220ms cubic-bezier(.23,1,.32,1); }
.track span.negative { background:var(--ta-red); }
@media(max-width:600px) {
    h2 { width:100%; }
    .team { grid-template-columns:auto 1fr auto; gap:6px 12px; }
    .track { grid-area:2/2/3/4; height:10px; }
}
</style>
