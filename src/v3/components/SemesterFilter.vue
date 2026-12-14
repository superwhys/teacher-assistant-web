<script setup lang="ts">
import { ref, watch } from 'vue'
import { classManager } from '@/managers/class'
import type { SemesterDTO } from '@/types/class'

const props = defineProps<{ classId: number; current: number }>()
const value = defineModel<number>({ required: true })
const options = ref<SemesterDTO[]>([])
const error = ref(false)
const retry = ref(0)
watch([() => props.classId, () => props.current, retry], async ([id], _, onCleanup) => {
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    error.value = false
    options.value = []
    try {
        const rows = await classManager.listSemesters(id, controller.signal)
        if (!controller.signal.aborted) options.value = rows.filter(row => row.id && row.id !== props.current)
    } catch {
        if (!controller.signal.aborted) error.value = true
    }
}, { immediate: true })
</script>

<template>
    <div v-if="options.length || value || error" class="semester-filter">
        <button v-if="error" type="button" class="ghost-button" @click="retry++">重试加载学期</button>
        <el-select v-else v-model="value" aria-label="本页查看学期" size="large">
            <el-option label="当前学期" :value="0" />
            <el-option v-for="item in options" :key="item.id" :value="item.id!" :label="item.name + ' · 只读'" />
        </el-select>
        <button v-if="value" type="button" class="ghost-button" @click="value = 0">返回当前学期</button>
    </div>
</template>

<style scoped>
.semester-filter { display:flex; flex-wrap:wrap; gap:6px; align-items:center; min-width:0; }
.el-select { width:150px; max-width:100%; min-width:0; }
</style>
