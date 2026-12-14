<template>
    <article class="panel-card">
        <div class="panel-head">
            <div>
                <h3>最近积分记录</h3>
            </div>
            <button class="text-button" type="button" @click="goToHistoryPage">
                查看积分历史<i-ep-arrow-right aria-hidden="true" />
            </button>
        </div>

        <div v-if="recordsError" class="panel-status" role="alert">
            <span>{{ recordsError }}{{ recordPreview.length ? "，当前保留上次成功加载的数据。" : "。" }}</span>
            <button class="text-button" type="button" :disabled="recordsLoading" @click="loadRecordPreview">重新加载</button>
        </div>
        <div v-if="recordsLoading && !recordPreview.length" class="empty-state" role="status">
            <el-skeleton :rows="4" />
            <span>正在加载积分记录…</span>
        </div>
        <div v-else-if="recordPreview.length === 0 && !recordsError" class="empty-state">
            <strong>暂无积分记录</strong>
            <p>当前班级还没有可展示的积分规则记录。</p>
        </div>

        <div v-else-if="recordPreview.length" class="preview-list" :aria-busy="recordsLoading">
            <p v-if="recordsLoading" class="panel-status" role="status">正在刷新积分记录…</p>
            <article v-for="item in recordPreview" :key="item.id" class="preview-item">
                <span class="preview-mark" :class="item.valueToneClass" aria-hidden="true">
                    <i-ep-minus v-if="item.valueToneClass === 'is-negative'" />
                    <i-ep-plus v-else />
                </span>
                <div class="preview-content">
                    <strong>{{ item.title }}</strong>
                    <p>{{ item.meta }}</p>
                </div>
                <button v-if="canWrite && !recordsLoading && !recordsError" type="button" class="text-button" :aria-label="'撤回 ' + item.title + ' ' + item.meta" @click="emit('undo', item.record)">撤回</button>
                <span class="preview-value" :class="item.valueToneClass">
                    {{ item.value }}
                </span>
            </article>
        </div>
    </article>
</template>

<script setup lang="ts">
import { pointsManager } from "@/managers/points"
import type { ListApplyRecordsQuery, Record as PointsApplyRecord } from "@/types/points"
import { useCacheStore } from "@/stores/cacheStore"
import { computed, onBeforeUnmount, ref, watch } from "vue"
import { useRouter } from "vue-router"

/** 定义最近积分记录面板属性。 */
interface DashboardRecentRecordsPanelProps {
    activeClassId: number | null
    currentSemesterId: number | null
    refreshVersion?: number
    canWrite?: boolean
}

/** 定义积分记录展示结构。 */
interface RecordPreviewItem {
    record: PointsApplyRecord
    id: number
    title: string
    meta: string
    value: string
    valueToneClass: string
}

const props = defineProps<DashboardRecentRecordsPanelProps>()
const emit = defineEmits<{undo:[item:PointsApplyRecord]}>()

const router = useRouter()
const cacheStore = useCacheStore()
const recordPreviewResponse = ref<PointsApplyRecord[]>([])
const recordsLoading = ref(false)
const recordsError = ref("")
let recordsRequestId = 0

/** 返回最近积分记录预览展示数据。 */
const recordPreview = computed<RecordPreviewItem[]>(() => {
    return recordPreviewResponse.value.map((item) => {
        const deltaPoints = inferRecordDelta(item)

        return {
            record: item,
            id: toNumber(item.id, 0),
            title: item.student_name?.trim() || `学生 ${toNumber(item.student_id, 0) || "-"}`,
            meta: item.rule_desc?.trim() || "积分规则记录",
            value: formatDeltaValue(deltaPoints),
            valueToneClass: getDeltaToneClass(deltaPoints)
        }
    })
})

/** 跳转到积分历史页面。 */
function goToHistoryPage(): void {
    void router.push({ path: "/points", query: { tab: "records", source: 2 } })
}

/** 格式化积分变动展示文本。 */
function formatDeltaValue(deltaPoints: number): string {
    return deltaPoints > 0 ? `+${deltaPoints}` : `${deltaPoints}`
}

/** 将任意值安全转换为数字。 */
function toNumber(value: unknown, fallback = 0): number {
    const parsedValue = typeof value === "number" ? value : Number(value)
    return Number.isFinite(parsedValue) ? parsedValue : fallback
}

/** 推断积分记录的分值变化。 */
function inferRecordDelta(record: PointsApplyRecord): number {
    const amount = toNumber(record.amount, 0)
    if (amount !== 0 && amount !== Math.abs(amount)) {
        return amount
    }

    const type = toNumber(record.type, 0)
    if (type === 2) {
        return -Math.abs(amount)
    }
    if (type === 1) {
        return Math.abs(amount)
    }

    return amount
}

/** 返回积分变动对应的样式类名。 */
function getDeltaToneClass(deltaPoints: number): string {
    return deltaPoints < 0 ? "is-negative" : "is-positive"
}

/** 返回积分记录的排序时间戳。 */
function getRecordTimestamp(record: PointsApplyRecord): number {
    const rawValue = record.created_at
    if (!rawValue) {
        return toNumber(record.id, 0)
    }
    if (typeof rawValue === "number") {
        return rawValue
    }

    const timestamp = Date.parse(String(rawValue))
    return Number.isFinite(timestamp) ? timestamp : toNumber(record.id, 0)
}

/** 判断记录是否来自积分规则。 */
function isRuleApplyRecord(record: PointsApplyRecord): boolean {
    const source = toNumber(record.from, 0)
    if (source === 2) {
        return true
    }

    return source === 0 && toNumber(record.rule_id, 0) > 0
}

