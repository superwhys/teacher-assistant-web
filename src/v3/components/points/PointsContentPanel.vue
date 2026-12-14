<template>
    <section class="points-content-panel">
        <section class="content-grid content-grid--single">
            <article v-if="activeContentTab === 'ranking'" key="ranking" class="panel-surface ranking-panel">
                <div class="panel-head panel-head--stack">
                    <div>
                        <h3>积分排行榜</h3>
                        <p>按规则净得分排名，同分并列。{{ currentRankingTimeRange === "weekly" ? '周榜按北京时间周一至周日统计。' : '' }}</p>
                    </div>
                    <div class="toolbar-row toolbar-row--wrap">
                        <button type="button" class="ghost-button ghost-button--small" @click="toggleRankingMask">
                            <i-ep-view aria-hidden="true" />
                            <span>{{ isRankingMasked ? "显示" : "隐藏" }}</span>
                        </button>

                        <span class="toolbar-divider" aria-hidden="true"></span>

                        <div class="segmented-control">
                            <button type="button" class="chip-button"
                                :class="{ 'is-active': activeRankingTab === 'total' }"
                                @click="handleSelectRankingTab('total')">
                                总榜
                            </button>
                            <button type="button" class="chip-button"
                                :class="{ 'is-active': activeRankingTab === 'item' }"
                                @click="handleSelectRankingTab('item')">
                                单项榜
                            </button>
                        </div>

                        <span class="toolbar-divider" aria-hidden="true"></span>

                        <div class="segmented-control">
                            <button v-for="item in rankingRangeOptions" :key="item.value" type="button"
                                class="chip-button" :class="{ 'is-active': currentRankingTimeRange === item.value }"
                                @click="currentRankingTimeRange = item.value">
                                {{ item.label }}
                            </button>
                        </div>
                    </div>
                </div>

                <div v-if="activeRankingTab === 'item'" class="ranking-select-row">
                    <label class="field-block">
                        <span class="field-label">积分项</span>
                        <el-select v-model="currentSelectedRankingRuleId" placeholder="请选择积分项" class="field-full">
                            <el-option v-for="rule in ruleOptions" :key="rule.id"
                                :label="`${rule.groupName ? `${rule.groupName} / ` : ''}${rule.name}`"
                                :value="rule.id" />
                        </el-select>
                    </label>
                </div>

                <div v-if="rankingError" class="load-status" role="alert">
                    <span>{{ rankingError }}{{ rankingItems.length ? "，当前保留上次成功加载的数据。" : "。" }}</span>
                    <button type="button" class="ghost-button ghost-button--small" :disabled="rankingLoading" @click="emit('refresh-ranking')">重新加载</button>
                </div>
                <div v-if="rankingLoading && !rankingItems.length" class="empty-state" role="status">
                    <el-skeleton :rows="4" />
                    <span>正在加载排行榜…</span>
                </div>
                <div v-else-if="rankingItems.length > 0" class="ranking-list" v-loading="rankingLoading" :aria-busy="rankingLoading">
                    <article v-for="item in rankingItems" :key="item.id" class="ranking-item"
                        :class="item.rankClass">
                        <div class="ranking-item__rank" :class="item.rankClass">{{ item.rankLabel }}</div>
                        <div class="ranking-item__content">
                            <div class="ranking-item__name">
                                <i-ep-trophy v-if="item.rankClass === 'is-top-1'" class="ranking-item__icon"
                                    :class="item.rankClass" />
                                <i-ep-medal v-else-if="item.rankClass === 'is-top-2'" class="ranking-item__icon"
                                    :class="item.rankClass" />
                                <i-ep-star-filled v-else-if="item.rankClass === 'is-top-3'"
                                    class="ranking-item__icon" :class="item.rankClass" />
                                <strong>{{ getRankingNameLabel(item.name) }}</strong>
                            </div>
                        </div>
                        <div class="ranking-item__score">
                            <span>{{ getRankingScoreLabel(item.scoreLabel) }}</span>
                        </div>
                    </article>
                </div>

                <div v-else-if="!rankingError" class="empty-state">
                    <strong>暂无排行榜数据</strong>
                    <p>{{ activeRankingTab === "item" ? "请先选择一个积分项，或等待该积分项产生记录。" : "当前范围内还没有可展示的积分排行。" }}</p>
                </div>
            </article>

            <article v-else key="records" class="panel-surface records-panel">
                <div class="panel-head panel-head--stack">
                    <div>
                        <h3>积分记录 <small>{{ historyTotal }} 条</small></h3>
                    </div>
                    <div class="toolbar-row toolbar-row--wrap">
                        <button type="button" class="ghost-button ghost-button--small" :disabled="recordsLoading"
                            aria-label="刷新记录" @click="emit('refresh-records')">
                            <i-ep-refresh aria-hidden="true" />刷新
                        </button>
                        <slot name="actions" />
                    </div>
                </div>

                <div class="records-filter-grid">
                    <label class="field-block">
                        <span class="field-label">学生搜索</span>
                        <div class="search-box">
                            <i-ep-search class="search-box__icon" />
                            <input v-model="currentHistoryKeyword" type="search" class="search-box__input"
                                aria-label="学生搜索" placeholder="搜索学生姓名">
                        </div>
                    </label>

                    <div class="field-block">
                        <span class="field-label">记录类型</span>
                        <div class="segmented-control" role="group" aria-label="记录类型">
                            <button v-for="item in historySignOptions" :key="item.value" type="button"
                                class="chip-button" :aria-pressed="historySign === item.value" :class="{ 'is-active': historySign === item.value }"
                                @click="emit('select-history-sign', item.value)">
                                {{ item.label }}
                            </button>
                        </div>
                    </div>
                </div>

                <slot name="filters" />
                <div v-if="recordsError" class="load-status" role="alert">
                    <span>{{ recordsError }}{{ historyRecords.length ? "，当前保留上次成功加载的数据。" : "。" }}</span>
                    <button type="button" class="ghost-button ghost-button--small" :disabled="recordsLoading" @click="emit('refresh-records')">重新加载</button>
                </div>
                <div v-if="recordsLoading && !historyRecords.length" class="empty-state" role="status">
                    <el-skeleton :rows="4" />
                    <span>正在加载积分记录…</span>
                </div>
                <div v-else-if="historyRecords.length > 0" class="record-list" v-loading="recordsLoading" :aria-busy="recordsLoading">
                    <article v-for="record in historyRecords" :key="record.id" class="record-item">
                        <div class="record-item__score"
                            :class="inferRecordDelta(record) < 0 ? 'is-minus' : 'is-plus'">
                            {{ inferRecordDelta(record) > 0 ? "+" : "" }}{{ inferRecordDelta(record) }}
                        </div>

                        <div class="record-item__content">
                            <div class="record-item__summary">
                                <strong>{{ record.rule_desc?.trim() || "未命名积分规则" }}</strong>
                                <span class="record-item__student">{{ record.student_name?.trim() || `学生
                                    ${record.student_id || "-"}` }}</span>
                            </div>
                            <div class="record-item__meta">
                                <span>{{ getRecordSourceLabel(record) }}</span>
                                <span v-if="record.student_count && record.student_count > 1">{{ record.student_count }} 人同批</span>
                                <span v-if="record.repetitions && record.repetitions > 1">每人 {{ record.repetitions }} 次</span>
                                <span>{{ getRecordTimeLabel(record) }}</span>
                            </div>
                        </div>

                        <RouterLink v-if="record.from === 1 && showShop" :to="{path:'/shop', query:{tab:'records', student:record.student_id}}" class="text-button">查兑换</RouterLink>
                        <button v-else-if="record.from !== 1 && canMutatePoints" type="button" class="text-button" :disabled="!canUndoRecord(record)"
                            @click="emit('undo-record', record)">
                            {{ (record.student_count ?? 0) > 1 || (record.repetitions ?? 0) > 1 ? '整批撤回' : '撤回' }}
                        </button>
                    </article>
                </div>

                <div v-else-if="!recordsError" class="empty-state">
                    <strong>暂无积分记录</strong>
                    <p>当课堂开始进行加减分、导入积分或商城兑换后，会在这里看到完整记录。</p>
                </div>

                <div v-if="historyPageCount > 1" class="pagination-row">
                    <button type="button" class="ghost-button ghost-button--small"
                        :disabled="historyPage <= 1 || recordsLoading" @click="emit('go-prev-history-page')">
                        上一页
                    </button>
                    <span class="pagination-row__label">{{ `第 ${historyPage} / ${historyPageCount} 页` }}</span>
                    <button type="button" class="ghost-button ghost-button--small"
                        :disabled="historyPage >= historyPageCount || recordsLoading"
                        @click="emit('go-next-history-page')">
                        下一页
                    </button>
                </div>
            </article>
        </section>
    </section>
