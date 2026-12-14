<script setup lang="ts">
import { computed, ref } from "vue"
import AppDialogShell from "@/v3/components/AppDialogShell.vue"
import { reconcileSeats } from "@/utils/classroom"

const props = defineProps<{
    students: {id: number; name: string}[]
    initial: number[]
    columns: number
    saving: boolean
    error: string
}>()
const emit = defineEmits<{ save: [ids: number[], columns: number]; close: [] }>()
const width = ref(props.columns)
const seats = ref(reconcileSeats(props.initial, props.students.map(s => s.id)))
const names = computed(() => new Map(props.students.map(s => [s.id, s.name])))
const source = ref<number | null>(null)
const dragged = ref<number | null>(null)

function swap(index: number, from = source.value) {
    if (props.saving) return
    if (from === null) {
        source.value = index
        return
    }
    const previous = seats.value[from]!
    seats.value[from] = seats.value[index]!
    seats.value[index] = previous
    source.value = null
    dragged.value = null
}

function removeEmpty() {
    seats.value = seats.value.filter(Boolean)
    source.value = null
}
</script>

<template>
    <AppDialogShell :model-value="true" :busy="saving" width="960px" title="调整座位"
        description="拖动学生，或依次点选两个座位进行交换。空位可以留作过道。" @update:model-value="!$event && emit('close')">
        <div class="seat-toolbar">
            <label>每排 <input aria-label="每排座位数" type="number" v-model.number="width" min="1" max="20" :disabled="saving" /> 座</label>
            <button type="button" class="ghost-button" :disabled="saving || seats.length >= 1000" @click="seats.push(0)">增加空位</button>
            <button type="button" class="ghost-button" :disabled="saving || !seats.includes(0)" @click="removeEmpty">收起空位</button>
        </div>
        <div class="platform">讲台</div>
        <div class="seat-scroll">
            <div class="seat-plan" :style="{ gridTemplateColumns: 'repeat(' + (Number.isInteger(width) && width >= 1 && width <= 20 ? width : 6) + ',minmax(72px,1fr))' }">
                <button v-for="(id, index) in seats" :key="index" type="button" class="seat" :class="{ vacant: !id }"
                    :aria-pressed="source === index" :disabled="saving" draggable="true"
                    @dragstart="dragged = index" @dragend="dragged = null" @dragover.prevent @drop.prevent="dragged !== null && swap(index, dragged)"
                    @click="swap(index)">{{ names.get(id) || '空位' }}</button>
            </div>
        </div>
        <p v-if="error" role="alert">{{ error }}</p>
        <template #footer>
            <div class="seat-toolbar">
                <button type="button" class="ghost-button" :disabled="saving" @click="emit('close')">取消</button>
                <button type="button" class="primary-button" :disabled="saving || !Number.isInteger(width) || width < 1 || width > 20"
                    @click="emit('save', seats, width)">保存座位</button>
            </div>
        </template>
    </AppDialogShell>
</template>

<style scoped>
.seat-toolbar { display:flex; gap: 8px; flex-wrap:wrap; align-items:center; justify-content:flex-end; }
label { margin-right:auto; }
input { width:65px; border-radius:7px; border:1px solid var(--ta-line); padding:8px; color:var(--ta-text); background:var(--ta-surface); }
.platform { max-width:240px; margin:18px auto; border-radius:8px; background:var(--ta-blue-soft); color:var(--ta-blue); padding:8px; text-align:center; }
.seat-scroll { overflow-x:auto; padding:4px; }
.seat-plan { display:grid; gap:8px; }
.seat { color:var(--ta-text); background:var(--ta-surface-muted); border:1px solid var(--ta-line); border-radius:8px; min-height:52px; overflow-wrap:anywhere; cursor:grab; }
.vacant { color:var(--ta-text-tertiary); border-style:dashed; }
.seat[aria-pressed=true] { color:var(--ta-blue); border-color:currentColor; background:var(--ta-blue-soft); }
p { color:var(--ta-red); }
</style>
