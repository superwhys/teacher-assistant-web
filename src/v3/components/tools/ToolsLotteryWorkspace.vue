<template>
    <section class="tools-lottery-workspace" v-loading="isLoading">
        <div class="tools-lottery-workspace__toolbar">
            <div class="lottery-toolbar__pool">
                <span class="lottery-toolbar__eyebrow">奖池</span>
                <el-select v-model="currentPoolId" placeholder="选择奖池" size="large" class="lottery-toolbar__select"
                    :disabled="isLoading || isRolling || isSavingRecord || studentSaving">
                    <el-option v-for="pool in pools" :key="pool.id" :label="pool.name" :value="pool.id" />
                    <template #empty>
                        <div class="lottery-toolbar__empty">
                            <button type="button" class="text-button" @click="openAddPoolDialog" :disabled="!canWrite">新建奖池</button>
                        </div>
                    </template>
                </el-select>
                <button type="button" class="icon-button" title="新建奖池" @click="openAddPoolDialog" :disabled="!canWrite">
                    <i-ep-plus />
                </button>
                <button type="button" class="icon-button" title="编辑奖池" :disabled="!canWrite || (currentPool === null)" @click="openCurrentPoolDialog">
                    <i-ep-edit />
                </button>
            </div>

            <div class="lottery-toolbar__actions">
                <button type="button" class="ghost-button" @click="openAddDialog" :disabled="!canWrite">
                    添加奖品
                </button>
                <button type="button" class="ghost-button" @click="openImportDialog" :disabled="!canImportExport">
                    商城导入
                </button>
                <button type="button" class="ghost-button danger" :disabled="!canWrite || (prizes.length === 0)"
                    @click="openClearAllDialog">
                    清空奖池
                </button>
            </div>
        </div>

        <div class="round-config">
            <el-select v-model="displayStyle" class="display-style" aria-label="开奖方式" size="large" :disabled="isRolling || isSavingRecord">
                <el-option label="抽卡" value="cards" />
                <el-option label="转盘" value="wheel" />
            </el-select>
            <el-select v-model="participantIds" multiple filterable clearable collapse-tags collapse-tags-tooltip :multiple-limit="200"
                :disabled="!canWrite || !currentClassId || isRolling || isSavingRecord" class="participants"
                placeholder="选择参与学生，每人抽一次（可选）" aria-label="参与抽奖的学生" @visible-change="loadParticipants">
                <el-option v-for="student in participants" :key="student.id" :value="student.id!" :label="student.name" />
            </el-select>
        </div>

        <div class="tools-lottery-workspace__stage">
            <ToolsLotteryDisplayPanel :current-name="currentName" :current-pool-name="currentPool?.name ?? ''"
                :enabled-prize-count="enabledPrizes.length" :is-rolling="isRolling" :is-selected="isSelected"
                :saving="isSavingRecord" :display-style="displayStyle" :segments="(winners.length ? revealSegments : drawPrizes)"
                :winners="winners" :draw-count="participantIds.length" :revision="revision"
                :loading="recordsLoading"
                :has-class="Boolean(currentClassId)"
                :current-class-name="currentClassName"
                @toggle-rolling="toggleRolling" @draw-once="drawOnce" />

            <aside class="tools-lottery-workspace__side">
                <div class="lottery-side-switch" role="group" aria-label="抽奖列表">
                    <button type="button" :aria-pressed="!showHistory" @click="showHistory = false">
                        奖品 <span>{{ prizes.length }}</span>
                    </button>
                    <button type="button" :aria-pressed="showHistory" @click="showHistory = true">
                        历史
                        <span v-if="recordsLoadError" class="has-error">异常</span>
                        <span v-else>{{ records.length }}</span>
                    </button>
                </div>
                <ToolsLotteryPoolPanel v-show="!showHistory" :prizes="prizes" :probabilities="drawProbabilities"
                    @edit-prize="openEditDialog" @toggle-prize="toggleEnabled" />
                <ToolsLotteryHistoryPanel v-show="showHistory" :records="records" :loading="recordsLoading" :load-error="recordsLoadError"
                    :pending-persistence-failed="historyStore.pendingPersistenceFailed"
                    :has-class="Boolean(currentClassId)"
                    :busy="isRolling || isSavingRecord || studentSaving" @clear-records="openClearRecordsDialog"
                    @retry="refreshRecords" @bind-student="openStudentDialog" />
            </aside>
        </div>

        <ToolsLotteryPrizeDialog
            v-model="prizeDialogVisible"
            :form="prizeForm"
            :mode="prizeEditMode"
            @delete="handleDeleteCurrentPrize"
            @save="savePrize"
        />

        <ToolsLotteryPoolDialog
            v-model="poolDialogVisible"
            :form="poolForm"
            :mode="poolEditMode"
            @delete="deletePool"
            @save="savePool"
        />

        <ToolsLotteryImportDialog
            v-model="importDialogVisible"
            v-model:weight-strategy="importWeightStrategy"
            :items="shopItems"
            :loading="shopItemsLoading"
            :selection-count="importSelection.length"
            @confirm="confirmImport"
            @selection-change="handleImportSelectionChange"
        />

        <ToolsLotteryStudentDialog
            v-model="studentDialogVisible"
            v-model:student-id="selectedStudentId"
            :prize-name="selectedRecord?.prizeName ?? ''"
            :students="studentOptions"
            :class-name="currentClassName"
            :loading="studentsLoading"
            :load-error="studentsLoadError"
            :saving="studentSaving"
            @retry="loadStudentOptions"
            @save="saveRecordStudent"
        />

        <StudentsConfirmDialog
            v-model="clearAllDialogVisible"
            title="清空奖池"
            eyebrow="风险操作"
            description="清空后当前奖池中的全部奖品会被移除，该操作不可撤销。"
            message="确定清空当前奖池中的所有奖品吗？"
            confirm-text="确认清空"
            @confirm="clearAll"
        />

        <StudentsConfirmDialog
            v-model="clearRecordsDialogVisible"
            title="清空记录"
            eyebrow="风险操作"
            :description="`清空后${currentClassName}在当前奖池的抽奖历史将被移除，不影响其他班级的记录和奖池中的奖品。`"
            :message="`确定清空${currentClassName}在当前奖池的抽奖历史吗？`"
            confirm-text="确认清空"
            @confirm="clearRecords"
        />
    </section>
