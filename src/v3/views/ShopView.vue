<template>
    <div class="shop-view">
        <PageHeader eyebrow="REWARDS STORE" title="积分商城" description="管理课堂奖品，查看库存与兑换记录。" />
        <ShopOverviewBanner v-if="activeTab === 'manage'" :active-class-name="activeClassName" :active-semester-name="activeSemesterName"
            :can-mutate-shop="canMutateShop" :is-archived-semester="isArchivedSemester" :metric-items="overviewMetrics"
            :prize-count="prizes.length" @add-prize="openAddPrizeDialog" @open-import="openImportDialog"
            @view-records="handleViewRecords" />

        <div v-if="isArchivedSemester" class="shop-view__notice">
            <i-ep-warning-filled class="shop-view__notice-icon" />
            <span>当前为归档学期，仅支持浏览奖品，不支持学生兑换。</span>
        </div>

        <section class="shop-view__tabs">
            <button type="button" class="shop-view__tab-button" :class="{ 'is-active': activeTab === 'overview' }"
                @click="activeTab = 'overview'">
                兑换奖品
            </button>
            <button type="button" class="shop-view__tab-button" :class="{ 'is-active': activeTab === 'manage' }"
                @click="activeTab = 'manage'">奖品管理</button>
            <button type="button" class="shop-view__tab-button" :class="{ 'is-active': activeTab === 'records' }"
                @click="activeTab = 'records'">
                兑换记录
            </button>
        </section>

        <div v-if="hasActiveClass && activeTab !== 'manage'" class="exchange-filter">
            <el-select v-model="customer" filterable clearable placeholder="选择学生查看可兑奖品" aria-label="兑换学生" @focus="ensureStudentsLoaded">
                <el-option v-for="student in studentsForExchange" :key="student.id" :value="student.id"
                    :label="student.name + ' · ' + student.availablePoints + ' 分'" />
            </el-select>
            <label v-if="activeTab === 'overview'"><input type="checkbox" v-model="affordable" :disabled="!customer" /> 只看可兑换</label>
            <span v-if="activeTab === 'records' && customer">仅显示所选学生的兑换记录</span>
        </div>
        <div v-if="activeTab !== 'records'" class="exchange-filter">
            <input v-model="search" type="search" placeholder="搜索奖品" aria-label="搜索奖品" />
            <el-select v-model="category" class="prize-filter" aria-label="奖品分类" placement="bottom" :empty-values="[null, undefined]">
                <el-option label="全部分类" value="" />
                <el-option v-for="name in categories" :key="name" :value="name" :label="name" />
            </el-select>
            <el-select v-model="orderBy" class="prize-filter prize-sort" aria-label="奖品排序" placement="bottom-end">
                <el-option label="默认排序" value="default" />
                <el-option label="热门兑换" value="popular" />
                <el-option label="积分从低到高" value="points" />
                <el-option label="低库存优先" value="stock" />
            </el-select>
        </div>
        <div v-if="highlightId && activeTab === 'overview'" class="shop-view__notice">
            搜索定位到 {{ prizeIdMap[highlightId]?.name || '指定奖品' }} <button class="ghost-button" type="button" @click="highlightId = 0">全部奖品</button>
        </div>
        <p v-if="loadError" role="alert" class="shop-view__notice">{{ loadError }} <button type="button" class="ghost-button" @click="reloadShop">重试</button></p>
        <div v-if="activeTab !== 'records'" key="overview" class="shop-view__content-grid">
            <ShopPrizeShelf :items="filteredPrizes" :manage="activeTab === 'manage'" :balance="activeTab === 'overview' ? balance : undefined"
                :counts="prizeCounts" :redeemed="recentExchange" :highlighted="highlightId" :filtered="prizes.length > 0" :can-exchange="canMutateShop" @delete="requestDeletePrize"
                @edit="openEditPrizeDialog" @exchange="openExchangeDialog" />

            <ShopRecordsPanel :records="recentRecords" :loading="recordsLoading" :total="recordsTotal"
                :page-size="recordsPageSize" :current-page="recordsCurrentPage" :student-id-name-map="studentIdNameMap"
                :prize-id-map="prizeIdMap" preview :writable="canMutateShop && !changingOrder" @use-voucher="requestVoucher" @open-full="handleViewRecords" @undo="requestUndoExchange" />
        </div>

        <ShopRecordsPanel v-else key="records" :records="records" :loading="recordsLoading" :total="recordsTotal"
            :page-size="recordsPageSize" :current-page="recordsCurrentPage" :student-id-name-map="studentIdNameMap"
            :prize-id-map="prizeIdMap" :writable="canMutateShop && !changingOrder" @use-voucher="requestVoucher" @page-change="handleRecordsPageChange" @undo="requestUndoExchange" />

        <ShopPrizeEditorDialog v-model="itemDialogVisible" :form="itemForm" :mode="itemDialogMode" @save="savePrize" />

        <ShopExchangeDialog v-model="exchangeDialogVisible" :available-points-by-student-id="availablePointsByStudentId"
            :form="exchangeForm" :max-count="Math.max(1, selectedPrizeInfo.stock)" :prize="selectedPrizeInfo"
            :required-points="requiredPoints" :students="studentsForExchange" :busy="exchangeSubmitting"
            :can-exchange="canMutateShop" :error="exchangeError" @confirm="confirmExchange"
            @update:student-id="exchangeForm.studentId = $event" @update:count="exchangeForm.count = $event" />

        <ShopImportDialog v-model="importDialogVisible" @confirm="confirmImport" />

        <StudentsConfirmDialog v-model="deleteDialogVisible" title="删除商品" eyebrow="风险操作"
            description="删除后该商品会从当前商城中移除，已有兑换记录不会被自动删除，请确认后再执行。" :message="deleteDialogMessage" confirm-text="确认删除"
            @confirm="confirmDeletePrize" />

        <StudentsConfirmDialog v-model="voucherVisible" title="核销奖励券" eyebrow="奖励券"
            description="整单一次核销，核销后无法撤销兑换。" :message="voucherMessage" confirm-text="确认核销" @confirm="confirmVoucher" />
        <StudentsConfirmDialog v-model="undoDialogVisible" title="撤销兑换" eyebrow="风险操作"
            description="撤销后会回退本次兑换产生的库存和积分变更，请确认这条记录确实需要撤销。" :message="undoDialogMessage" confirm-text="确认撤销"
            @confirm="confirmUndoExchange" />
    </div>
