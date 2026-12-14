<template>
    <article
        :id="`student-card-${student.id}`"
        class="student-card"
        :class="{ 'is-group': displayMode === 'group', 'is-list': displayMode === 'list', 'is-selected': selected,
            'has-points-plus': pointsChange === 'plus', 'has-points-minus': pointsChange === 'minus' }"
    >
        <button type="button" class="student-card__select" :aria-pressed="selected"
            :aria-label="`选择${student.name}，可用积分${student.availablePoints}，总积分${student.totalPoints}`"
            @click.stop="emit('select', student.id)" />

        <div class="student-card__head">
            <div v-if="displayMode !== 'group'" class="student-avatar" aria-hidden="true">{{ student.initials }}</div>
            <div class="student-profile">
                <strong class="student-profile__name">{{ student.name }}</strong>
                <p>{{ getGenderLabel(student.gender) }} · {{ student.groupName }}</p>
            </div>
        </div>

        <el-dropdown class="student-card__actions" trigger="click" placement="bottom-end">
            <button type="button" class="student-card__menu" :aria-label="`管理${student.name}`" @click.stop>
                <i-ep-more-filled aria-hidden="true" />
            </button>
            <template #dropdown>
                <el-dropdown-menu>
                    <el-dropdown-item @click="canWrite && emit('edit', student)" :disabled="!canWrite"><i-ep-edit-pen />编辑学生</el-dropdown-item>
                    <el-dropdown-item divided @click="canWrite && emit('remove', student)" :disabled="!canWrite"><i-ep-delete />删除学生</el-dropdown-item>
                </el-dropdown-menu>
            </template>
        </el-dropdown>

        <div class="student-card__score-row">
            <template v-if="displayMode !== 'group'">
                <span class="student-profile__available"><strong>{{ student.availablePoints }}</strong> 可用</span>
                <span class="student-profile__total">总分 {{ student.totalPoints }}</span>
            </template>
            <span v-else class="student-profile__total">积分 {{ student.totalPoints }}</span>
            <span v-if="pointsChange && delta" class="score-delta">{{ delta > 0 ? '+' : '' }}{{ delta }}</span>
            <i-ep-circle-check-filled v-else-if="selected" class="student-card__selected-badge" aria-hidden="true" />
        </div>
        <button v-if="canViewGrowthReports" type="button" class="student-card__report" :aria-label="`查看${student.name}的成长报告`"
            @click.stop="canViewGrowthReports && emit('view-report', student)">
            <i-ep-data-analysis aria-hidden="true" />查看报告
        </button>
    </article>
</template>

<script setup lang="ts">
import { useBusinessAccess } from "@/composables/useBusinessAccess";
import type { UiGender, UiStudent } from "@/components/class/ClassStudentList.vue";

/** 定义学生卡片展示结构。 */
export type StudentsListCardItem = UiStudent & {
    /** 表示学生当前可用于兑换或消费的可用积分。 */
    availablePoints: number
    /** 表示学生当前所属分组的 ID，未分组时为空。 */
    groupId: number | null
    /** 表示学生当前所属分组的名称，用于列表和详情展示。 */
    groupName: string
    /** 表示学生头像中展示的姓名首字。 */
    initials: string
    /** 表示学生当前卡片附带的业务标签集合。 */
    tags: string[]
    /** 表示学生累计获得的总积分。 */
    totalPoints: number
}

const { canWrite, canViewGrowthReports } = useBusinessAccess()

/** 定义学生卡片属性结构。 */
interface StudentsListCardProps {
    pointsChange?: "plus" | "minus"
    delta?: number
    displayMode?: "card" | "list" | "group"
    selected: boolean
    student: StudentsListCardItem
}

/** 定义学生卡片事件结构。 */
interface StudentsListCardEmits {
    (event: "view-report", student: StudentsListCardItem): void
    (event: "edit", student: StudentsListCardItem): void
    (event: "remove", student: StudentsListCardItem): void
    (event: "select", studentId: number): void
}

withDefaults(defineProps<StudentsListCardProps>(), {
    displayMode: "card"
})
const emit = defineEmits<StudentsListCardEmits>()

/** 返回性别显示文案。 */
function getGenderLabel(gender: UiGender): string {
    if (gender === "male") {
        return "男生"
    }

    if (gender === "female") {
        return "女生"
    }

    return "性别未知"
}

</script>

<style scoped>
.student-card {
    --student-avatar-background: #edf3ee;
    --student-avatar-color: #60816b;
    position: relative;
    min-width: 0;
    min-height: 112px;
    padding: 14px;
    display: grid;
    gap: 12px;
    border: 1px solid var(--ta-line);
    border-radius: var(--ta-radius-large);
    background: var(--ta-surface-solid);
    transition: border-color 140ms ease, background-color 140ms ease, transform 100ms ease-out;
}

.student-card:has(.student-card__select:active) {
    transform: scale(0.985);
}

.student-card.is-selected {
    --student-avatar-background: #deede0;
    --student-avatar-color: #4f7858;
    border-color: var(--ta-blue);
    background: #f4f8f4;
}