</template>

<script setup lang="ts">
import { useBusinessAccess } from "@/composables/useBusinessAccess";
import { mallApi } from "@/api/mall";
import { studentManager } from "@/managers/student";
import { lotteryManager, type UiLotteryPool, type UiLotteryPrize } from "@/managers/lottery";
import { useLotteryHistoryStore } from "@/stores/lotteryHistoryStore";
import { useCacheStore } from "@/stores/cacheStore";
import type { StudentDTO } from "@/types/student";
import type { DrawRecord } from "@/types/lottery";
import { dailyLotteryPrizes, isValidLotteryWeight } from "@/utils/lottery";
import { isApiRequestError } from "@/types/api";
import type { ShopItem } from "@/types/shopItem";
import StudentsConfirmDialog from "@/v3/components/students/StudentsConfirmDialog.vue";
import ToolsLotteryDisplayPanel from "@/v3/components/tools/ToolsLotteryDisplayPanel.vue";
import ToolsLotteryHistoryPanel from "@/v3/components/tools/ToolsLotteryHistoryPanel.vue";
import ToolsLotteryImportDialog from "@/v3/components/tools/ToolsLotteryImportDialog.vue";
import ToolsLotteryPoolDialog from "@/v3/components/tools/ToolsLotteryPoolDialog.vue";
import ToolsLotteryPoolPanel from "@/v3/components/tools/ToolsLotteryPoolPanel.vue";
import ToolsLotteryPrizeDialog from "@/v3/components/tools/ToolsLotteryPrizeDialog.vue";
import ToolsLotteryStudentDialog from "@/v3/components/tools/ToolsLotteryStudentDialog.vue";
import { ElMessage } from "element-plus";
import { confirmDialog } from "@/utils/confirmDialog";
import { computed, onMounted, onBeforeUnmount, reactive, ref, shallowRef, watch } from "vue";

const { canWrite, canImportExport, allowWrite, allowImportExport } = useBusinessAccess()

defineOptions({ name: "ToolsLotteryWorkspace" })

/** 定义导入权重策略类型。 */
type ImportWeightStrategy = "fixed" | "stock"

/** 定义奖品弹窗编辑模式。 */
type PrizeEditMode = "add" | "edit"

/** 定义奖池弹窗编辑模式。 */
type PoolEditMode = "add" | "edit"

/** 定义奖品表单结构。 */
interface PrizeFormState {
    enabled: boolean
    id: string
    name: string
    weight: number
}

/** 定义奖池表单结构。 */
interface PoolFormState {
    id: string
    name: string
}

const historyStore = useLotteryHistoryStore()
const cacheStore = useCacheStore()

const isLoading = ref(false)
const showHistory = shallowRef(false)
const prizes = ref<UiLotteryPrize[]>([])
const records = ref<DrawRecord[]>([])
const pools = ref<UiLotteryPool[]>([])
const currentPoolId = ref<string | null>(null)
const recordsLoading = ref(false)
const recordsLoadError = ref(false)
const isSavingRecord = ref(false)
const studentDialogVisible = ref(false)
const selectedRecord = ref<DrawRecord | null>(null)
const selectedStudentId = ref<number | null>(null)
const studentOptions = ref<StudentDTO[]>([])
const studentsLoading = ref(false)
const studentsLoadError = ref(false)
const studentSaving = ref(false)

const prizeDialogVisible = ref(false)
const prizeEditMode = ref<PrizeEditMode>("add")
const prizeForm = reactive<PrizeFormState>({
    id: "",
    name: "",
    weight: 1,
    enabled: true
})

const poolDialogVisible = ref(false)
const poolEditMode = ref<PoolEditMode>("add")
const poolForm = reactive<PoolFormState>({
    id: "",
    name: ""
})

const importDialogVisible = ref(false)
const importSelection = ref<string[]>([])
const importWeightStrategy = ref<ImportWeightStrategy>("fixed")
const shopItems = ref<ShopItem[]>([])
const shopItemsLoading = ref(false)
const clearAllDialogVisible = ref(false)
const clearRecordsDialogVisible = ref(false)