</template>

<script setup lang="ts">
import { requestId as newRequestId } from '@/utils/requestId'
import { useAgentPage } from '@/v3/composables/useAgentPage'
import PageHeader from "@/components/common/PageHeader.vue";
import { useBusinessAccess } from "@/composables/useBusinessAccess";
import { computed, inject, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue"
import { routeLocationKey } from "vue-router"
import { ElMessage } from "element-plus"
import { studentManager } from "@/managers/student"
import { shopManager } from "@/managers/shop"
import { useCacheStore } from "@/stores/cacheStore"
import { AGENT_ACTION_SUCCEEDED_EVENT, type AgentActionSucceededDetail } from "@/utils/agentEvents"
import type { CreatePrizeReq, Prize, PrizeRecord } from "@/types/mall"
import type { StudentDTO } from "@/types/student"
import StudentsConfirmDialog from "@/v3/components/students/StudentsConfirmDialog.vue"
import ShopExchangeDialog from "@/v3/components/shop/ShopExchangeDialog.vue"
import ShopImportDialog from "@/v3/components/shop/ShopImportDialog.vue"
import ShopOverviewBanner from "@/v3/components/shop/ShopOverviewBanner.vue"
import ShopPrizeEditorDialog from "@/v3/components/shop/ShopPrizeEditorDialog.vue"
import ShopPrizeShelf from "@/v3/components/shop/ShopPrizeShelf.vue"
import ShopRecordsPanel from "@/v3/components/shop/ShopRecordsPanel.vue"

defineOptions({ name: "ShopView" })

function openImportDialog(): void {
    if (allowImportExport()) importDialogVisible.value = true
}

/** 定义商城页签结构。 */
type ShopViewTab = "overview" | "records" | "manage"

/** 定义商城概览指标结构。 */
interface ShopOverviewMetricItem {
    detail: string
    id: string
    label: string
    toneClass: string
    value: string
}

/** 定义商品编辑表单结构。 */
interface ShopPrizeFormState {
    category: string
    image_url: string
    is_voucher: boolean
    expected_stock?: number
    description: string
    icon: string
    id: number
    name: string
    points: number
    stock: number
}

/** 定义兑换表单结构。 */
interface ShopExchangeFormState {
    count: number
    prizeId: number
    studentId: number | null
}

/** 定义兑换学生选项结构。 */
interface ShopExchangeStudentOption {
    availablePoints: number
    id: number
    name: string
}

/** 定义兑换商品预览结构。 */
interface ShopExchangePrizeInfo {
    description: string
    icon: string
    name: string
    points: number
    stock: number
}

const { canWrite, allowWrite, allowImportExport } = useBusinessAccess()
const cacheStore = useCacheStore()

const route = inject(routeLocationKey, null)
const activeTab = ref<ShopViewTab>(route?.query.tab === "records" ? "records" : "overview")
const highlightId = ref(Number(route?.query.prize) || 0)
const customer = ref<number | null>(Number(route?.query.student) || null)
const category = ref("")
const search = ref("")
const affordable = ref(false)
const orderBy = ref("default")
const prizeCounts = ref<Record<number,number>>({})
const recentExchange = ref<number>()
const loadError = ref("")
const voucherVisible = ref(false)
const voucher = ref<PrizeRecord>()
const changingOrder = ref(false)
const voucherMessage = computed(() => `确认已为${voucher.value?.student_name || '这位学生'}兑现「${voucher.value?.description || '奖励券'}」吗？`)
let exchangeIntent: { key:string; id:string } | undefined
let highlightTimer: ReturnType<typeof setTimeout> | undefined
const categories = computed(() => [...new Set(prizes.value.flatMap(p => p.category ? [p.category] : []))])
const balance = computed(() => customer.value ? availablePointsByStudentId.value[customer.value] : undefined)
const filteredPrizes = computed(() => {
    const rows = prizes.value.filter(p =>
        (!search.value.trim() || p.name?.toLowerCase().includes(search.value.toLowerCase().trim())) &&
        (!category.value || category.value === p.category) &&
        (activeTab.value === 'manage' || ((!highlightId.value || p.id === highlightId.value) &&
            (!customer.value || !affordable.value || ((p.stock || 0) > 0 && (p.points || 0) <= (balance.value ?? 0))))))
    if (orderBy.value === 'popular') rows.sort((a,b) => (prizeCounts.value[b.id || 0] || 0) - (prizeCounts.value[a.id || 0] || 0))
    if (orderBy.value === 'points') rows.sort((a,b) => (a.points || 0) - (b.points || 0))
    if (orderBy.value === 'stock') rows.sort((a,b) => (a.stock || 0) - (b.stock || 0))
    return rows
})
const students = ref<StudentDTO[]>([])
const prizes = ref<Prize[]>([])
const records = ref<PrizeRecord[]>([])
const recordsTotal = ref(0)
const recordsLoading = ref(false)
const recordsPageSize = ref(6)
const recordsCurrentPage = ref(1)

const itemDialogVisible = ref(false)
const itemDialogMode = ref<"add" | "edit">("add")
const importDialogVisible = ref(false)
const exchangeDialogVisible = ref(false)
const exchangeSubmitting = ref(false)
const exchangeError = ref("")
const deleteDialogVisible = ref(false)
const pendingDeletePrize = ref<Prize | null>(null)
const undoDialogVisible = ref(false)
const pendingUndoRecord = ref<PrizeRecord | null>(null)

const itemForm = reactive<ShopPrizeFormState>({
    category: "", image_url: "", is_voucher: false,
    description: "",
    icon: "goods-filled",
    id: 0,
    name: "",
    points: 0,
    stock: 1,
})

const exchangeForm = reactive<ShopExchangeFormState>({
    count: 1,
    prizeId: 0,
    studentId: null,
})

let studentsLoadedForClassId: number | null = null
let lastStudentsRequestId = 0
let lastRecordsRequestId = 0
let shopViewActive = true

/** 返回当前激活的班级 ID。 */
const activeClassId = computed<number | null>(() => cacheStore.getActiveClassId())

/** 返回当前班级名称。 */
const activeClassName = computed<string>(() => cacheStore.getActiveClassName()?.trim() || "未选择班级")

/** 返回当前学期名称。 */
const activeSemesterName = computed<string>(() => cacheStore.getActiveSemesterName()?.trim() || "当前学期")

/** 返回当前学期状态值。 */
const activeSemesterStatus = computed<number | null>(() => cacheStore.getActiveSemesterStatus())

/** 返回是否已选择班级。 */
const hasActiveClass = computed<boolean>(() => typeof activeClassId.value === "number")

/** 返回当前是否为归档学期。 */
const isArchivedSemester = computed<boolean>(() => hasActiveClass.value && activeSemesterStatus.value === 2)

/** 返回商城当前是否允许兑换。 */
const canMutateShop = computed<boolean>(() => canWrite.value && hasActiveClass.value && !isArchivedSemester.value)

function captureShopScope() {
    return { userId: cacheStore.profile?.id, classId: activeClassId.value, semesterId: cacheStore.getActiveSemesterId() }
}

function isCurrentShopScope(scope: ReturnType<typeof captureShopScope>): boolean {
    return shopViewActive && scope.userId === cacheStore.profile?.id && scope.classId === activeClassId.value
        && scope.semesterId === cacheStore.getActiveSemesterId()
}

/** 返回商品 ID 映射表。 */
const prizeIdMap = computed<Record<number, Prize>>(() => {
    const prizeMap: Record<number, Prize> = {}

    for (const prize of prizes.value) {
        const prizeId = toNumber(prize.id, 0)
        if (!prizeId) {
            continue
        }

        prizeMap[prizeId] = prize
    }

    return prizeMap
})

/** 返回学生名称映射表。 */
const studentIdNameMap = computed<Record<number, string>>(() => {
    const studentMap: Record<number, string> = {}

    for (const student of students.value) {
        const studentId = toNumber(student.id, 0)
        const studentName = student.name?.trim() || ""

        if (!studentId || !studentName) {
            continue
        }

        studentMap[studentId] = studentName
    }

    return studentMap
})

/** 返回学生可用积分映射表。 */
const availablePointsByStudentId = computed<Record<number, number>>(() => {
    const pointsMap: Record<number, number> = {}

    for (const student of students.value) {
        const studentId = toNumber(student.id, 0)
        if (!studentId) {
            continue
        }

        pointsMap[studentId] = toNumber(student.available_points, 0)
    }

    return pointsMap
})

/** 返回兑换弹窗使用的学生选项。 */
const studentsForExchange = computed<ShopExchangeStudentOption[]>(() => {
    return students.value
        .map((student) => ({
            availablePoints: toNumber(student.available_points, 0),
            id: toNumber(student.id, 0),
            name: student.name?.trim() || "",
        }))
        .filter((student) => student.id > 0 && student.name)
        .sort((currentItem, nextItem) => nextItem.availablePoints - currentItem.availablePoints)
})

/** 返回当前选中的商品。 */
const selectedPrize = computed<Prize | null>(() => {
    if (!exchangeForm.prizeId) {
        return null
    }

    return prizeIdMap.value[exchangeForm.prizeId] ?? null
})

/** 返回兑换弹窗的商品预览信息。 */
useAgentPage(() => {
    const item = highlightId.value ? prizeIdMap.value[highlightId.value] : filteredPrizes.value.length === 1 ? filteredPrizes.value[0] : undefined
    return { student: customer.value ?? undefined, prize: item?.id, label: item?.name }
})

const selectedPrizeInfo = computed<ShopExchangePrizeInfo>(() => ({
    description: selectedPrize.value?.description?.trim() || "",
    icon: selectedPrize.value?.icon?.trim() || "goods-filled",
    name: selectedPrize.value?.name?.trim() || "课堂奖励",
    points: toNumber(selectedPrize.value?.points, 0),
    stock: toNumber(selectedPrize.value?.stock, 0),
}))

/** 返回当前兑换需要消耗的总积分。 */
const requiredPoints = computed<number>(() => {
    return Math.max(1, toNumber(exchangeForm.count, 1)) * toNumber(selectedPrize.value?.points, 0)
})

/** 返回最近兑换记录。 */
const recentRecords = computed<PrizeRecord[]>(() => records.value.slice(0, 5))

/** 返回删除商品确认弹窗文案。 */
const deleteDialogMessage = computed<string>(() => {
    const prizeName = pendingDeletePrize.value?.name?.trim() || "未命名商品"
    return `确定删除商品“${prizeName}”吗？`
})

/** 返回撤销兑换确认弹窗文案。 */
const undoDialogMessage = computed<string>(() => {
    const record = pendingUndoRecord.value
    if (!record) {
        return "确定撤销这条兑换记录吗？"
    }

    const studentName = record.student_name?.trim()
        || studentIdNameMap.value[toNumber(record.student_id, 0)]
        || "该学生"

    return `确定撤销“${studentName}”的兑换记录吗？`
})

/** 返回商品库存总量。 */
const totalPrizeStock = computed<number>(() => {
    return prizes.value.reduce((total, prize) => total + toNumber(prize.stock, 0), 0)
})

/** 返回可兑换商品数量。 */
const exchangeablePrizeCount = computed<number>(() => {
    return prizes.value.filter((prize) => toNumber(prize.stock, 0) > 0).length
})

/** 返回最近一次兑换摘要。 */
const latestRecordSummary = computed<string>(() => {
    const latestRecord = records.value[0]
    if (!latestRecord) {
        return "当前班级还没有兑换记录"
    }

    const studentName = latestRecord.student_name?.trim()
        || studentIdNameMap.value[toNumber(latestRecord.student_id, 0)]
        || "某位同学"
    const prizeName = prizeIdMap.value[toNumber(latestRecord.prize_id, 0)]?.name?.trim() || "奖励商品"
    const recordCount = toNumber(latestRecord.count, 0)

    return `${studentName} 最近兑换了 ${recordCount} 个 ${prizeName}`
})

/** 返回商城顶部概览指标。 */
const overviewMetrics = computed<ShopOverviewMetricItem[]>(() => [
    {
        detail: prizes.value.length > 0 ? "支持新增、编辑、删除和 Excel 导入" : "点击右上角按钮开始配置奖品",
        id: "prize-count",
        label: "商城奖品",
        toneClass: "metric-card--violet",
        value: `${prizes.value.length} 个`,
    },
    {
        detail: `${exchangeablePrizeCount.value} 个商品可立即兑换`,
        id: "stock-count",
        label: "当前库存",
        toneClass: "metric-card--amber",
        value: `${totalPrizeStock.value}`,
    },
    {
        detail: latestRecordSummary.value,
        id: "record-count",
        label: "兑换记录",
        toneClass: "metric-card--emerald",
        value: `${recordsTotal.value} 条`,
    },
])

/** 将任意值转换为数字。 */
function toNumber(value: unknown, fallback = 0): number {
    const parsedValue = typeof value === "number" ? value : Number(value)
    return Number.isFinite(parsedValue) ? parsedValue : fallback
}

/** 打开新增商品弹窗。 */
function openAddPrizeDialog(): void {
    if (!allowWrite()) return
    itemDialogMode.value = "add"
    itemForm.category = itemForm.image_url = ""
    itemForm.is_voucher = false
    itemForm.expected_stock = undefined
    itemForm.id = 0
    itemForm.name = ""
    itemForm.points = 0
    itemForm.stock = 1
    itemForm.description = ""
    itemForm.icon = "goods-filled"
    itemDialogVisible.value = true
}

/** 打开编辑商品弹窗。 */
function openEditPrizeDialog(prize: Prize): void {
    if (!allowWrite()) return
    itemDialogMode.value = "edit"
    itemForm.category = prize.category || ""
    itemForm.image_url = prize.image_url || ""
    itemForm.is_voucher = !!prize.is_voucher
    itemForm.expected_stock = prize.stock ?? 0
    itemForm.id = toNumber(prize.id, 0)
    itemForm.name = prize.name?.trim() || ""
    itemForm.points = toNumber(prize.points, 0)
    itemForm.stock = toNumber(prize.stock, 0)
    itemForm.description = prize.description?.trim() || ""
    itemForm.icon = prize.icon?.trim() || "goods-filled"
    itemDialogVisible.value = true
}

/** 保存商品新增或编辑结果。 */
async function savePrize(): Promise<void> {
    if (!allowWrite()) return
    if (!canMutateShop.value) return
    if (itemForm.image_url && !itemForm.image_url.startsWith("https://")) {
        ElMessage.warning("请使用 HTTPS 图片链接")
        return
    }
    if (!itemForm.name.trim()) {
        ElMessage.warning("请输入商品名称")
        return
    }

    if (itemForm.points <= 0) {
        ElMessage.warning("兑换积分必须大于 0")
        return
    }

    if (itemDialogMode.value === "add" && itemForm.stock <= 0) {
        ElMessage.warning("新建商品时库存必须大于 0")
        return
    }

    if (itemDialogMode.value === "edit" && itemForm.stock < 0) {
        ElMessage.warning("库存不能小于 0")
        return
    }

    try {
        if (itemDialogMode.value === "add") {
            const createPayload: CreatePrizeReq = {
                category: itemForm.category.trim(), image_url: itemForm.image_url.trim(), is_voucher: itemForm.is_voucher,
                description: itemForm.description.trim(),
                icon: itemForm.icon,
                name: itemForm.name.trim(),
                points: itemForm.points,
                stock: itemForm.stock,
            }

            await shopManager.createPrize(createPayload)
            ElMessage.success("商品添加成功")
        } else {
            if (!itemForm.id) {
                ElMessage.error("商品 ID 异常")
                return
            }

            await shopManager.updatePrize(itemForm.id, {
                expected_stock: itemForm.expected_stock,
                category: itemForm.category.trim(), image_url: itemForm.image_url.trim(), is_voucher: itemForm.is_voucher,
                description: itemForm.description.trim(),
                icon: itemForm.icon,
                name: itemForm.name.trim(),
                points: itemForm.points,
                stock: itemForm.stock,
            })
            ElMessage.success("商品更新成功")
        }

        itemDialogVisible.value = false
        await refreshPrizes()
    } catch (error) {
        console.error(error)
    }
}

/** 请求删除指定商品。 */
function requestDeletePrize(prize: Prize): void {
    if (!allowWrite()) return
    pendingDeletePrize.value = prize
    deleteDialogVisible.value = true
}

/** 确认删除当前商品。 */
async function confirmDeletePrize(): Promise<void> {
    if (!allowWrite()) return
    const prize = pendingDeletePrize.value
    deleteDialogVisible.value = false
    if (!prize) {
        return
    }

    const prizeId = toNumber(prize.id, 0)
    if (!prizeId) {
        ElMessage.error("商品 ID 异常")
        pendingDeletePrize.value = null
        return
    }

    try {
        await shopManager.deletePrize(prizeId)
        ElMessage.success("商品已删除")
        await refreshPrizes()
    } catch (error) {
        console.error(error)
    } finally {
        pendingDeletePrize.value = null
    }
}

/** 打开兑换弹窗。 */
async function openExchangeDialog(prize: Prize): Promise<void> {
    if (exchangeSubmitting.value) return
    if (!allowWrite()) return
    if (!activeClassId.value) {
        ElMessage.warning("请先选择班级")
        return
    }

    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持兑换奖品")
        return
    }

    if (toNumber(prize.stock, 0) <= 0) {
        ElMessage.warning("当前商品库存不足")
        return
    }

    const scope = captureShopScope()
    const studentsReady = await ensureStudentsLoaded()
    if (!isCurrentShopScope(scope)) return
    if (!studentsReady) {
        ElMessage.warning("学生积分加载失败，请重试")
        return
    }
    if (students.value.length === 0) {
        ElMessage.warning("当前班级暂无学生")
        return
    }

    exchangeForm.prizeId = toNumber(prize.id, 0)
    exchangeForm.studentId = customer.value || null
    exchangeForm.count = 1
    exchangeError.value = ""
    exchangeDialogVisible.value = true
}

