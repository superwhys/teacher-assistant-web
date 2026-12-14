<template>
    <section class="panel-surface rules-panel">
        <div class="panel-head panel-head--stack">
            <div>
                <h3>积分规则</h3>
            </div>
            <div class="toolbar-row toolbar-row--wrap">
                <button type="button" class="toolbar-action-button" :disabled="!canMutatePoints || !canImportExport" @click="emit('import-items')">
                    <i-ep-upload-filled />
                    导入积分项
                </button>
                <button
                    type="button"
                    class="toolbar-action-button"
                    :disabled="!canMutatePoints || !canImportExport"
                    @click="emit('import-records')"
                >
                    <i-ep-upload-filled />
                    导入积分
                </button>
                <button
                    type="button"
                    class="toolbar-action-button"
                    :disabled="!canImportExport || (!hasActiveClass)"
                    @click="emit('open-export')"
                >
                    <i-ep-download />
                    导出结果
                </button>
            </div>
        </div>

        <div v-if="ruleGroupsError" class="load-status" role="alert">
            <span>{{ ruleGroupsError }}{{ ruleGroups.length ? "，当前保留上次成功加载的数据。" : "。" }}</span>
            <button type="button" class="ghost-button ghost-button--small" :disabled="ruleGroupsLoading" @click="emit('retry')">重新加载</button>
        </div>
        <div v-if="ruleGroupsLoading && !ruleGroups.length" class="empty-state" role="status">
            <el-skeleton :rows="4" />
            <span>正在加载积分规则…</span>
        </div>
        <div v-else-if="ruleGroups.length > 0" class="rule-shell" v-loading="ruleGroupsLoading" :aria-busy="ruleGroupsLoading">
            <div class="rules-workspace">
                <aside class="rule-groups-panel">
                    <el-select class="compact-groups" aria-label="选择规则组" :model-value="selectedRuleGroupId"
                        @change="handleSelectGroup">
                        <el-option v-for="group in ruleGroups" :key="group.id" :value="group.id!"
                            :label="group.name + ' · ' + (group.rules?.length || 0) + ' 项'" />
                    </el-select>
                    <div class="rule-groups-panel__head">
                        <div>
                            <span class="summary-eyebrow">规则组列表</span>
                        </div>
                        <span class="status-chip status-chip--sky">{{ `${ruleGroups.length} 个规则组` }}</span>
                    </div>

                    <button
                        type="button"
                        class="primary-button primary-button--small rule-groups-panel__create"
                        :disabled="!canMutatePoints"
                        @click="emit('create-group')"
                    >
                        <i-ep-plus />
                        <span>新增规则组</span>
                    </button>

                    <div class="rule-groups-list">
                        <button
                            v-for="group in ruleGroups"
                            :key="group.id"
                            type="button"
                            class="rule-group-card"
                            :class="{ 'is-active': selectedRuleGroupId === toNumber(group.id, 0) }"
                            @click="handleSelectGroup(toNumber(group.id, 0))"
                        >
                            <div class="rule-group-card__head">
                                <strong>{{ group.name || "未命名规则组" }}</strong>
                                <span>{{ group.rules?.length ?? 0 }} 项</span>
                            </div>
                        </button>
                    </div>

                    <div class="rule-groups-panel__actions">
                        <button
                            type="button"
                            class="ghost-button ghost-button--small"
                            :disabled="!canMutatePoints || !selectedRuleGroup"
                            @click="emit('edit-group')"
                        >
                            编辑规则组
                        </button>
                        <button
                            type="button"
                            class="danger-button danger-button--small"
                            :disabled="!canMutatePoints || !selectedRuleGroup"
                            @click="emit('delete-group')"
                        >
                            删除规则组
                        </button>
                    </div>
                </aside>

                <section class="rule-items-panel">
                    <div class="rule-items-panel__head">
                        <div class="rule-items-panel__title">
                            <span class="summary-eyebrow">{{ search.trim() ? "搜索结果" : "当前规则组" }}</span>
                            <h4>{{ search.trim() ? "全部分组 · " + filteredRuleItems.length + " 项" : selectedRuleGroup?.name || "未选择规则组" }}</h4>
                        </div>
                    </div>

                    <div class="rule-items-panel__toolbar">
                        <div class="rule-items-panel__toolbar-actions">
                            <div class="filter-button-group">
                                <button
                                    type="button"
                                    class="filter-button"
                                    :class="{ 'is-active': currentRuleViewFilter === 'all' }"
                                    :disabled="!selectedRuleGroup"
                                    @click="handleSelectRuleViewFilter('all')"
                                >
                                    全部
                                </button>
                                <button
                                    type="button"
                                    class="filter-button"
                                    :class="{ 'is-active': currentRuleViewFilter === 'plus' }"
                                    :disabled="!selectedRuleGroup"
                                    @click="handleSelectRuleViewFilter('plus')"
                                >
                                    加分
                                </button>
                                <button
                                    type="button"
                                    class="filter-button"
                                    :class="{ 'is-active': currentRuleViewFilter === 'minus' }"
                                    :disabled="!selectedRuleGroup"
                                    @click="handleSelectRuleViewFilter('minus')"
                                >
                                    减分
                                </button>
                            </div>

                            <button
                                type="button"
                                class="primary-button primary-button--small"
                                :disabled="!canMutatePoints || !selectedRuleGroup"
                                @click="emit('create-rule')"
                            >
                                新增积分项
                            </button>
                        </div>
                    </div>

                    <input type="search" v-model="search" class="rule-search" placeholder="在全部分组中搜索积分规则" aria-label="搜索积分规则" />
                    <div v-if="!search && selectedRuleGroupRules.length === 0" class="empty-state">
                        <strong>当前规则组还没有积分项</strong>
                        <p>可以先新增一个积分项，作为课堂加分或扣分的标准动作。</p>
                    </div>

                    <div v-else-if="filteredRuleItems.length === 0" class="empty-state">
                        <strong>{{ filteredRuleEmptyTitle }}</strong>
                        <p>{{ filteredRuleEmptyDescription }}</p>
                    </div>

                    <div v-else class="rule-item-list">
                        <article v-for="rule in filteredRuleItems" :key="rule.id" class="rule-item-row" :class="{ highlighted: highlightId === rule.id }">
                            <div class="rule-item-row__main">
                                <div class="rule-item-row__title">
                                    <strong>{{ rule.name || "未命名积分项" }}</strong>
                                    <small v-if="search.trim()">{{ groupNames.get(rule.id) }}</small>
                                    <small v-if="rule.pinned">已置顶</small>
                                    <small v-if="rule.disabled">已停用</small>
                                    <span class="points-badge" :class="inferRuleSign(rule) === 'minus' ? 'is-minus' : 'is-plus'">
                                        {{ inferRuleSign(rule) === "minus" ? "-" : "+" }}{{ Math.abs(toNumber(rule.points, 0)) }}
                                    </span>
                                </div>
                            </div>

                            <div class="rule-item-row__actions">
                                <button type="button" class="ghost-button" :disabled="!canMutatePoints" @click="emit('preference', rule, {pinned:!rule.pinned})">
                                    {{ rule.pinned ? '取消置顶' : '置顶' }}
                                </button>
                                <button type="button" class="ghost-button" :disabled="!canMutatePoints" @click="emit('preference', rule, {disabled:!rule.disabled})">
                                    {{ rule.disabled ? '启用' : '停用' }}
                                </button>
                                <button type="button" class="ghost-button" :disabled="!canMutatePoints || !!search.trim()"
                                    @click="emit('preference', rule, {sort_order: Math.min(...selectedRuleGroupRules.map(r => r.sort_order || 0)) - 1})">移至首位</button>
                                <button
                                    type="button"
                                    class="ghost-button ghost-button--small"
                                    :disabled="!canMutatePoints"
                                    @click="emit('edit-rule', rule)"
                                >
                                    编辑
                                </button>
                                <button
                                    type="button"
                                    class="danger-button danger-button--small"
                                    :disabled="!canMutatePoints"
                                    @click="emit('delete-rule', rule)"
                                >
                                    删除
                                </button>
                            </div>
                        </article>
                    </div>
                </section>
            </div>
        </div>

        <div v-else-if="!ruleGroupsError" class="empty-state">
            <strong>还没有积分规则</strong>
            <p v-if="canMutatePoints">{{ canImportExport ? "可以先新增规则组，或者直接通过 Excel 批量导入积分项。" : "先新增规则组，再添加加分或扣分项。" }}</p>
            <button
                type="button"
                class="primary-button primary-button--small"
                :disabled="!canMutatePoints"
                @click="emit('create-group')"
            >
                <i-ep-plus />
                <span>新增规则组</span>
            </button>
        </div>
    </section>