const displayStyle = ref<'cards' | 'wheel'>('cards')
const participants = ref<StudentDTO[]>([])
const participantIds = ref<number[]>([])
type Winner = Pick<DrawRecord, "prizeName" | "studentId" | "studentName">
const winners = ref<Winner[]>([])
const revision = ref(0)
const revealSegments = ref<UiLotteryPrize[]>([])
let participantsRequest = 0

async function loadParticipants(open: boolean) {
    const classId = currentClassId.value
    if (!open || !classId) return
    const version = ++participantsRequest
    try {
        const rows = await studentManager.list(classId)
        if (version !== participantsRequest || currentClassId.value !== classId) return
        participants.value = rows.filter(s => s.class_id === classId && s.id && s.name)
        participantIds.value = participantIds.value.filter(id => participants.value.some(s => s.id === id))
    } catch {
        if (version === participantsRequest) ElMessage.error("参与学生加载失败，请重试")
    }
}

const isRolling = ref(false)
const currentName = ref("")
const isSelected = ref(false)
const drawTime = ref(Date.now())

let rollingTimer: number | undefined
let selectedTimer: number | undefined
let dayTimer: number | undefined
let recordsRequest = 0
let poolRequest = 0
let studentsRequest = 0
let initializing = false
let rollingContext: { poolId: string, classId: number } | null = null
const currentClassId = computed(() => cacheStore.getActiveClassId())
const currentClassName = computed(() => cacheStore.getActiveClassName() || "当前班级")

/** 返回当前选中的奖池。 */
const currentPool = computed<UiLotteryPool | null>(() => {
    return pools.value.find((item) => item.id === currentPoolId.value) ?? null
})

/** 返回当前启用中的奖品列表。 */
const enabledPrizes = computed<UiLotteryPrize[]>(() => {
    return prizes.value.filter((item) => item.enabled && item.weight > 0)
})

/** 抽取和概率展示共用当天降权后的候选奖品。 */
const drawPrizes = computed(() => dailyLotteryPrizes(prizes.value, records.value, drawTime.value))
const drawProbabilities = computed<Record<string, number>>(() => {
    const total = drawPrizes.value.reduce((sum, prize) => sum + prize.weight, 0)
    const probabilities: Record<string, number> = Object.create(null)
    for (const prize of drawPrizes.value) probabilities[prize.name] = prize.weight / total
    return probabilities
})

/** 页面停留跨天时也恢复当天权重。 */
function refreshDrawDay(): void {
    drawTime.value = Date.now()
    const nextDay = new Date(drawTime.value)
    nextDay.setHours(24, 0, 0, 0)
    dayTimer = window.setTimeout(refreshDrawDay, nextDay.getTime() - drawTime.value)
}

/** 重新加载奖池列表并确保当前奖池有效。 */
async function reloadPools(ensureDefault = false): Promise<boolean> {
    const previousPoolId = currentPoolId.value
    const list = await lotteryManager.listPools()

    if (ensureDefault && canWrite.value && list.length === 0) {
        const createdPool = await lotteryManager.createPool("默认奖池")
        pools.value = [createdPool]
        currentPoolId.value = createdPool.id
        return previousPoolId !== createdPool.id
    }

    pools.value = list
    if (!currentPoolId.value || !pools.value.some((item) => item.id === currentPoolId.value)) {
        currentPoolId.value = pools.value[0]?.id ?? null
    }

    return previousPoolId !== currentPoolId.value
}

/** 刷新当前奖池的奖品列表和历史记录。 */
async function refreshCurrentPoolState(): Promise<void> {
    const poolId = currentPoolId.value
    const requestId = ++poolRequest
    if (!poolId) {
        prizes.value = []
        records.value = []
        return
    }

    const results = await Promise.allSettled([
        lotteryManager.getPool(poolId),
        refreshRecords(),
    ])
    if (requestId !== poolRequest || poolId !== currentPoolId.value) return
    const poolResult = results[0]
    if (poolResult.status === "fulfilled") {
        prizes.value = poolResult.value?.prizes ?? []
    } else if (!isApiRequestError(poolResult.reason)) {
        console.error(poolResult.reason)
        ElMessage.error("加载奖品失败")
    }
}

/** 同步待上传记录并加载数据库中的历史。 */
async function refreshRecords(): Promise<void> {
    const poolId = currentPoolId.value
    const classId = currentClassId.value
    if (!poolId || !classId || isRolling.value) return
    const requestId = ++recordsRequest
    recordsLoading.value = true
    recordsLoadError.value = false
    try {
        await historyStore.loadRecords(poolId, classId)
    } catch (error) {
        if (requestId === recordsRequest && poolId === currentPoolId.value && classId === currentClassId.value) {
            recordsLoadError.value = true
            if (!isApiRequestError(error)) {
                console.error(error)
                ElMessage.error("加载或同步抽奖记录失败，请重试")
            }
        }
    } finally {
        if (requestId === recordsRequest && poolId === currentPoolId.value && classId === currentClassId.value) {
            records.value = historyStore.getRecords(poolId, classId)
            recordsLoading.value = false
        }
    }
}