/** 确认提交兑换请求。 */
async function confirmExchange(): Promise<void> {
    if (exchangeSubmitting.value) return
    if (!allowWrite()) return
    const classId = activeClassId.value
    if (!classId) {
        ElMessage.warning("请先选择班级")
        return
    }

    if (isArchivedSemester.value) {
        ElMessage.warning("归档学期不支持兑换奖品")
        return
    }

    if (!exchangeForm.studentId || !students.value.some(student => student.id === exchangeForm.studentId)) {
        exchangeError.value = "请选择兑换学生"
        return
    }

    if (!Number.isInteger(exchangeForm.count) || exchangeForm.count <= 0) {
        exchangeError.value = "兑换数量必须为大于 0 的整数"
        return
    }

    if (!selectedPrize.value) {
        exchangeError.value = "商品不存在"
        return
    }

    const prizeStock = toNumber(selectedPrize.value.stock, 0)
    if (prizeStock < exchangeForm.count) {
        exchangeError.value = "商品库存不足"
        return
    }

    const availablePoints = availablePointsByStudentId.value[exchangeForm.studentId] ?? 0
    if (availablePoints < requiredPoints.value) {
        exchangeError.value = `学生可用积分不足，当前 ${availablePoints}，需要 ${requiredPoints.value}`
        return
    }

    const scope = captureShopScope()
    const prizeId = toNumber(selectedPrize.value.id, 0)
    if (!prizeId || toNumber(selectedPrize.value.points, 0) <= 0) {
        exchangeError.value = "商品兑换信息异常，请刷新后重试"
        return
    }
    const studentId = exchangeForm.studentId
    const count = exchangeForm.count
    const studentName = studentIdNameMap.value[studentId] || "该学生"
    const prizeName = selectedPrize.value.name?.trim() || "商品"
    exchangeSubmitting.value = true
    exchangeError.value = ""
    try {
        const price = selectedPrize.value.points
        const key = JSON.stringify([classId, scope.semesterId, prizeId, studentId, count, price])
        if (exchangeIntent?.key !== key) exchangeIntent = { key, id: newRequestId() }
        await shopManager.exchangePrize(classId, prizeId, studentId, count, {
            client_request_id: exchangeIntent.id, semester_id: scope.semesterId || undefined, expected_points: price,
        })
        if (!isCurrentShopScope(scope)) return
        exchangeIntent = undefined
        recentExchange.value = prizeId
        clearTimeout(highlightTimer)
        highlightTimer = setTimeout(() => { recentExchange.value = undefined }, 1300)
        ElMessage.success(`${studentName} 已成功兑换 ${count} 个 ${prizeName}`)
        exchangeDialogVisible.value = false
        studentsLoadedForClassId = null
        const results = await Promise.all([refreshPrizes(), loadRecordsPage(1), ensureStudentsLoaded()])
        if (isCurrentShopScope(scope) && results.some(refreshed => !refreshed)) {
            ElMessage.warning("兑换已完成，部分数据刷新失败，请刷新页面查看最新库存和记录。")
        }
    } catch (error) {
        if (isCurrentShopScope(scope)) {
            exchangeError.value = error instanceof Error ? error.message : "兑换失败，请稍后重试"
        }
    } finally {
        exchangeSubmitting.value = false
    }
}

