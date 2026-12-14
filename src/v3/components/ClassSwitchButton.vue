<template>
    <button type="button" class="switch-trigger" @click="openDialog">
        <i-ep-user-filled aria-hidden="true" />
        <span>{{ triggerLabel || "切换班级" }}</span>
        <i-ep-arrow-down aria-hidden="true" />
    </button>

    <AppDialogShell
        v-model="dialogVisible"
        :title="activeTab === 'create' ? '创建班级' : '切换班级'"
        :description="activeTab === 'create' ? '创建后将自动进入新班级和第一个学期。' : '选择班级后，页面会同步更新学期和学生名单。'"
        width="520px"
    >
        <div class="switch-dialog">
            <section class="surface-card">
                <div v-if="classOptions.length || classesLoading" class="tab-row">
                    <button type="button" class="tab-button" :class="{ 'is-active': activeTab === 'switch' }" @click="activeTab = 'switch'">
                        切换班级
                    </button>
                    <button type="button" class="tab-button" :class="{ 'is-active': activeTab === 'create' }"
                        :disabled="!canCreateClass" @click="canCreateClass && (activeTab = 'create')">
                        创建班级
                    </button>
                </div>
                <p v-if="classLimitMessage" class="section-head__desc">{{ classLimitMessage }}</p>

                <div v-if="activeTab === 'switch'" class="tab-panel">
                    <label class="field-block">
                        <span class="field-block__label">当前班级</span>
                        <el-select
                            v-model="selectedClassId"
                            class="switch-dialog__select"
                            size="large"
                            :loading="classesLoading"
                            :disabled="classesLoading || classOptions.length === 0"
                            :placeholder="classesLoading ? '加载班级中…' : '请选择班级'"
                        >
                            <el-option
                                v-for="item in classOptions"
                                :key="item.id"
                                :label="item.name"
                                :value="item.id"
                            />
                        </el-select>
                    </label>
                </div>

                <div v-else class="tab-panel">
                    <div class="create-form">
                        <label class="field-block">
                            <span class="field-block__label">班级名称</span>
                            <el-input v-model="createClassName" :disabled="!canCreateClass || createClassLoading" placeholder="例如：一年级三班" />
                        </label>

                        <label class="field-block">
                            <span class="field-block__label">学期名称</span>
                            <el-input v-model="createSemesterName" :disabled="!canCreateClass || createClassLoading" placeholder="例如：秋季学期" />
                        </label>
                    </div>

                    <div class="create-actions">
                        <button type="button" class="primary-button" :disabled="!canCreateClass || createClassLoading" @click="handleCreateClass">
                            {{ createClassLoading ? "创建中…" : "创建并进入" }}
                        </button>
                    </div>
                </div>
            </section>
        </div>

        <template #footer>
            <div class="dialog-actions">
                <button type="button" class="ghost-button" @click="dialogVisible = false">取消</button>
                <button v-if="activeTab === 'switch'" type="button" class="primary-button" @click="applyClassSwitch">应用切换</button>
            </div>
        </template>
    </AppDialogShell>
</template>

<script setup lang="ts">
import { useBusinessAccess } from "@/composables/useBusinessAccess"
import { classManager } from "@/managers/class"
import { useCacheStore } from "@/stores/cacheStore"
import type { ClassDTO } from "@/types/class"
import AppDialogShell from "@/v3/components/AppDialogShell.vue";
import { ElMessage } from "element-plus"
import { computed, ref, watch, onMounted, onBeforeUnmount } from "vue"

const { canPrepare, allowPrepare } = useBusinessAccess()
const cacheStore = useCacheStore()

/** 定义班级切换选项结构。 */
interface ClassOption {
    id: number
    name: string
}

type ClassDialogTab = "switch" | "create"

const props = defineProps<{
    activeClassId: number | null
    triggerLabel?: string
}>()

const emit = defineEmits<{
    switched: [classId: number]
}>()

const dialogVisible = ref(false)
const classes = ref<ClassDTO[]>([])
const classesLoading = ref(false)
const selectedClassId = ref<number | null>(null)
const activeTab = ref<ClassDialogTab>("switch")
const createClassName = ref("")
const createSemesterName = ref("")
const createClassLoading = ref(false)
const classLimitMessage = computed(() => cacheStore.profile?.roleCode === 'common' && classes.value.length >= 1
    ? '普通版最多创建 1 个班级，多班级管理请使用 Pro 版。' : '')
const canCreateClass = computed(() => canPrepare.value && !classesLoading.value && !classLimitMessage.value)

/** 返回可用于切换的班级列表。 */
const classOptions = computed<ClassOption[]>(() => {
    return classes.value.filter((item): item is ClassOption => {
        return typeof item.id === "number" && typeof item.name === "string" && item.name.trim().length > 0
    })
})

/** 打开班级切换弹窗。 */
function openDialog(): void {
    activeTab.value = props.activeClassId ? "switch" : "create"
    dialogVisible.value = true
}

function createFirstClass() {
    if (!canPrepare.value) return
    activeTab.value = "create"
    dialogVisible.value = true
}

onMounted(() => globalThis.window?.addEventListener("ta:create-class", createFirstClass))
onBeforeUnmount(() => globalThis.window?.removeEventListener("ta:create-class", createFirstClass))

/** 重置新建班级表单。 */
function resetCreateClassForm(): void {
    createClassName.value = ""
    createSemesterName.value = ""
    createClassLoading.value = false
}