/** 打开中奖学生编辑草稿。 */
async function openStudentDialog(record: DrawRecord): Promise<void> {
    if (!allowWrite()) return
    if (!record.serverId || !currentClassId.value || record.studentClassId !== currentClassId.value || studentSaving.value) return
    selectedRecord.value = record
    selectedStudentId.value = record.studentId ?? null
    studentOptions.value = []
    studentDialogVisible.value = true
    await loadStudentOptions()
}

/** 仅加载记录所属班级的学生，忽略已过期的请求。 */
async function loadStudentOptions(): Promise<void> {
    const classId = selectedRecord.value?.studentClassId
    if (!classId || classId !== currentClassId.value) return
    const requestId = ++studentsRequest
    studentsLoading.value = true
    studentsLoadError.value = false
    try {
        const students = await studentManager.list(classId)
        if (requestId !== studentsRequest || !studentDialogVisible.value || classId !== currentClassId.value) return
        studentOptions.value = students.filter(item => item.id && item.name && item.class_id === classId)
        const record = selectedRecord.value
        if (record?.studentId && selectedStudentId.value === record.studentId
            && !studentOptions.value.some(item => item.id === record.studentId)) {
            studentOptions.value.unshift({ id: record.studentId, name: record.studentName || "已绑定学生" })
        }
    } catch (error) {
        if (requestId !== studentsRequest) return
        studentsLoadError.value = true
        if (!isApiRequestError(error)) {
            console.error(error)
            ElMessage.error("加载学生列表失败")
        }
    } finally {
        if (requestId === studentsRequest) studentsLoading.value = false
    }
}

/** 保存学生绑定；失败时保留当前草稿。 */
async function saveRecordStudent(): Promise<void> {
    if (!allowWrite()) return
    const record = selectedRecord.value
    const poolId = currentPoolId.value
    const classId = record?.studentClassId
    if (!record?.serverId || !poolId || !classId || classId !== currentClassId.value || studentSaving.value || studentsLoading.value) return
    studentSaving.value = true
    try {
        await historyStore.updateStudent(poolId, record.serverId, selectedStudentId.value, classId)
        if (poolId !== currentPoolId.value || classId !== currentClassId.value) return
        records.value = historyStore.getRecords(poolId, classId)
        studentDialogVisible.value = false
        ElMessage.success(selectedStudentId.value ? "已绑定中奖学生" : "已解除学生绑定")
    } catch (error) {
        if (poolId !== currentPoolId.value || classId !== currentClassId.value) return
        if (!isApiRequestError(error)) {
            console.error(error)
            ElMessage.error("保存中奖学生失败")
        }
    } finally {
        studentSaving.value = false
    }
}

/** 加载商城奖品列表用于导入。 */
async function loadShopItems(): Promise<void> {
    const response = await mallApi.listPrizes()
    const items = response.data?.items ?? []
    shopItems.value = items
        .map((item) => {
            const itemId = String(item?.id ?? "").trim()
            const itemName = String(item?.name ?? "").trim()
            if (!itemId || !itemName) {
                return null
            }

            const normalizedItem: ShopItem = {
                id: itemId,
                name: itemName,
                points: Number(item?.points ?? 0) || 0,
                stock: Number(item?.stock ?? 0) || 0,
                description: item?.description,
                icon: item?.icon,
                createdAt: Date.now(),
            }

            return normalizedItem
        })
        .filter((item): item is ShopItem => item !== null)
}

/** 打开新增奖品弹窗。 */
function openAddDialog(): void {
    if (!allowWrite()) return
    prizeEditMode.value = "add"
    prizeForm.id = ""
    prizeForm.name = ""
    prizeForm.weight = 1
    prizeForm.enabled = true
    prizeDialogVisible.value = true
}

/** 打开编辑奖品弹窗。 */
function openEditDialog(item: UiLotteryPrize): void {
    if (!allowWrite()) return
    prizeEditMode.value = "edit"
    prizeForm.id = item.name
    prizeForm.name = item.name
    prizeForm.weight = item.weight
    prizeForm.enabled = item.enabled
    prizeDialogVisible.value = true
}

/** 删除当前编辑中的奖品。 */
function handleDeleteCurrentPrize(): void {
    if (!allowWrite()) return
    if (prizeEditMode.value !== "edit" || !prizeForm.id) {
        return
    }

    const currentPrize = prizes.value.find((item) => item.name === prizeForm.id)
    if (!currentPrize) {
        return
    }

    void deletePrize(currentPrize)
    prizeDialogVisible.value = false
}