</template>

<script setup lang="ts">
import type { RankingTimeRange, Record as PointsApplyRecord } from "@/types/points";
import { useCacheStore } from "@/stores/cacheStore";
import { computed, ref } from "vue";

defineOptions({ name: "PointsContentPanel" })

/** 定义积分页底部内容页签。 */
type PointsContentTab = "ranking" | "records"

/** 定义排行榜时间范围选项。 */
interface RankingRangeOption {
    label: string
    value: RankingTimeRange
}

/** 定义历史记录类型选项。 */
interface HistorySignOption {
    label: string
    value: "all" | "plus" | "minus"
}

/** 定义积分项筛选选项。 */
interface RuleOption {
    groupName: string
    id: number
    name: string
    sign: "plus" | "minus"
}

/** 定义排行榜展示结构。 */
interface RankingDisplayItem {
    id: number
    name: string
    rankClass: string
    rankLabel: string
    scoreLabel: string
}

/** 定义榜单与历史记录面板属性。 */
interface PointsContentPanelProps {
    showShop: boolean
    historyTotal: number
    activeContentTab: PointsContentTab
    activeRankingTab: "total" | "item"
    canMutatePoints: boolean
    canUndoRecord: (record: PointsApplyRecord) => boolean
    getRecordSourceLabel: (record: PointsApplyRecord) => string
    getRecordTimeLabel: (record: PointsApplyRecord) => string
    historyKeyword: string
    historyPage: number
    historyPageCount: number
    historyRecords: PointsApplyRecord[]
    historySign: "all" | "plus" | "minus"
    historySignOptions: HistorySignOption[]
    inferRecordDelta: (record: PointsApplyRecord) => number
    rankingItems: RankingDisplayItem[]
    rankingLoading: boolean
    rankingError?: string
    recordsError?: string
    rankingRangeOptions: RankingRangeOption[]
    rankingTimeRange: RankingTimeRange
    recordsLoading: boolean
    ruleOptions: RuleOption[]
    selectedRankingRuleId: number
}