</template>

<script setup lang="ts">
import { useBusinessAccess } from "@/composables/useBusinessAccess";
import type { Rule, RuleGroup } from "@/types/points";
import { computed, ref } from "vue";

const { canImportExport } = useBusinessAccess()

defineOptions({ name: "PointsRulesManagePanel" })

/** 定义积分规则管理面板属性。 */
interface PointsRulesManagePanelProps {
    highlightId?: number
    canMutatePoints: boolean
    hasActiveClass: boolean
    ruleGroups: RuleGroup[]
    ruleGroupsLoading: boolean
    ruleGroupsError?: string
    selectedRuleGroup: RuleGroup | null
    selectedRuleGroupId: number
    selectedRuleGroupRules: Rule[]
}

/** 定义当前规则组的积分项筛选类型。 */
type RuleViewFilter = "all" | "plus" | "minus"

const props = defineProps<PointsRulesManagePanelProps>()

const emit = defineEmits<{
    (e: "retry"): void
    (e: "create-group"): void
    (e: "create-rule"): void
    (e: "delete-group"): void
    (e: "delete-rule", rule: Rule): void
    (e: "edit-group"): void
    (e: "edit-rule", rule: Rule): void
    (e: "preference", rule: Rule, changes: Partial<Rule>): void
    (e: "import-items"): void
    (e: "import-records"): void
    (e: "open-export"): void
    (e: "update:selectedRuleGroupId", value: number): void
}>()