function requestVoucher(record: PrizeRecord) {
    if (!canMutateShop.value || changingOrder.value || !record.is_voucher || record.used_at) return
    voucher.value = record
    voucherVisible.value = true
}
async function confirmVoucher() {
    if (!allowWrite() || !canMutateShop.value || changingOrder.value || !voucher.value?.id) return
    const scope = captureShopScope()
    changingOrder.value = true
    voucherVisible.value = false
    try {
        await shopManager.useVoucher(voucher.value.id)
        if (!isCurrentShopScope(scope)) return
        ElMessage.success("奖励券已核销")
        await loadRecordsPage(recordsCurrentPage.value)
    } catch {
        if (isCurrentShopScope(scope)) ElMessage.warning("请刷新兑换记录核对核销状态")
    } finally {
        changingOrder.value = false
    }
}

/** 请求撤销兑换记录。 */
function requestUndoExchange(record: PrizeRecord): void {
    if (!allowWrite() || !canMutateShop.value || changingOrder.value || record.used_at) return
    pendingUndoRecord.value = record
    undoDialogVisible.value = true
}

/** 确认撤销当前兑换记录。 */
async function confirmUndoExchange(): Promise<void> {
    if (!allowWrite()) return
    if (!canMutateShop.value || changingOrder.value) return
    const scope = captureShopScope()
    const record = pendingUndoRecord.value
    undoDialogVisible.value = false
    if (!record) {
        return
    }

    const orderId = toNumber(record.id, 0)
    if (!orderId) {
        ElMessage.error("记录 ID 异常")
        pendingUndoRecord.value = null
        return
    }

    try {
        changingOrder.value = true
        await shopManager.undoExchangePrize(orderId)
        if (!isCurrentShopScope(scope)) return
        studentsLoadedForClassId = null
        ElMessage.success("兑换记录已撤销")
        const page = records.value.length === 1 ? Math.max(1, recordsCurrentPage.value - 1) : recordsCurrentPage.value
        await Promise.all([refreshPrizes(), loadRecordsPage(page), ensureStudentsLoaded()])
    } catch (error) {
        console.error(error)
    } finally {
        changingOrder.value = false
        pendingUndoRecord.value = null
    }
}