const props = defineProps<PointsContentPanelProps>()
const cacheStore = useCacheStore()
const isRankingMasked = ref<boolean>(cacheStore.getDashboardRankingPreviewMasked())

const emit = defineEmits<{
    (e: "refresh-ranking"): void
    (e: "go-next-history-page"): void
    (e: "go-prev-history-page"): void
    (e: "refresh-records"): void
    (e: "select-history-sign", value: "all" | "plus" | "minus"): void
    (e: "select-ranking-tab", value: "total" | "item"): void
    (e: "undo-record", value: PointsApplyRecord): void
    (e: "update:historyKeyword", value: string): void
    (e: "update:rankingTimeRange", value: RankingTimeRange): void
    (e: "update:selectedRankingRuleId", value: number): void
}>()

const currentHistoryKeyword = computed({
    get: () => props.historyKeyword,
    set: (value: string) => emit("update:historyKeyword", value)
})

const currentRankingTimeRange = computed({
    get: () => props.rankingTimeRange,
    set: (value: RankingTimeRange) => emit("update:rankingTimeRange", value)
})

const currentSelectedRankingRuleId = computed({
    get: () => props.selectedRankingRuleId,
    set: (value: number) => emit("update:selectedRankingRuleId", value)
})

/** 切换当前显示的排行榜类型。 */
function handleSelectRankingTab(tab: "total" | "item"): void {
    emit("select-ranking-tab", tab)
}

/** 返回排行榜脱敏后的展示文本。 */
function getMaskedRankingText(): string {
    return "***"
}

/** 返回排行榜姓名展示文本。 */
function getRankingNameLabel(name: string): string {
    return isRankingMasked.value ? getMaskedRankingText() : name
}

/** 返回排行榜积分展示文本。 */
function getRankingScoreLabel(scoreLabel: string): string {
    return isRankingMasked.value ? getMaskedRankingText() : scoreLabel
}