const currentRuleViewFilter = ref<RuleViewFilter>("all")

const search = ref("")
const groupNames = computed(() => new Map(props.ruleGroups.flatMap(group =>
    (group.rules ?? []).map(rule => [rule.id, group.name] as const))))
const filteredRuleItems = computed<Rule[]>(() => {
    const keyword = search.value.trim().toLowerCase()
    const items = keyword ? props.ruleGroups.flatMap(group => group.rules ?? []) : props.selectedRuleGroupRules
    return items.filter(rule => (!keyword || rule.name?.toLowerCase().includes(keyword))
        && (currentRuleViewFilter.value === 'all' || inferRuleSign(rule) === currentRuleViewFilter.value))
})

const filteredRuleEmptyTitle = computed<string>(() => {
    if (search.value.trim()) return "未找到匹配的积分项"
    if (currentRuleViewFilter.value === "plus") {
        return "当前规则组还没有加分项"
    }
    if (currentRuleViewFilter.value === "minus") {
        return "当前规则组还没有扣分项"
    }
    return "当前规则组还没有积分项"
})

const filteredRuleEmptyDescription = computed<string>(() => {
    if (search.value.trim()) return "可以换个关键词或切换加扣分筛选。"
    if (currentRuleViewFilter.value === "plus") {
        return "可以新增一个加分项，用于鼓励课堂表现优秀的学生。"
    }
    if (currentRuleViewFilter.value === "minus") {
        return "可以新增一个扣分项，用于约束课堂纪律或作业规范。"
    }
    return "可以先新增一个积分项，作为课堂加分或扣分的标准动作。"
})

/** 安全地将任意值转换为数字。 */
function toNumber(value: unknown, fallback = 0): number {
    const parsedValue = typeof value === "number" ? value : Number(value)
    return Number.isFinite(parsedValue) ? parsedValue : fallback
}

/** 推断当前积分项是加分还是扣分。 */
function inferRuleSign(rule: Rule): "plus" | "minus" {
    const pointsType = toNumber(rule.points_type, 0)
    if (pointsType === 2) {
        return "minus"
    }
    if (pointsType === 1) {
        return "plus"
    }
    return toNumber(rule.points, 0) < 0 ? "minus" : "plus"
}

/** 切换当前选中的规则组。 */
function handleSelectGroup(groupId: number): void {
    search.value = ""
    emit("update:selectedRuleGroupId", groupId)
}

/** 切换当前规则组的积分项筛选条件。 */
function handleSelectRuleViewFilter(filter: RuleViewFilter): void {
    currentRuleViewFilter.value = filter
}
</script>