/** 批量导入商品。 */
async function confirmImport(items: CreatePrizeReq[]): Promise<void> {
    if (!allowImportExport()) return
    if (items.length === 0) {
        ElMessage.warning("当前没有可导入的商品")
        return
    }

    let successCount = 0
    for (const item of items) {
        if (!allowImportExport()) return
        try {
            await shopManager.createPrize(item)
            successCount += 1
        } catch (error) {
            console.error(error)
        }
    }

    ElMessage.success(`成功导入 ${successCount} 个奖品`)
    await refreshPrizes()
}

/** 按需加载当前班级学生数据。 */
async function ensureStudentsLoaded(): Promise<boolean> {
    const classId = activeClassId.value
    const scope = captureShopScope()
    if (!classId) {
        students.value = []
        studentsLoadedForClassId = null
        return true
    }

    if (studentsLoadedForClassId === classId && students.value.length > 0) {
        return true
    }

    const requestId = ++lastStudentsRequestId

    try {
        const studentList = await studentManager.list(classId)
        if (requestId !== lastStudentsRequestId || !isCurrentShopScope(scope)) {
            return false
        }

        students.value = studentList
        studentsLoadedForClassId = classId
        return true
    } catch (error) {
        console.error(error)
        if (requestId !== lastStudentsRequestId || !isCurrentShopScope(scope)) {
            return false
        }

        students.value = []
        studentsLoadedForClassId = null
        return false
    }
}

