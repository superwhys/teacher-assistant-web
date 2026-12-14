<script setup lang="ts">
import { computed, ref } from 'vue'
import type { LedgerFilter } from '@/utils/ledger'
import SemesterFilter from '../SemesterFilter.vue'

const filter = defineModel<LedgerFilter>({ required: true })
const expanded = ref(false)
const extraCount = computed(() => [filter.value.group, filter.value.rule, filter.value.source, filter.value.semester].filter(Boolean).length)
defineProps<{
    studentName?: string
    groups: {id: number; name: string}[]
    rules: {id: number; name: string; groupName: string}[]
    classId: number
    semesterId: number
    allowShop: boolean
}>()
defineEmits<{ reset: [] }>()
</script>

<template>
    <section class="ledger-filters" aria-label="积分筛选">
        <el-select v-model="filter.period" class="period-filter" aria-label="日期范围" size="large">
            <el-option label="全学期" value="all" />
            <el-option label="今天" value="today" />
            <el-option label="本周" value="week" />
            <el-option label="本月" value="month" />
            <el-option label="自定义日期" value="custom" />
        </el-select>
        <button type="button" class="more" :aria-expanded="expanded" aria-controls="ledger-extra" @click="expanded = !expanded">
            <i-ep-filter aria-hidden="true" />{{ expanded ? '收起筛选' : '更多筛选' }}{{ extraCount ? ' · ' + extraCount : '' }}
        </button>
        <div v-if="filter.period === 'custom'" class="dates">
            <input v-model="filter.from" aria-label="开始日期" type="date" :max="filter.to" />
            <input v-model="filter.to" aria-label="结束日期" type="date" :min="filter.from" />
        </div>
        <button v-if="filter.student" type="button" class="student-filter" @click="filter.student = 0">{{ studentName || '学生 #' + filter.student }} ×</button>
        <div id="ledger-extra" class="extra" :class="{ expanded }">
            <el-select v-model="filter.source" aria-label="积分来源" size="large">
                <el-option label="全部来源" :value="0" />
                <el-option label="课堂规则" :value="2" />
                <el-option v-if="allowShop" label="商城" :value="1" />
                <el-option label="导入" :value="3" />
            </el-select>
            <el-select v-model="filter.rule" class="rule-filter" aria-label="积分项" size="large" placement="bottom-end">
                <el-option label="全部积分项" :value="0" />
                <el-option v-for="rule in rules" :key="rule.id" :value="rule.id"
                    :label="rule.groupName ? rule.groupName + ' / ' + rule.name : rule.name" />
            </el-select>
            <el-select v-if="groups.length" v-model="filter.group" aria-label="筛选小组" size="large">
                <el-option label="全部小组" :value="0" />
                <el-option v-for="group in groups" :key="group.id" :value="group.id" :label="group.name" />
            </el-select>
            <SemesterFilter :class-id="classId" :current="semesterId" v-model="filter.semester" />
            <button type="button" class="ghost-button" @click="$emit('reset')">重置筛选</button>
        </div>
    </section>
</template>

<style scoped>
.more { display:none; }
.student-filter,.more { min-height:40px; border:0; color:var(--ta-blue); background:var(--ta-blue-soft); border-radius:8px; cursor:pointer; overflow-wrap:anywhere; font-size:14px; padding-inline:10px; }
.extra { display:contents; }
.ledger-filters { margin-bottom:12px; }
.ledger-filters,.dates { display:flex; align-items:center; gap:8px; flex-wrap:wrap; min-width:0; }
input { min-width:0; max-width:240px; min-height:40px; font-size:14px; padding:7px 10px; color:var(--ta-text); background:var(--ta-surface-solid); border:1px solid var(--ta-line-strong); border-radius:8px; }
@media(min-width:661px) {
    .el-select { width:116px; }
    .period-filter { width:128px; }
    .rule-filter { width:176px; }
}
@media(max-width:660px) {
    .more { display:flex; align-items:center; justify-content:center; gap:5px; }
    .more svg { width:16px; height:16px; }
    .extra:not(.expanded) { display:none; }
    .ledger-filters { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); }
    .dates,.student-filter { grid-column:1 / -1; }
    .ledger-filters :deep(.semester-filter) { display:contents; }
    .ledger-filters :deep(.el-select) { width:100%; min-width:0; }
    .ledger-filters :deep(.el-select__wrapper) { min-height:44px; padding-inline:10px; }
    .dates input { flex:1; width:46%; }
    input,.student-filter,.more { min-height:44px; }
}
</style>