/** 加载班级切换列表。 */
async function loadClasses(): Promise<void> {
    if (classesLoading.value) {
        return
    }

    classesLoading.value = true
    try {
        classes.value = await classManager.list()
    } finally {
        classesLoading.value = false
    }
}

/** 应用当前选中的班级。 */
function applyClassSwitch(): void {
    if (!selectedClassId.value) {
        ElMessage.warning("请选择班级")
        return
    }

    if (selectedClassId.value === props.activeClassId) {
        dialogVisible.value = false
        return
    }

    emit("switched", selectedClassId.value)
    dialogVisible.value = false
}

/** 创建班级并自动切换到新班级。 */
async function handleCreateClass(): Promise<void> {
    if (!allowPrepare()) return
    if (createClassLoading.value || classesLoading.value) {
        return
    }
    if (cacheStore.profile?.roleCode === 'common') {
        await loadClasses()
        if (classLimitMessage.value) {
            ElMessage.warning(classLimitMessage.value)
            return
        }
    }

    const className = createClassName.value.trim()
    if (!className) {
        ElMessage.warning("请输入班级名称")
        return
    }

    const semesterName = createSemesterName.value.trim()
    if (!semesterName) {
        ElMessage.warning("请输入学期名称")
        return
    }

    if (classes.value.some((item) => item.name?.trim() === className)) {
        ElMessage.warning("班级名称已存在")
        return
    }

    createClassLoading.value = true
    try {
        const created = await classManager.create(className, semesterName)
        if (created?.id) {
            emit("switched", created.id)
            dialogVisible.value = false
        } else {
            await loadClasses()
            activeTab.value = "switch"
        }
    } finally {
        createClassLoading.value = false
    }
}

/** 在弹窗打开时同步班级列表和当前选中值。 */
watch(dialogVisible, async (visible) => {
    if (!visible) {
        activeTab.value = "switch"
        resetCreateClassForm()
        return
    }

    selectedClassId.value = props.activeClassId
    await loadClasses()
    if (!canCreateClass.value) activeTab.value = "switch"
})
</script>

<style scoped>
.switch-trigger {
    min-height: 46px;
    padding: 0 18px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--ta-radius-small);
    border: 1px solid var(--ta-line);
    background: var(--ta-surface-solid);
    color: var(--ta-text);
    font-size: 13px;
    font-weight: 500;
    line-height: 1;
    white-space: nowrap;
    text-decoration: none;
    transition: transform 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
    cursor: pointer;
}

.switch-trigger:hover {
    transform: translateY(-2px);
}

.switch-dialog {
    display: grid;
    gap: 16px;
}

.surface-card {
    padding: 20px;
    border: 1px solid var(--ta-line);
    border-radius: var(--ta-radius-large);
    background: var(--ta-surface-solid);
    box-shadow: none;
}

.tab-row {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    padding: 8px;
    border-radius: var(--ta-radius-large);
    background: rgba(24, 116, 100, 0.06);
}

.tab-button {
    min-height: 44px;
    border: none;
    border-radius: var(--ta-radius-small);
    background: transparent;
    color: var(--ta-text-secondary);
    font: inherit;
    font-weight: 700;
    cursor: pointer;
    transition: transform 0.16s ease, background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}

.tab-button.is-active {
    background: var(--ta-blue-soft);
    color: var(--ta-blue);
    box-shadow: none;
}

.tab-button:hover {
    transform: translateY(-1px);
}

.tab-panel {
    margin-top: 18px;
}

.section-head__desc {
    margin: 8px 0 0;
    color: var(--ta-text-secondary);
    line-height: 1.7;
}

.field-block {
    display: grid;
    gap: 10px;
}

.field-block__label {
    display: block;
    color: var(--ta-text-secondary);
    font-size: 12px;
    font-weight: 500;
}

.switch-dialog__select {
    width: 100%;
}

.create-form {
    display: grid;
    gap: 14px;
    margin-top: 16px;
}

.create-actions {
    display: flex;
    justify-content: flex-end;
    margin-top: 16px;
}

.dialog-actions {
    display: flex;
    justify-content: flex-end;
    gap: 12px;
}

.ghost-button,
.primary-button {
    min-height: 46px;
    padding: 0 18px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--ta-radius-small);
    border: none;
    font: inherit;
    cursor: pointer;
    transition: transform 0.16s ease, box-shadow 0.16s ease, background-color 0.16s ease;
}

.ghost-button {
    border: 1px solid var(--ta-line);
    background: var(--ta-surface-solid);
    color: var(--ta-text);
}

.primary-button {
    background: var(--ta-blue);
    color: #ffffff;
    box-shadow: var(--ta-shadow-1);
}

.ghost-button:hover,
.primary-button:hover {
    transform: translateY(-2px);
}

.tab-button:disabled,
.primary-button:disabled {
    opacity: 0.56;
    cursor: not-allowed;
    transform: none;
}

.switch-dialog :deep(.el-input__wrapper) {
    border-radius: var(--ta-radius-small);
    box-shadow: none;
    border: 1px solid var(--ta-line);
    background: var(--ta-surface-solid);
}

.switch-dialog :deep(.el-input__wrapper.is-focus) {
    border-color: rgba(24, 116, 100, 0.36);
    box-shadow: 0 0 0 4px rgba(24, 116, 100, 0.08);
}
</style>