/** 刷新商品列表。 */
async function refreshPrizes(): Promise<boolean> {
    try {
        const userId = cacheStore.profile?.id
        const nextPrizes = await shopManager.listPrizes()
        if (!shopViewActive || userId !== cacheStore.profile?.id) return false
        prizes.value = nextPrizes
        return true
    } catch (error) {
        console.error(error)
        return false
    }
}

/** 按页加载兑换记录。 */
async function loadRecordsPage(page: number): Promise<boolean> {
    const scope = captureShopScope()
    const requestId = ++lastRecordsRequestId
    const classId = activeClassId.value
    if (!classId) {
        records.value = []
        recordsTotal.value = 0
        recordsCurrentPage.value = 1
        recordsLoading.value = false
        return true
    }

    recordsLoading.value = true

    try {
        const nextPage = Math.max(1, toNumber(page, 1))
        recordsCurrentPage.value = nextPage

        const response = await shopManager.listPrizeRecords({
            class_id: classId,
            student_id: activeTab.value === 'records' && customer.value ? customer.value : undefined,
            include_counts: 1,
            limit: recordsPageSize.value,
            offset: (nextPage - 1) * recordsPageSize.value,
        })

        if (requestId !== lastRecordsRequestId || !isCurrentShopScope(scope)) return false
        prizeCounts.value = response.prize_counts ?? {}
        records.value = [...(response.items ?? [])].sort((currentItem, nextItem) => {
            return toNumber(nextItem.id, 0) - toNumber(currentItem.id, 0)
        })
        recordsTotal.value = toNumber(response.total, 0)
        return true
    } catch (error) {
        console.error(error)
        return false
    } finally {
        if (requestId === lastRecordsRequestId) recordsLoading.value = false
    }
}