<style scoped>
.rule-search { width:100%; margin:8px 0; font-size:15px; background:var(--ta-surface-muted); border-radius:8px; min-height:42px; padding:9px 12px; border:1px solid var(--ta-line); color:var(--ta-text); }
.rule-item-row__actions { flex-wrap:wrap; }
.rule-item-row.highlighted { background:var(--ta-blue-soft); border-radius:9px; }
.rule-item-row small { color:var(--ta-text-secondary); }
.rule-item-row { flex-wrap:wrap; }

.rules-panel {
    min-width: 0;
    padding: 20px;
    border: 1px solid var(--ta-line);
    border-radius: var(--ta-radius-large);
    background: var(--ta-surface);
    box-shadow: var(--ta-shadow-1);
}

.load-status {
    margin-top: 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    color: var(--ta-text-secondary);
    font-size: 13px;
}

.panel-head,
.toolbar-row,
.rule-groups-panel__head,
.rule-groups-panel__actions,
.rule-group-card__head,
.rule-items-panel__toolbar,
.rule-items-panel__toolbar-actions,
.filter-button-group,
.rule-item-row,
.rule-item-row__title,
.rule-item-row__actions {
    display: flex;
    align-items: center;
}

.panel-head {
    align-items: flex-start;
    justify-content: space-between;
    gap: 14px;
}

.panel-head h3,
.rule-items-panel h4 {
    margin: 0;
    letter-spacing: -0.015em;
}

.panel-head h3 {
    font-size: 15px;
    font-weight: 600;
}

.toolbar-row {
    justify-content: flex-end;
    gap: 7px;
    flex-wrap: wrap;
}

.toolbar-action-button,
.ghost-button,
.primary-button,
.danger-button,
.filter-button {
    min-height: 38px;
    padding: 0 13px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 7px;
    border: 0;
    border-radius: var(--ta-radius-small);
    font-size: 13px;
    font-weight: 500;
    white-space: nowrap;
    cursor: pointer;
}

.toolbar-action-button,
.ghost-button {
    color: var(--ta-text-secondary);
    background: #ffffff;
    box-shadow: inset 0 0 0 1px var(--ta-line-strong);
}

.primary-button {
    color: #ffffff;
    background: var(--ta-blue);
    box-shadow: var(--ta-shadow-1);
}

.danger-button {
    color: var(--ta-red);
    background: var(--ta-red-soft);
}

.toolbar-action-button svg,
.primary-button svg {
    width: 16px;
    height: 16px;
}

.toolbar-action-button:disabled,
.ghost-button:disabled,
.primary-button:disabled,
.danger-button:disabled,
.filter-button:disabled {
    opacity: 0.42;
}

.rule-shell,
.rules-panel > .empty-state {
    margin-top: 14px;
}

.rules-workspace {
    min-width: 0;
    display: grid;
    grid-template-columns: 240px minmax(0, 1fr);
    gap: 14px;
}

.rule-groups-panel {
    min-width: 0;
    padding: 12px;
    border-radius: var(--ta-radius-large);
    background: var(--ta-surface-muted);
}

.rule-groups-panel__head,
.rule-group-card__head,
.rule-items-panel__toolbar,
.rule-item-row {
    justify-content: space-between;
    gap: 12px;
}

.summary-eyebrow,
.rule-items-panel__hint {
    color: var(--ta-text-tertiary);
    font-size: 12px;
}

.rule-groups-panel .summary-eyebrow {
    font-size: 13px;
}

.status-chip {
    min-height: 26px;
    padding: 0 9px;
    display: inline-flex;
    align-items: center;
    border-radius: 6px;
    color: var(--ta-blue);
    background: var(--ta-blue-soft);
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
}

.rule-groups-panel__create {
    width: 100%;
    margin-top: 10px;
    font-size: 15px !important;
}

.rule-groups-list,
.rule-item-list {
    display: grid;
    margin-top: 10px;
}

.rule-groups-list {
    gap: 5px;
}

.rule-group-card {
    width: 100%;
    min-height: 42px;
    padding: 8px 10px;
    border: 0;
    border-radius: 10px;
    color: var(--ta-text-secondary);
    background: transparent;
    text-align: left;
    cursor: pointer;
}

.rule-group-card:hover {
    background: var(--ta-surface-solid);
}

.rule-group-card.is-active {
    color: var(--ta-blue);
    background: var(--ta-blue-soft);
    box-shadow: none;
}