/** 切换排行榜脱敏显示状态。 */
function toggleRankingMask(): void {
    isRankingMasked.value = !isRankingMasked.value
    cacheStore.setDashboardRankingPreviewMasked(isRankingMasked.value)
}
</script>

<style scoped>
.points-content-panel,
.content-grid {
    display: grid;
    gap: 14px;
}

.load-status {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin: 12px 0;
    color: var(--ta-text-secondary);
    font-size: 13px;
}

h3 small { font-size:13px; color:var(--ta-text-secondary); font-weight:400; }
.record-item__meta { flex-wrap:wrap; }
a.text-button { text-decoration:none; white-space:nowrap; }

.panel-surface {
    min-width: 0;
    padding: 20px;
    border: 1px solid var(--ta-line);
    border-radius: var(--ta-radius-large);
    background: var(--ta-surface);
    box-shadow: var(--ta-shadow-1);
}

.panel-head,
.toolbar-row,
.segmented-control,
.record-item__meta,
.pagination-row,
.ranking-item,
.ranking-item__name,
.record-item,
.record-item__summary {
    display: flex;
    align-items: center;
}

.panel-head,
.pagination-row {
    justify-content: space-between;
    gap: 14px;
}

.panel-head--stack {
    align-items: flex-start;
}

.panel-head h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    letter-spacing: -0.015em;
}

.panel-head p {
    margin: 5px 0 0;
    color: var(--ta-text-tertiary);
    font-size: 14px;
    line-height: 1.5;
}

.toolbar-row {
    justify-content: flex-end;
    gap: 7px;
    flex-wrap: wrap;
}

.segmented-control {
    min-height: 34px;
    padding: 3px;
    gap: 2px;
    border-radius: 10px;
    background: var(--ta-surface-muted);
}

.chip-button,
.ghost-button,
.text-button {
    border: 0;
    cursor: pointer;
}

.chip-button {
    min-height: 28px;
    padding: 0 10px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--ta-radius-small);
    color: var(--ta-text-secondary);
    background: transparent;
    font-size: 13px;
    white-space: nowrap;
}

.chip-button.is-active {
    color: var(--ta-blue);
    background: var(--ta-blue-soft);
    box-shadow: none;
    font-weight: 620;
}

.ghost-button {
    min-height: 38px;
    padding: 0 13px;
    border-radius: var(--ta-radius-small);
    color: var(--ta-text-secondary);
    background: #ffffff;
    box-shadow: inset 0 0 0 1px var(--ta-line-strong);
    font-size: 13px;
    font-weight: 500;
    white-space: nowrap;
}

.text-button {
    padding: 4px 0;
    color: var(--ta-blue);
    background: transparent;
    font-size: 13px;
    font-weight: 500;
}

.toolbar-divider {
    width: 1px;
    height: 20px;
    background: var(--ta-line);
}

.ranking-select-row {
    max-width: 360px;
    margin: 14px 0;
}

.field-block {
    display: grid;
    gap: 6px;
}

.field-label {
    color: var(--ta-text-secondary);
    font-size: 13px;
    font-weight: 600;
}

.field-full {
    width: 100%;
}

.ranking-list,
.record-list {
    display: grid;
    margin-top: 12px;
}

.ranking-item,
.record-item {
    min-height: 58px;
    padding: 10px 2px;
    gap: 12px;
    border-top: 1px solid var(--ta-line);
}

.ranking-item:first-child,
.record-item:first-child {
    border-top: 0;
}

.ranking-item__rank {
    width: 28px;
    height: 28px;
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    border-radius: 9px;
    color: var(--ta-text-tertiary);
    font-size: 13px;
    font-weight: 700;
}

.ranking-item__rank.is-top-1,
.ranking-item__rank.is-top-2,
.ranking-item__rank.is-top-3 {
    color: #8a5c00;
    background: #fff0c2;
}

.ranking-item__content,
.record-item__content {
    min-width: 0;
    flex: 1;
}

.ranking-item__name {
    gap: 6px;
}