/** 切换到兑换记录视图。 */
function handleViewRecords(): void {
    activeTab.value = "records"
}

/** 处理兑换记录分页切换。 */
async function handleRecordsPageChange(page: number): Promise<void> {
    await loadRecordsPage(page)
}

let pendingAgentRecordsRefresh: AgentActionSucceededDetail | null = null

function matchesAgentScope(scope: AgentActionSucceededDetail): boolean {
    return scope.userId === cacheStore.profile?.id && scope.classId === cacheStore.getActiveClassId()
        && scope.semesterId === cacheStore.getActiveSemesterId()
}

function handleAgentActionSucceeded(event: CustomEvent<AgentActionSucceededDetail>): void {
    const scope = event.detail
    if (!matchesAgentScope(scope)) return
    const refreshStudents = studentsLoadedForClassId !== null || exchangeDialogVisible.value
    studentsLoadedForClassId = null
    if (refreshStudents) void ensureStudentsLoaded()
    if (scope.kind === "redeem") {
        void refreshPrizes()
        if (recordsLoading.value) pendingAgentRecordsRefresh = scope
        else void loadRecordsPage(recordsCurrentPage.value)
    }
}

watch(recordsLoading, (loading) => {
    if (loading || !pendingAgentRecordsRefresh) return
    const scope = pendingAgentRecordsRefresh
    pendingAgentRecordsRefresh = null
    if (matchesAgentScope(scope)) void loadRecordsPage(recordsCurrentPage.value)
})

onMounted(() => window.addEventListener(AGENT_ACTION_SUCCEEDED_EVENT, handleAgentActionSucceeded))
onBeforeUnmount(() => {
    shopViewActive = false
    clearTimeout(highlightTimer)
    window.removeEventListener(AGENT_ACTION_SUCCEEDED_EVENT, handleAgentActionSucceeded)
    pendingAgentRecordsRefresh = null
})