.student-card:has(.student-card__select:focus-visible) {
    outline: 2px solid var(--ta-blue);
    outline-offset: 3px;
}

.student-card__select {
    position: absolute;
    inset: 0;
    z-index: 1;
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: inherit;
    background: transparent;
    cursor: pointer;
}

.student-card__head {
    min-width: 0;
    padding-right: 25px;
    display: flex;
    align-items: center;
    gap: 10px;
    pointer-events: none;
}

.student-avatar {
    width: 36px;
    height: 36px;
    flex: 0 0 auto;
    display: grid;
    place-items: center;
    border-radius: 50%;
    color: var(--student-avatar-color);
    background: var(--student-avatar-background);
    font-size: 15px;
    font-weight: 600;
}

.student-profile {
    min-width: 0;
}

.student-profile__name {
    display: block;
    color: var(--ta-text);
    font-size: 16px;
    font-weight: 600;
    line-height: 1.4;
    overflow-wrap: anywhere;
}

.student-profile p {
    margin: 3px 0 0;
    color: var(--ta-text-secondary);
    font-size: 12px;
    overflow-wrap: anywhere;
}

.student-card__actions {
    position: absolute;
    top: 5px;
    right: 5px;
    z-index: 2;
}

.student-card__menu {
    width: 34px;
    height: 34px;
    padding: 0;
    display: grid;
    place-items: center;
    border: 0;
    border-radius: 9px;
    color: var(--ta-text-secondary);
    background: transparent;
    cursor: pointer;
}

.student-card__menu svg {
    width: 17px;
    height: 17px;
}

.student-card__score-row {
    min-width: 0;
    display: flex;
    align-items: baseline;
    gap: 6px;
    flex-wrap: wrap;
    color: var(--ta-text-secondary);
    font-size: 12px;
    font-variant-numeric: tabular-nums;
    pointer-events: none;
}

.student-card__report {
    position: relative;
    z-index: 2;
    justify-self: start;
    min-height: 32px;
    padding: 5px 8px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    border: 1px solid var(--ta-line);
    border-radius: 7px;
    color: var(--ta-blue);
    background: var(--ta-surface-solid);
    font-size: 12px;
    cursor: pointer;
}

.student-card__report svg {
    width: 14px;
    height: 14px;
}

.student-card.is-list .student-card__report {
    grid-column: 1 / -1;
}

.student-profile__available strong {
    color: #365642;
    font-size: 25px;
    font-weight: 650;
    border-radius: 4px;
    transition: color 140ms ease, background-color 140ms ease;
}

.student-card.has-points-plus .student-profile__available strong,
.student-card.has-points-plus.is-group .student-profile__total {
    color: var(--ta-blue);
    background: var(--ta-blue-soft);
    box-shadow: 0 0 0 4px var(--ta-blue-soft);
}

.student-card.has-points-minus .student-profile__available strong,
.student-card.has-points-minus.is-group .student-profile__total {
    color: var(--ta-red);
    background: var(--ta-red-soft);
    box-shadow: 0 0 0 4px var(--ta-red-soft);
}

.student-profile__total {
    margin-left: auto;
}

.score-delta { font-size: 14px; font-weight: 650; color: var(--ta-blue); }
.has-points-minus .score-delta { color: var(--ta-red); }

.student-card__selected-badge {
    width: 16px;
    height: 16px;
    align-self: center;
    color: var(--ta-blue);
}

.student-card.is-list {
    min-height: 72px;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    padding-right: 48px;
}

.student-card.is-list .student-card__head {
    padding-right: 0;
}

.student-card.is-group {
    min-height: 0;
    gap: 10px;
    padding: 12px;
}

.student-card.is-group .student-profile__name {
    font-size: 15px;
}

.student-card.is-group .student-profile__total {
    margin-left: 0;
    margin-right: auto;
}

@media (max-width: 920px) {
    .student-card__report {
        min-height: 40px;
    }
    .student-card__menu {
        width: 44px;
        height: 44px;
    }

    .student-card__actions {
        top: 0;
        right: 0;
    }
}

@media (max-width: 660px) {
    .student-card {
        padding: 12px;
        gap: 15px;
    }

    .student-card__head {
        gap: 7px;
        padding-right: 24px;
    }

    .student-avatar {
        width: 32px;
        height: 32px;
        font-size: 15px;
    }

    .student-profile__name {
        font-size: 15px;
    }

    .student-profile p,
    .student-card__score-row {
        font-size: 11px;
    }

    .student-profile__available strong {
        font-size: 20px;
    }

    .student-card.is-list {
        grid-template-columns: 1fr;
    }
}

@media (hover: hover) and (pointer: fine) {
    .student-card:not(.is-selected):hover {
        border-color: rgba(24, 116, 100, 0.4);
    }

    .student-card__menu:hover {
        background: var(--ta-surface-muted);
    }
}

@media (prefers-reduced-motion: reduce) {
    .student-card {
        transition: none;
        transform: none !important;
    }
}
</style>