/** 保存奖品表单。 */
async function savePrize(): Promise<void> {
    if (!allowWrite()) return
    if (!prizeForm.name.trim()) {
        ElMessage.warning("请输入奖品名称")
        return
    }

    if (!isValidLotteryWeight(prizeForm.weight)) {
        ElMessage.warning("权重必须为正整数")
        return
    }

    if (!currentPoolId.value) {
        ElMessage.warning("请先创建或选择一个奖池")
        return
    }

    isLoading.value = true
    try {
        const prizeName = prizeForm.name.trim()
        const prizeWeight = prizeForm.weight
        const prizeEnabled = prizeForm.enabled

        if (prizeEditMode.value === "add") {
            await lotteryManager.addPrize(currentPoolId.value, {
                name: prizeName,
                weight: prizeWeight,
                enabled: prizeEnabled,
                source: "custom"
            })
            ElMessage.success("已添加奖品")
        } else {
            const originalName = String(prizeForm.id ?? "").trim()
            if (originalName && originalName !== prizeName) {
                await lotteryManager.renamePrize(currentPoolId.value, originalName, prizeName, {
                    weight: prizeWeight,
                    enabled: prizeEnabled
                })
            } else {
                await lotteryManager.updatePrize(currentPoolId.value, prizeName, {
                    weight: prizeWeight,
                    enabled: prizeEnabled
                })
            }
            ElMessage.success("已更新奖品")
        }

        prizeDialogVisible.value = false
        await refreshCurrentPoolState()
    } catch (error) {
        if (!isApiRequestError(error)) {
            console.error(error)
            ElMessage.error("保存奖品失败")
        }
    } finally {
        isLoading.value = false
    }
}

/** 删除指定奖品。 */
async function deletePrize(item: UiLotteryPrize): Promise<void> {
    if (!allowWrite()) return
    try {
        await confirmDialog(`确定删除奖品「${item.name}」吗？`, "删除确认", {
            type: "warning"
        })
    } catch {
        return
    }

    if (!currentPoolId.value) {
        return
    }

    isLoading.value = true
    try {
        await lotteryManager.removePrize(currentPoolId.value, item.name)
        await refreshCurrentPoolState()
        ElMessage.success("已删除")
    } catch (error) {
        if (!isApiRequestError(error)) {
            console.error(error)
            ElMessage.error("删除奖品失败")
        }
    } finally {
        isLoading.value = false
    }
}

/** 切换奖品启用状态。 */
function toggleEnabled(item: UiLotteryPrize): void {
    if (!allowWrite()) return
    void (async () => {
        if (!currentPoolId.value) {
            return
        }

        isLoading.value = true
        try {
            await lotteryManager.updatePrize(currentPoolId.value, item.name, { enabled: !item.enabled })
            await refreshCurrentPoolState()
        } catch (error) {
            if (!isApiRequestError(error)) {
                console.error(error)
                ElMessage.error("更新奖品失败")
            }
        } finally {
            isLoading.value = false
        }
    })()
}

/** 打开新增奖池弹窗。 */
function openAddPoolDialog(): void {
    if (!allowWrite()) return
    poolEditMode.value = "add"
    poolForm.id = ""
    poolForm.name = ""
    poolDialogVisible.value = true
}

/** 打开编辑奖池弹窗。 */
function openEditPoolDialog(pool: UiLotteryPool): void {
    if (!allowWrite()) return
    poolEditMode.value = "edit"
    poolForm.id = pool.id
    poolForm.name = pool.name
    poolDialogVisible.value = true
}

/** 打开当前选中奖池的编辑弹窗。 */
function openCurrentPoolDialog(): void {
    if (!allowWrite()) return
    if (!currentPool.value) {
        return
    }

    openEditPoolDialog(currentPool.value)
}

/** 保存奖池表单。 */
function savePool(): void {
    if (!allowWrite()) return
    if (!poolForm.name.trim()) {
        ElMessage.warning("请输入奖池名称")
        return
    }

    void (async () => {
        isLoading.value = true
        try {
            if (poolEditMode.value === "add") {
                const createdPool = await lotteryManager.createPool(poolForm.name.trim())
                await reloadPools()
                currentPoolId.value = createdPool.id
                await refreshCurrentPoolState()
                ElMessage.success("已创建奖池")
            } else {
                await lotteryManager.updatePool(poolForm.id, poolForm.name.trim())
                await reloadPools()
                ElMessage.success("已更新奖池")
            }

            poolDialogVisible.value = false
        } catch (error) {
            if (!isApiRequestError(error)) {
                console.error(error)
                ElMessage.error("保存奖池失败")
            }
        } finally {
            isLoading.value = false
        }
    })()
}

/** 删除奖池时给出当前能力提示。 */
function deletePool(): void {
    if (!allowWrite()) return
    ElMessage.warning("当前后端接口暂不支持删除奖池")
}

/** 打开商城奖品导入弹窗。 */
function openImportDialog(): void {
    if (!allowImportExport()) return
    importSelection.value = []
    importWeightStrategy.value = "fixed"
    importDialogVisible.value = true

    void (async () => {
        shopItemsLoading.value = true
        try {
            await loadShopItems()
        } catch (error) {
            if (!isApiRequestError(error)) {
                console.error(error)
                ElMessage.error("加载商城奖品失败")
            }
            shopItems.value = []
        } finally {
            shopItemsLoading.value = false
        }
    })()
}

/** 打开清空奖池确认弹窗。 */
function openClearAllDialog(): void {
    if (!allowWrite()) return
    clearAllDialogVisible.value = true
}

/** 打开清空记录确认弹窗。 */
function openClearRecordsDialog(): void {
    if (!allowWrite()) return
    clearRecordsDialogVisible.value = true
}