.ranking-item__name strong,
.record-item__summary strong {
    min-width: 0;
    overflow: hidden;
    font-size: 15px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.ranking-item__icon {
    width: 16px;
    height: 16px;
    color: #c58a00;
}

.ranking-item__score span {
    color: var(--ta-text-secondary);
    font-size: 15px;
    font-weight: 650;
    white-space: nowrap;
}

.records-filter-grid {
    margin: 14px 0 12px;
    display: grid;
    grid-template-columns: minmax(240px, 1fr) auto;
    gap: 12px;
    align-items: end;
}

.search-box {
    position: relative;
}

.search-box__icon {
    position: absolute;
    left: 11px;
    top: 50%;
    width: 16px;
    height: 16px;
    color: var(--ta-text-tertiary);
    transform: translateY(-50%);
}

.search-box__input {
    width: 100%;
    min-height: 40px;
    padding: 0 12px 0 37px;
    border: 1px solid var(--ta-line-strong);
    border-radius: var(--ta-radius-small);
    color: var(--ta-text);
    background: var(--ta-surface-solid);
    outline: 0;
}

.search-box__input:focus {
    border-color: rgba(24, 116, 100, 0.65);
    box-shadow: 0 0 0 3px rgba(24, 116, 100, 0.1);
}

.record-item__score {
    width: 54px;
    flex: 0 0 auto;
    font-size: 17px;
    font-weight: 700;
    text-align: center;
}

.record-item__score.is-plus {
    color: var(--ta-green);
}

.record-item__score.is-minus {
    color: var(--ta-red);
}

.record-item__summary {
    gap: 8px;
    flex-wrap: wrap;
}

.record-item__student {
    color: var(--ta-text-tertiary);
    font-size: 13px;
}

.record-item__meta {
    margin-top: 4px;
    gap: 8px;
    flex-wrap: wrap;
}

.record-item__meta span {
    color: var(--ta-text-tertiary);
    font-size: 12px;
}

.empty-state {
    min-height: 180px;
    padding: 24px;
    display: grid;
    place-items: center;
    align-content: center;
    gap: 7px;
    border-radius: var(--ta-radius-large);
    color: var(--ta-text-tertiary);
    background: var(--ta-surface-muted);
    text-align: center;
}

.empty-state strong {
    color: var(--ta-text);
    font-size: 15px;
}

.empty-state p {
    margin: 0;
    font-size: 13px;
}

.pagination-row {
    margin-top: 14px;
    justify-content: center;
}

.pagination-row__label {
    color: var(--ta-text-tertiary);
    font-size: 13px;
}

@media (max-width: 660px) {
    .panel-surface {
        padding: 16px;
    }


    .ranking-panel > .panel-head,
    .records-panel > .panel-head {
        align-items: stretch;
        flex-direction: column;
    }

    .ranking-panel > .panel-head .toolbar-row,
    .records-panel > .panel-head .toolbar-row {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        justify-content: stretch;
    }

    .ranking-panel > .panel-head .toolbar-row > *,
    .records-panel > .panel-head .toolbar-row > * {
        min-width: 0;
    }

    .ranking-panel > .panel-head .toolbar-row .segmented-control {
        grid-column: 1 / -1;
        width: 100%;
    }

    .ranking-panel > .panel-head .toolbar-row .chip-button {
        flex: 1 1 0;
    }

    .toolbar-divider {
        display: none;
    }

    .records-panel > .panel-head {
        align-items: center;
        flex-direction: row;
        flex-wrap: wrap;
        gap: 6px;
    }

    .records-panel > .panel-head .toolbar-row { display: flex; }
    .records-panel .toolbar-row :deep(button.ghost-button) { padding-inline: 9px !important; }
    .toolbar-row svg { width: 15px; height: 15px; }
    .records-filter-grid { margin-top: 8px; gap: 8px; grid-template-columns: minmax(0, 1fr) auto; }
    .records-filter-grid .field-block { min-width: 0; }
    .records-filter-grid .field-label { display: none; }
    .records-filter-grid .chip-button { min-height: 38px; padding: 0 7px; }
    .search-box__input { min-height: 44px; padding-inline: 10px; font-size: 14px; }
    .search-box__icon { display: none; }
    .record-item .text-button { min-width: 44px; min-height: 44px; }
    .record-item { align-items: center; }

    .ranking-item {
        align-items: flex-start;
    }

    .record-item__score {
        width: 38px;
        text-align: left;
    }
}
</style>