/** 构建最近积分记录的查询参数。 */
function buildRecordPreviewQuery(): ListApplyRecordsQuery {
    return {
        class_id: props.activeClassId ?? undefined,
        semester_id: props.currentSemesterId ?? undefined,
        source: 2,
        limit: 7,
        offset: 0
    }
}

/** 加载最近积分记录接口数据。 */
async function loadRecordPreview(): Promise<void> {
    const requestId = ++recordsRequestId
    const classId = props.activeClassId
    const semesterId = props.currentSemesterId
    const userId = cacheStore.profile?.id
    const isCurrent = () => requestId === recordsRequestId && classId === props.activeClassId
        && semesterId === props.currentSemesterId && userId === cacheStore.profile?.id
    recordsError.value = ""
    if (!classId) {
        recordPreviewResponse.value = []
        recordsLoading.value = false
        return
    }

    recordsLoading.value = true
    try {
        const response = await pointsManager.listApplyRecords(buildRecordPreviewQuery())
        if (!isCurrent()) return
        recordPreviewResponse.value = (response.items ?? [])
            .filter((item) => isRuleApplyRecord(item))
            .sort((prev, next) => getRecordTimestamp(next) - getRecordTimestamp(prev))
            .slice(0, 7)
    } catch (error) {
        if (!isCurrent()) return
        console.error("获取最近积分记录失败", error)
        recordsError.value = "积分记录加载失败"
    } finally {
        if (requestId === recordsRequestId) recordsLoading.value = false
    }
}

/** 监听班级与学期变化后重新加载最近积分记录。 */
watch(() => [cacheStore.profile?.id, props.activeClassId, props.currentSemesterId], () => {
    recordPreviewResponse.value = []
    void loadRecordPreview()
}, { immediate: true })

watch(() => props.refreshVersion, () => { void loadRecordPreview() })
onBeforeUnmount(() => { recordsRequestId += 1 })
</script>

<style scoped>
.panel-card {
    min-width: 0;
    padding: 22px;
    border: 1px solid var(--ta-line);
    border-radius: 14px;
    background: var(--ta-surface);
    box-shadow: var(--ta-shadow-1);
}

.panel-status {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin: 0 0 12px;
    color: var(--ta-text-secondary);
    font-size: 12px;
}

.panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    margin-bottom: 18px;
}

.panel-head h3 {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.015em;
}

.panel-actions {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
    flex-wrap: wrap;
}

.text-button {
    padding: 4px 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border: 0;
    color: var(--ta-blue);
    background: transparent;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.2;
    cursor: pointer;
    transition: color 140ms ease;
}

.text-button svg {
    width: 16px;
    height: 16px;
}

.ranking-filter {
    margin-bottom: 10px;
}

.ranking-filter__group {
    min-height: 34px;
    padding: 3px;
    display: inline-flex;
    align-items: center;
    gap: 2px;
    border-radius: 10px;
    background: var(--ta-surface-muted);
}

.ranking-filter__button {
    min-width: 58px;
    min-height: 28px;
    padding: 0 10px;
    border: 0;
    border-radius: var(--ta-radius-small);
    color: var(--ta-text-secondary);
    background: transparent;
    font-size: 13px;
    cursor: pointer;
}

.ranking-filter__button.is-active {
    color: var(--ta-blue);
    background: var(--ta-blue-soft);
    box-shadow: none;
    font-weight: 620;
}

.preview-list {
    display: grid;
}

.preview-item {
    min-height: 69px;
    padding: 12px 0;
    display: grid;
    grid-template-columns: 32px minmax(0, 1fr) auto auto;
    align-items: center;
    gap: 12px;
    border-top: 1px solid var(--ta-line);
}

.preview-item:first-child {
    border-top: 0;
}

.preview-mark {
    width: 32px;
    height: 32px;
    display: grid;
    place-items: center;
    border-radius: 9px;
    color: var(--ta-green);
    background: var(--ta-green-soft);
}

.preview-mark.is-negative {
    color: var(--ta-red);
    background: var(--ta-red-soft);
}

.preview-mark svg {
    width: 16px;
    height: 16px;
}

.preview-content {
    min-width: 0;
}

.preview-content strong {
    display: block;
    overflow-wrap: anywhere;
    font-size: 14px;
    font-weight: 550;
}

.preview-content p {
    margin: 3px 0 0;
    overflow-wrap: anywhere;
    color: var(--ta-text-secondary);
    font-size: 12px;
    line-height: 1.4;
}

.preview-value {
    color: var(--ta-text-secondary);
    font-size: 17px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
}

.preview-value.is-positive {
    color: var(--ta-green);
}

.preview-value.is-negative {
    color: var(--ta-red);
}

.ranking-empty-state,
.empty-state {
    min-height: 180px;
    padding: 24px;
    display: grid;
    place-items: center;
    gap: 7px;
    border-radius: var(--ta-radius-large);
    color: var(--ta-text-tertiary);
    background: var(--ta-surface-muted);
    text-align: center;
}

.ranking-empty-state strong,
.empty-state strong {
    color: var(--ta-text);
    font-size: 15px;
}

.ranking-empty-state p,
.empty-state p {
    margin: 0;
    font-size: 13px;
}

@media (hover: hover) and (pointer: fine) {
    .text-button:hover {
        color: var(--ta-blue-hover);
    }
}

@media (max-width: 660px) {
    .panel-head {
        align-items: stretch;
        flex-direction: column;
    }

    .panel-actions {
        justify-content: flex-start;
    }
}
</style>