async function reloadShop() {
    const scope = captureShopScope()
    loadError.value = ""
    const results = await Promise.all([refreshPrizes(), loadRecordsPage(1), ensureStudentsLoaded()])
    if (isCurrentShopScope(scope) && results.some(ok => !ok)) loadError.value = "部分数据加载失败"
}
onMounted(reloadShop)

watch(() => route?.query, query => {
    activeTab.value = query?.tab === 'records' ? 'records' : 'overview'
    customer.value = Number(query?.student) || null
    highlightId.value = Number(query?.prize) || 0
    search.value = category.value = ""
    affordable.value = false
})

watch([activeClassId, () => cacheStore.profile?.id, () => cacheStore.getActiveSemesterId()], async () => {
    lastStudentsRequestId += 1
    customer.value = null
    exchangeIntent = undefined
    voucherVisible.value = undoDialogVisible.value = itemDialogVisible.value = deleteDialogVisible.value = false
    pendingUndoRecord.value = null
    voucher.value = undefined
    prizeCounts.value = {}
    exchangeDialogVisible.value = false
    exchangeError.value = ""
    students.value = []
    studentsLoadedForClassId = null
    records.value = []
    recordsTotal.value = 0
    await reloadShop()
})

watch(() => [exchangeForm.studentId, exchangeForm.count], () => {
    exchangeError.value = ""
})

watch(canMutateShop, allowed => {
    if (!allowed) exchangeDialogVisible.value = false
})

watch([activeTab, customer], async ([tab, student], [previousTab, previousStudent]) => {
    if (!student) affordable.value = false
    if (tab === 'records' || previousTab === 'records') {
        if (student !== previousStudent || student || recordsCurrentPage.value !== 1) await loadRecordsPage(1)
    }
})
</script>

<style scoped>
.shop-view {
    display: grid;
    gap: 20px;
}

.shop-view__notice {
    min-height: 44px;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    gap: 9px;
    border: 1px solid #f0dfb8;
    border-radius: 12px;
    color: var(--ta-orange);
    background: var(--ta-orange-soft);
    font-size: 13px;
}

.shop-view__notice-icon {
    width: 18px;
    height: 18px;
    flex: 0 0 auto;
}

.shop-view__tabs {
    width: fit-content;
    min-height: 34px;
    padding: 3px;
    display: inline-flex;
    align-items: center;
    gap: 2px;
    border-radius: 10px;
    background: var(--ta-surface-muted);
}

.shop-view__tab-button {
    min-height: 28px;
    padding: 0 12px;
    border: 0;
    border-radius: 8px;
    color: var(--ta-text-secondary);
    background: transparent;
    font-size: 13px;
    cursor: pointer;
}

.shop-view__tab-button.is-active {
    color: var(--ta-text);
    background: var(--ta-blue-soft);
    box-shadow: none;
    font-weight: 500;
}

.shop-view__content-grid {
    min-width: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 350px;
    gap: 20px;
    align-items: stretch;
}

@media (min-width: 1800px) {
    .shop-view__content-grid {
        grid-template-columns: minmax(0, 1fr) 400px;
    }
}

@media (min-width: 2300px) {
    .shop-view__content-grid {
        grid-template-columns: minmax(0, 1fr) 450px;
    }
}

@media (max-width: 1180px) {
    .shop-view__content-grid {
        grid-template-columns: 1fr;
    }
}
.shop-view { grid-template-columns:minmax(0,1fr); gap:14px; }
.shop-view__tab-button { min-height:42px; font-weight:550; font-size:14px; }
.shop-view__tabs { margin:0; background:var(--ta-surface-solid); border:1px solid var(--ta-line); }
.shop-view__tab-button.is-active { background:var(--ta-blue-soft); color:var(--ta-blue); }
.exchange-filter { display:flex; flex-wrap:wrap; align-items:center; gap:8px; font-size:14px; color:var(--ta-text-secondary); }
.exchange-filter .el-select { max-width:360px; flex:1 1 175px; min-width:0; }
.exchange-filter :deep(.el-select__wrapper) { min-height:44px; }
.exchange-filter label { display:inline-flex; align-items:center; gap:3px; min-height:42px; }
.exchange-filter input[type=search] { flex:1; max-width:360px; font-size:16px; min-height:44px; min-width:0; padding:8px 10px; border-radius:8px; border:1px solid var(--ta-line); background:var(--ta-surface-solid); color:var(--ta-text); }
.exchange-filter .prize-filter { flex:0 0 148px; }
@media(max-width:660px) {
    .shop-view { gap:9px; }
    .shop-view :deep(.page-header p) { display:none; }
    .shop-view__tabs { width:100%; }
    .shop-view__tab-button { flex:1; padding-inline:4px; }
    .exchange-filter .prize-filter { flex-basis:96px; }
    .exchange-filter .prize-sort { flex-basis:122px; }
    .prize-filter :deep(.el-select__wrapper) { padding-inline:10px; font-size:13px; }
    .exchange-filter { gap:5px; }
}
@media(max-width:359px) {
    .exchange-filter input[type=search] { flex-basis:100%; }
    .exchange-filter .prize-filter { flex:1; }
}
</style>