/** 处理导入弹窗的奖品选择变化。 */
function handleImportSelectionChange(rows: ShopItem[]): void {
    importSelection.value = rows.map((item) => item.id)
}

/** 将选中的商城奖品导入当前奖池。 */
function confirmImport(overwrite = false): void {
    if (!allowImportExport()) return
    if (importSelection.value.length === 0) {
        ElMessage.warning("请选择要导入的商品")
        return
    }

    if (!currentPoolId.value) {
        ElMessage.warning("请先创建或选择一个奖池")
        return
    }

    const selectedItems = shopItems.value.filter((item) => importSelection.value.includes(item.id))
    void (async () => {
        isLoading.value = true
        try {
            const importedCount = await lotteryManager.importFromShop(
                currentPoolId.value!,
                selectedItems,
                importWeightStrategy.value,
                overwrite
            )
            ElMessage.success(`导入成功：${importedCount} 个奖品`)
            importDialogVisible.value = false
            await refreshCurrentPoolState()
        } catch (error) {
            if (!isApiRequestError(error)) {
                console.error(error)
                ElMessage.error("导入奖品失败")
            }
        } finally {
            isLoading.value = false
        }
    })()
}

/** 根据权重返回一个抽中的奖品。 */
function weightedRandom(items: UiLotteryPrize[]): UiLotteryPrize | null {
    if (items.length === 0) {
        return null
    }

    const weights = items.map((item) => item.weight)
    const totalWeight = weights.reduce((sum, current) => sum + current, 0)
    if (totalWeight <= 0) {
        return null
    }

    let randomWeight = Math.random() * totalWeight
    for (let index = 0; index < items.length; index += 1) {
        randomWeight -= items[index]!.weight
        if (randomWeight < 0) {
            return items[index]!
        }
    }

    return items[items.length - 1] ?? null
}

/** 返回快速滚动展示时使用的候选奖品。 */
function pickRandomOne(): UiLotteryPrize | null {
    if (enabledPrizes.value.length === 0) {
        return null
    }

    const randomIndex = Math.floor(Math.random() * enabledPrizes.value.length)
    return enabledPrizes.value[randomIndex] ?? null
}

/** 触发抽中奖品后的高亮动画。 */
function triggerSelectedEffect(): void {
    isSelected.value = true
    if (selectedTimer !== undefined) {
        window.clearTimeout(selectedTimer)
    }

    selectedTimer = window.setTimeout(() => {
        isSelected.value = false
    }, 3000)
}

/** 开始抽奖滚动展示。 */
function startRolling(): void {
    if (!allowWrite()) return
    if (isLoading.value || isSavingRecord.value || recordsLoading.value) return
    if (!currentClassId.value || !currentPoolId.value) {
        ElMessage.warning("请先选择班级和奖池")
        return
    }
    if (enabledPrizes.value.length === 0) {
        ElMessage.warning("请先添加并启用至少一个奖品")
        return
    }

    if (isRolling.value) {
        return
    }

    rollingContext = { poolId: currentPoolId.value, classId: currentClassId.value }
    winners.value = []
    isSelected.value = false
    isRolling.value = true
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
        currentName.value = "抽取中…"
        return
    }
    rollingTimer = window.setInterval(() => {
        const randomPrize = pickRandomOne()
        currentName.value = randomPrize?.name ?? ""
    }, 145)
}

/** 停止滚动并生成最终抽奖结果。 */
function stopRolling(): void {
    if (!isRolling.value) {
        return
    }

    const context = rollingContext
    rollingContext = null
    isRolling.value = false
    if (rollingTimer !== undefined) {
        window.clearInterval(rollingTimer)
        rollingTimer = undefined
    }

    if (!context || context.classId !== currentClassId.value || context.poolId !== currentPoolId.value) return
    if (!allowWrite()) return
    reveal(context.poolId, context.classId)
}

/** 抽奖结束后保存结果，失败时保留待同步记录。 */
async function saveDrawRecord(results: Winner[], poolId: string, classId: number): Promise<void> {
    if (!allowWrite()) return
    if (isSavingRecord.value) return
    isSavingRecord.value = true
    try {
        await historyStore.addRound(poolId, results, classId)
    } catch (error) {
        if (poolId !== currentPoolId.value || classId !== currentClassId.value) return
        recordsLoadError.value = true
        if (!isApiRequestError(error)) {
            console.error(error)
            ElMessage.error("抽奖记录未同步，请重试")
        }
    } finally {
        if (poolId === currentPoolId.value && classId === currentClassId.value) {
            records.value = historyStore.getRecords(poolId, classId)
        }
        isSavingRecord.value = false
    }
}

/** 切换抽奖滚动状态。 */
function toggleRolling(): void {
    if (isRolling.value) {
        stopRolling()
        return
    }

    startRolling()
}

/** 直接抽取一次奖品。 */
function drawOnce(): void {
    if (!allowWrite()) return
    if (isLoading.value || isRolling.value || isSavingRecord.value || recordsLoading.value) {
        return
    }
    const poolId = currentPoolId.value
    const classId = currentClassId.value
    if (!poolId || !classId) {
        ElMessage.warning("请先选择班级和奖池")
        return
    }

    reveal(poolId, classId)
}

