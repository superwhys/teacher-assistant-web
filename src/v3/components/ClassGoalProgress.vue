<script setup lang="ts">
import type { ClassroomActivity } from '@/types/classroom'
defineProps<{ data: Pick<ClassroomActivity, 'goal_title' | 'goal_points' | 'goal_earned'> }>()
</script>

<template>
    <div v-if="data.goal_points" class="class-goal" role="status">
        <i-ep-trophy v-if="data.goal_earned >= data.goal_points" aria-hidden="true" />
        <i-ep-aim v-else aria-hidden="true" />
        <strong>{{ data.goal_title }}</strong>
        <progress :max="data.goal_points" :value="data.goal_earned" aria-label="班级目标进度" />
        <span>{{ data.goal_earned }} / {{ data.goal_points }} 分{{ data.goal_earned >= data.goal_points ? ' · 已达标' : '' }}</span>
    </div>
</template>

<style scoped>
.class-goal {
    display:flex; gap:8px; align-items:center; flex-wrap:wrap; padding:12px; border-radius:10px;
    color:var(--ta-text); background:var(--ta-surface-muted); font-size:14px;
}
.class-goal svg { width:18px; height:18px; }
.class-goal strong { overflow-wrap:anywhere; }
progress { flex:1; min-width:68px; max-width:100%; accent-color:var(--ta-blue); }
</style>
