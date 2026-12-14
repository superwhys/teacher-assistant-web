<template>
    <ToolsStandalonePageFrame>
        <section class="tools-timer-page__content">
            <div class="tools-timer-page__modes" role="group" aria-label="计时模式">
                <button type="button" :aria-pressed="timerMode === 'single'" @click="selectTimerMode('single')" :disabled="!canWrite">单段计时</button>
                <button type="button" :aria-pressed="timerMode === 'stages'" @click="selectTimerMode('stages')" :disabled="!canWrite">多阶段计时</button>
                <button type="button" :aria-pressed="bellEnabled" :disabled="!canWrite" @click="toggleBell">
                    <i-ep-bell aria-hidden="true" />结束提示音{{ bellEnabled ? '开' : '关' }}
                </button>
            </div>
            <div v-if="stageEditable && (timerMode !== 'single' || !timerState.hasStarted)" class="timer-templates">
                <button v-for="item in templates" :key="item.label" type="button" @click="useTemplate(item.stages)">{{ item.label }}</button>
            </div>
            <ToolsTimerCard v-if="timerMode === 'single'" :display-time="timerDisplayTime" :is-running="timerState.isRunning"
                :preset-minutes="timerState.presetMinutes" :preset-options="timerPresetOptions"
                :preset-unit="timerState.presetUnit" :preset-unit-label="timerPresetUnitLabel"
                :show-open-page-action="false" :status-label="timerStatusLabel" :status-tone-class="timerStatusToneClass"
                @reset="resetTimer" @select-preset="applyTimerPreset" @toggle="toggleTimer"
                @toggle-unit="toggleTimerPresetUnit" />
            <ToolsStageTimerCard v-else :stages="stageState.stages" :stage-index="stageState.stageIndex"
                :display-time="stageDisplayTime" :is-running="stageState.isRunning" :editable="stageEditable"
                :completed="stageState.remainingMs === 0" :percent="stageProgress.percent"
                :remaining-time="stageRemainingTime" :total-time="stageTotalTime"
                @configure="configureStages" @toggle="toggleStages" @reset="resetStages" />
        </section>
    </ToolsStandalonePageFrame>
</template>

<script setup lang="ts">
import { bellEnabled, toggleBell } from "@/utils/timerBell"
import { createStageTimerState, type TimerStage } from "@/utils/stageTimer"
import { useBusinessAccess } from "@/composables/useBusinessAccess";
import ToolsStandalonePageFrame from "@/v3/components/tools/ToolsStandalonePageFrame.vue";
import ToolsTimerCard from "@/v3/components/tools/ToolsTimerCard.vue";
import ToolsStageTimerCard from "@/v3/components/tools/ToolsStageTimerCard.vue";
import { useSharedTimer, useStageTimer } from "@/v3/composables/useToolsWorkspace";

const { canWrite } = useBusinessAccess()

defineOptions({ name: "ToolsTimerPage" })

const {
    applyTimerPreset,
    resetTimer,
    timerDisplayTime,
    timerPresetOptions,
    timerPresetUnitLabel,
    timerState,
    timerStatusLabel,
    timerStatusToneClass,
    toggleTimerPresetUnit,
    toggleTimer
} = useSharedTimer()
const {
    configureStages,
    editable: stageEditable,
    progress: stageProgress,
    resetStages,
    selectTimerMode,
    state: stageState,
    timerMode,
    toggleStages,
    displayTime: stageDisplayTime,
    totalTime: stageTotalTime,
    remainingTime: stageRemainingTime
} = useStageTimer()

const templates: {label: string; stages: TimerStage[]}[] = [
    { label: '早读 15 分钟', stages: [{ name: '早读', duration: 15, unit: 'minute' }] },
    { label: '独立思考 → 小组讨论 → 分享', stages: createStageTimerState().stages },
    { label: '随堂练习 10 分钟', stages: [{ name: '随堂练习', duration: 10, unit: 'minute' }] },
]
function useTemplate(stages: TimerStage[]) {
    if (!stageEditable.value || !canWrite.value) return
    selectTimerMode('stages')
    configureStages(stages)
}
</script>

<style scoped>
.timer-templates { display: flex; flex-wrap: wrap; gap: 8px; }
.timer-templates button {
    border: 0; background: var(--ta-blue-soft); color: var(--ta-blue); border-radius: 8px;
    padding: 8px 12px; min-height: 40px; cursor:pointer; font-size:14px;
}
.tools-timer-page__modes svg { width: 16px; vertical-align: middle; margin-right:4px; }
:global(.ta-projecting .tools-timer-page__modes), :global(.ta-projecting .timer-templates),
:global(.ta-projecting .stage-timer__hint), :global(.ta-projecting .stage-timer__stages),
:global(.ta-projecting .stage-timer__edit-actions), :global(.ta-projecting .tools-timer-card__custom),
:global(.ta-projecting .tools-timer-card__unit-switch), :global(.ta-projecting .tools-timer-card__presets) { display:none!important; }
:global(.ta-projecting .tools-timer-page__content .tools-card-panel) { min-height:calc(100dvh - 155px); }
:global(.ta-projecting .tools-timer-page__content .tools-timer-card__display),
:global(.ta-projecting .tools-timer-page__content .stage-timer__clock) { font-size:clamp(72px,20vw,38vh); font-variant-numeric:tabular-nums; }
:global(html.ta-projecting #app .stage-timer__current h2) { font-size:clamp(25px,3.3vw,58px); line-height:1.2; }
:global(html.ta-projecting #app .stage-timer__current .next-stage) { font-size:clamp(17px,2vw,32px); }
:global(.ta-projecting .tools-timer-page__content .action-button) { min-height:58px!important; font-size:20px!important; }
.tools-timer-page__content {
    height: 100%;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.tools-timer-page__modes {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
}

.tools-timer-page__modes button {
    min-height: 40px;
    padding: 0 16px;
    border: 1px solid var(--ta-line-strong);
    border-radius: 10px;
    color: var(--ta-text-secondary);
    background: #ffffff;
    font: inherit;
    cursor: pointer;
}

.tools-timer-page__modes button[aria-pressed="true"] {
    color: var(--ta-blue);
    border-color: var(--ta-blue);
    background: var(--ta-blue-soft);
}

.tools-timer-page__modes button:focus-visible {
    outline: 2px solid var(--ta-blue);
    outline-offset: 2px;
}
.tools-timer-page__content :deep(.tools-card-panel) {
    flex: 1;
    min-height: 0;
}
</style>