// 所有展示方式共用一次开奖。后一位使用包含本轮前面结果的当日权重。
function reveal(poolId: string, classId: number) {
    drawTime.value = Date.now()
    revealSegments.value = drawPrizes.value.map(item => ({ ...item }))
    const history = records.value.map(row => ({ prizeName: row.prizeName, drawnAt: row.drawnAt }))
    const results: Winner[] = []
    const ids = participantIds.value.length ? participantIds.value : [0]
    for (const id of ids) {
        const picked = weightedRandom(dailyLotteryPrizes(prizes.value, history, drawTime.value))
        if (!picked) {
            ElMessage.warning("没有可抽取的奖品")
            return
        }
        const student = id ? participants.value.find(s => s.id === id && s.class_id === classId) : null
        if (id && !student) {
            ElMessage.warning("名单已变化，请重新选择参与学生")
            return
        }
        results.push({ prizeName: picked.name, studentId: student?.id, studentName: student?.name })
        history.push({ prizeName: picked.name, drawnAt: drawTime.value })
    }
    winners.value = results
    currentName.value = results[0]!.prizeName
    revision.value++
    void saveDrawRecord(results, poolId, classId)
    triggerSelectedEffect()
}

/** 清空当前奖池中的全部奖品。 */
function clearAll(): void {
    if (!allowWrite()) return
    void (async () => {
        clearAllDialogVisible.value = false
        if (!currentPoolId.value) {
            return
        }

        isLoading.value = true
        try {
            await lotteryManager.clearPool(currentPoolId.value)
            await refreshCurrentPoolState()
            ElMessage.success("已清空当前奖池")
        } catch (error) {
            if (!isApiRequestError(error)) {
                console.error(error)
                ElMessage.error("清空奖池失败")
            }
        } finally {
            isLoading.value = false
        }
    })()
}

/** 清空当前奖池的抽奖历史。 */
function clearRecords(): void {
    if (!allowWrite()) return
    void (async () => {
        const poolId = currentPoolId.value
        const classId = currentClassId.value
        if (!poolId || !classId || isSavingRecord.value || recordsLoading.value || isLoading.value) {
            return
        }

        isLoading.value = true
        try {
            await historyStore.clearRecords(poolId, classId)
            clearRecordsDialogVisible.value = false
            if (poolId === currentPoolId.value && classId === currentClassId.value) {
                records.value = historyStore.getRecords(poolId, classId)
                recordsLoadError.value = false
                ElMessage.success("已清空当前班级的抽奖历史")
            }
        } catch (error) {
            if (!isApiRequestError(error)) {
                console.error(error)
                ElMessage.error("清空抽奖历史失败")
            }
        } finally {
            isLoading.value = false
        }
    })()
}

/** 初始化新版抽奖器工作区。 */
async function initializeWorkspace(): Promise<void> {
    initializing = true
    isLoading.value = true
    try {
        historyStore.hydrate(currentClassId.value)
        await reloadPools(true)
        if (!initializing) return
        await refreshCurrentPoolState()
    } catch (error) {
        if (initializing && !isApiRequestError(error)) {
            console.error(error)
            ElMessage.error("加载抽奖器数据失败")
        }
    } finally {
        if (initializing) {
            initializing = false
            isLoading.value = false
        }
    }
}

watch(canWrite, (allowed) => {
    if (allowed) return
    rollingContext = null
    isRolling.value = false
    if (rollingTimer !== undefined) {
        window.clearInterval(rollingTimer)
        rollingTimer = undefined
    }
}, { flush: "sync" })

watch([() => currentPoolId.value, currentClassId], ([, classId], [, previousClassId]) => {
    if (initializing && classId === previousClassId) return
    if (initializing) {
        initializing = false
        isLoading.value = false
    }
    recordsRequest += 1
    participantsRequest++
    participants.value = []
    participantIds.value = []
    winners.value = []
    studentsRequest += 1
    recordsLoading.value = false
    recordsLoadError.value = false
    clearRecordsDialogVisible.value = false
    if (rollingTimer !== undefined) {
        window.clearInterval(rollingTimer)
        rollingTimer = undefined
    }
    rollingContext = null
    isRolling.value = false
    isSelected.value = false
    prizes.value = []
    records.value = []
    currentName.value = ""
    studentDialogVisible.value = false
    selectedRecord.value = null
    studentOptions.value = []
    if (classId !== previousClassId) historyStore.hydrate(classId)
    void refreshCurrentPoolState()
})

onMounted(() => {
    refreshDrawDay()
    void initializeWorkspace()
})

onBeforeUnmount(() => {
    if (rollingTimer !== undefined) {
        window.clearInterval(rollingTimer)
    }
    if (selectedTimer !== undefined) {
        window.clearTimeout(selectedTimer)
    }
    if (dayTimer !== undefined) {
        window.clearTimeout(dayTimer)
    }
})
</script>