.rule-group-card strong {
    min-width: 0;
    overflow: hidden;
    font-size: 14px;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.rule-group-card span {
    color: var(--ta-text-tertiary);
    font-size: 12px;
    white-space: nowrap;
}

.rule-groups-panel__actions {
    margin-top: 10px;
    justify-content: flex-start;
    gap: 7px;
    flex-wrap: wrap;
}

.rule-groups-panel__actions button {
    min-height: 32px;
    padding-inline: 8px;
    font-size: 15px !important;
}

.rule-items-panel {
    min-width: 0;
}

.rule-items-panel__title h4 {
    margin-top: 5px;
    font-size: 15px;
    font-weight: 600;
}

.rule-items-panel__toolbar {
    min-height: 54px;
    margin-top: 8px;
    padding: 8px 0;
    border-top: 1px solid var(--ta-line);
    border-bottom: 1px solid var(--ta-line);
}

.rule-items-panel__hint {
    line-height: 1.45;
}

.rule-items-panel__toolbar-actions,
.filter-button-group {
    justify-content: flex-end;
    gap: 5px;
    flex-wrap: wrap;
}

.filter-button-group {
    min-height: 34px;
    padding: 3px;
    border-radius: var(--ta-radius-small);
    background: var(--ta-surface-muted);
}

.filter-button {
    min-height: 28px;
    padding: 0 10px;
    color: var(--ta-text-secondary);
    background: transparent;
    font-size: 13px;
}

.filter-button.is-active {
    color: var(--ta-blue);
    background: var(--ta-blue-soft);
    box-shadow: none;
}

.rule-item-row {
    min-height: 56px;
    padding: 9px 2px;
    border-top: 1px solid var(--ta-line);
}

.rule-item-row:first-child {
    border-top: 0;
}

.rule-item-row__main {
    min-width: 0;
    flex: 1;
}

.rule-item-row__title {
    justify-content: flex-start;
    gap: 8px;
}

.rule-item-row__title strong {
    font-size: 14px;
}

.points-badge {
    min-height: 26px;
    padding: 0 9px;
    display: inline-flex;
    align-items: center;
    border-radius: 6px;
    font-size: 12px;
    font-weight: 650;
}

.points-badge.is-plus {
    color: #1b7133;
    background: var(--ta-green-soft);
}

.points-badge.is-minus {
    color: #bb0012;
    background: var(--ta-red-soft);
}

.rule-item-row__actions {
    flex: 0 0 auto;
    gap: 6px;
}

.rule-item-row__actions button {
    min-height: 32px;
    padding-inline: 9px;
    font-size: 12px;
}

.empty-state {
    min-height: 190px;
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

@media (min-width: 1800px) {
    .rules-workspace {
        grid-template-columns: 280px minmax(0, 1fr);
    }
}

.compact-groups { display:none; }
@media (max-width: 920px) {
    .compact-groups { display:block; min-width:0; }
    .compact-groups :deep(.el-select__wrapper) { min-height:44px; }
    .rule-groups-panel { display:grid; grid-template-columns:minmax(0,1fr) auto; gap:8px; padding:8px; }
    .rule-groups-panel .rule-groups-panel__head, .rule-groups-list, .rule-items-panel__head { display:none; }
    .rule-groups-panel .rule-groups-panel__actions { margin:0; padding:0; border:0; grid-column:1 / -1; }
    .rule-groups-panel .rule-groups-panel__actions button { flex:1; }
    .rule-groups-panel .rule-groups-panel__create { margin:0; width:auto; }
    .rule-items-panel .rule-items-panel__toolbar { border-top:0; margin:0; padding-top:0; }
    .rules-workspace {
        grid-template-columns: 1fr;
    }
}

@media (max-width: 660px) {
    .rules-panel {
        padding: 16px;
    }

    .panel-head {
        align-items: stretch;
        flex-direction: column;
    }

    .toolbar-row {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
    }

    .toolbar-action-button {
        min-width: 0;
        width: 100%;
        padding-inline: 7px;
        font-size: 12px;
    }

    .rule-items-panel__toolbar,
    .rule-item-row {
        align-items: stretch;
        flex-direction: column;
    }

    .rule-items-panel__toolbar-actions,
    .rule-item-row__actions {
        justify-content: flex-start;
    }

    .rule-item-row__actions button {
        flex: 1 1 0;
    }
}
</style>