<style scoped>
.round-config { display:flex; gap:10px; flex-wrap:wrap; align-items:center; }
.round-config .display-style { width:96px; }
.round-config .participants { flex:1; min-width:170px; max-width:480px; }
:global(.ta-projecting .tools-lottery-workspace__side), :global(.ta-projecting .tools-lottery-workspace__toolbar), :global(.ta-projecting .round-config) { display:none!important; }
:global(html.ta-projecting .tools-lottery-workspace) { grid-template-rows:auto; }
:global(.ta-projecting .tools-lottery-workspace__stage) { grid-template-columns:minmax(0,1fr)!important; }
:global(.ta-projecting .tools-lottery-display-panel) { min-height:calc(100dvh - 150px); }

.tools-lottery-workspace {
    min-width: 0;
    min-height: 0;
    display: grid;
    grid-template-rows: auto auto minmax(430px, 1fr);
    gap: 14px;
}

.tools-lottery-workspace__toolbar {
    min-width: 0;
    padding: 12px 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    border: 1px solid var(--ta-line);
    border-radius: var(--ta-radius-large);
    background: var(--ta-surface-solid);
    box-shadow: var(--ta-shadow-1);
}

.lottery-toolbar__pool,
.lottery-toolbar__actions {
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
}

.lottery-toolbar__pool {
    flex: 1 1 300px;
}

.lottery-toolbar__eyebrow {
    color: var(--ta-text-tertiary);
    font-size: 12px;
}

.lottery-toolbar__select {
    min-width: 150px;
    max-width: 300px;
    flex: 1;
}

.lottery-toolbar__empty {
    padding: 10px;
    text-align: center;
}

.icon-button,
.ghost-button,
.text-button {
    border: 0;
    color: var(--ta-text-secondary);
    background: #ffffff;
    box-shadow: inset 0 0 0 1px var(--ta-line-strong);
    font-size: 13px;
    font-weight: 620;
    cursor: pointer;
}

.icon-button {
    width: 36px;
    height: 36px;
    padding: 0;
    display: grid;
    place-items: center;
    border-radius: var(--ta-radius-small);
}

.ghost-button,
.text-button {
    min-height: 38px;
    padding: 0 13px;
    border-radius: var(--ta-radius-small);
}

.text-button {
    color: var(--ta-blue);
    background: transparent;
    box-shadow: none;
}

.ghost-button.danger {
    color: var(--ta-red);
    background: var(--ta-red-soft);
    box-shadow: none;
}

.icon-button:disabled,
.ghost-button:disabled {
    opacity: 0.42;
}

.tools-lottery-workspace__stage {
    min-width: 0;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1.7fr) minmax(360px, 0.65fr);
    gap: 14px;
}

.tools-lottery-workspace__side {
    min-width: 0;
    min-height: 0;
    padding: 16px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 10px 6px;
    border: 1px solid var(--ta-line);
    border-radius: var(--ta-radius-large);
    background: var(--ta-surface);
    box-shadow: var(--ta-shadow-1);
}

.lottery-side-switch {
    justify-self: start;
    display: flex;
    flex-wrap: wrap;
    padding: 3px;
    gap: 2px;
    border-radius: 10px;
    background: var(--ta-surface-muted);
}

.lottery-side-switch button {
    min-height: 34px;
    padding: 0 10px;
    display: flex;
    align-items: center;
    gap: 6px;
    border: 0;
    border-radius: var(--ta-radius-small);
    color: var(--ta-text-secondary);
    background: transparent;
    font-size: 14px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
}

.lottery-side-switch button[aria-pressed="true"] {
    color: var(--ta-blue);
    background: var(--ta-surface);
    box-shadow: 0 1px 4px #23392a14;
}

.lottery-side-switch span {
    min-width: 22px;
    padding: 1px 5px;
    border-radius: 999px;
    background: var(--ta-line);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
}

.lottery-side-switch [aria-pressed="true"] span {
    background: var(--ta-blue-soft);
}

.lottery-side-switch button .has-error {
    color: var(--ta-red);
    background: var(--ta-red-soft);
}

@media (min-width: 1081px) {
    :global(html:not(.ta-projecting) .tools-lottery-workspace__stage) { height:max(430px, calc(100dvh - 300px)); }
}

@media (min-width: 2300px) {
    .tools-lottery-workspace__stage {
        grid-template-columns: minmax(0, 1.85fr) 430px;
    }
}

@media (max-width: 1080px) {
    .tools-lottery-workspace { grid-template-rows: auto auto auto; }
    .tools-lottery-workspace__stage {
        grid-template-columns: minmax(0, 1fr);
    }

    .tools-lottery-workspace__side {
        height: clamp(360px, 60dvh, 580px);
    }
}

@media (max-width: 660px) {
    .tools-lottery-workspace__toolbar {
        align-items: stretch;
        flex-direction: column;
    }

    .lottery-toolbar__pool,
    .lottery-toolbar__actions {
        flex: 0 0 auto;
    }

    .lottery-toolbar__select {
        max-width: none;
    }

    .lottery-toolbar__actions {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .lottery-toolbar__actions .ghost-button {
        min-width: 0;
        width: 100%;
        padding-inline: 7px;
        font-size: 12px;
    }

    .tools-lottery-workspace__side {
        padding: 12px;
    }

    .lottery-side-switch button {
        min-height: 44px;
        padding-inline: 6px;
        gap: 4px;
    }
}
</style>
