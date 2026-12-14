<script setup lang="ts">
import { computed, reactive } from "vue";
import { ArrowRight, ChatLineRound, CircleCheck, Clock, Loading, Warning } from "@element-plus/icons-vue";
import { formatDuration, type AgentToolCall, type AgentToolStage } from "./agentPresentation";

const props = defineProps<{ stages: AgentToolStage[]; complete: boolean; durationMs?: number }>();

const statusLabels = {
    running: "进行中", completed: "已完成", failed: "失败", interrupted: "已中断", unknown: "未记录状态",
};
const statusIcons = { running: Loading, completed: CircleCheck, failed: Warning, interrupted: Warning, unknown: Clock };

function stageStatus(calls: AgentToolCall[]): AgentToolCall["status"] {
    if (calls.some(call => call.status === "running")) return "running";
    if (calls.some(call => call.status === "interrupted")) return "interrupted";
    if (calls.some(call => call.status === "failed")) return "failed";
    return calls.every(call => call.status === "completed") ? "completed" : "unknown";
}

// 每个回复独立保存手动选择。收到新步骤、正文或终态时，只自动切换老师没操作过的折叠项。
const manual = reactive(new Map<string, boolean>());
const count = computed(() => props.stages.reduce((sum, stage) => sum + stage.calls.length, 0));
const groups = computed(() => props.stages.map((stage, index) => {
    const current = !props.complete && index === props.stages.length - 1;
    const status = stageStatus(stage.calls);
    const problem = status === "failed" || status === "interrupted";
    const open = manual.get(stage.id) ?? (current || problem || stage.calls.some(call => manual.get("call:" + call.id)));
    // 工具完成只表示调用已返回，搜索和预览不能据此宣称业务操作完成。
    const title = status === "running" && !stage.title.startsWith("正在") ? "正在" + stage.title : stage.title;
    return { ...stage, status, title, open, problem };
}));
const hasProblem = computed(() => groups.value.some(group => group.problem));
const expanded = computed(() => manual.get("all") ??
    (!props.complete || hasProblem.value || groups.value.some(group => group.open)));

function duration(ms: number) {
    return ms < 1000 ? `${ms} 毫秒` : formatDuration(ms);
}

function callNote(call: AgentToolCall) {
    if (call.status !== "completed") return statusLabels[call.status];
    return call.durationMs === undefined ? "" : duration(call.durationMs);
}
</script>

<template>
    <details class="agent-tool-steps" :open="expanded">
        <summary class="timeline-summary" @click.prevent="manual.set('all', !expanded)">
            <span v-if="stages[0]?.id === 'legacy'">调用过程</span>
            <span v-else>{{ stages.length }} 个阶段</span>
            <span>·</span><span>{{ count }} 次调用</span>
            <span v-if="hasProblem" class="problem">有步骤未完成</span>
            <span v-if="durationMs !== undefined" class="total-time">耗时 {{ formatDuration(durationMs) }}</span>
            <ArrowRight class="arrow" aria-hidden="true" />
        </summary>
        <component :is="group.id === 'legacy' ? 'div' : 'details'" v-for="group in groups" :key="group.id"
            class="tool-stage" :open="group.id === 'legacy' ? undefined : group.open">
            <summary v-if="group.id !== 'legacy'" class="stage-summary" @click.prevent="manual.set(group.id, !group.open)">
                <component :is="statusIcons[group.status]" :class="['mark', group.status]" :aria-label="statusLabels[group.status]" role="img" />
                <span class="stage-title">{{ group.title }}</span>
                <span v-if="group.problem" class="problem">{{ group.status === 'failed' ? '有调用失败' : '已中断' }}</span>
                <span v-else-if="group.status === 'completed' && group.durationMs !== undefined" class="time">{{ duration(group.durationMs) }}</span>
                <ArrowRight class="arrow" aria-hidden="true" />
            </summary>
            <ol class="calls">
                <li v-for="call in group.calls" :key="call.id">
                    <p v-if="call.purpose" class="call-purpose">
                        <ChatLineRound aria-hidden="true" />{{ call.purpose }}
                    </p>
                    <details class="tool-call" :open="manual.get('call:' + call.id)">
                        <summary class="call-summary" @click.prevent="manual.set('call:' + call.id, !manual.get('call:' + call.id))">
                            <component :is="statusIcons[call.status]" :class="['mark', call.status]" :aria-label="statusLabels[call.status]" role="img" />
                            <span class="call-label">
                                <span>{{ call.title }}</span>
                                <span v-if="call.filters" class="filters">{{ call.filters }}</span>
                            </span>
                            <span v-if="call.status !== 'unknown'" :class="['time', call.status]">{{ callNote(call) }}</span>
                            <ArrowRight class="arrow" aria-hidden="true" />
                        </summary>
                        <code>{{ call.text }}</code>
                    </details>
                </li>
            </ol>
        </component>
    </details>
</template>

<style scoped>
.agent-tool-steps {
    margin: 0 0 12px;
    color: var(--ta-text);
    line-height: 1.55;
    overflow-wrap: anywhere;
}
summary, .call-purpose {
    display: flex;
    align-items: center;
    gap: 7px;
}
summary {
    min-height: 34px;
    padding: 5px 2px;
    border-radius: 6px;
    cursor: pointer;
    list-style: none;
}
summary::-webkit-details-marker { display: none; }
summary:hover { background: var(--ta-surface-muted); }
summary:focus-visible { outline: 2px solid var(--ta-blue); outline-offset: 2px; }
summary svg, .call-purpose svg { flex: none; width: 15px; height: 15px; }
.arrow { width: 12px; height: 12px; color: var(--ta-text-secondary); }
details[open] > summary > .arrow { transform: rotate(90deg); }
.timeline-summary {
    flex-wrap: wrap;
    font-size: 12px;
    color: var(--ta-text-secondary);
}
.timeline-summary .arrow { margin-inline-start: auto; }
.total-time { margin-inline-start: auto; font-variant-numeric: tabular-nums; }
.total-time + .arrow { margin-inline-start: 0; }
.stage-summary { min-height: 40px; position: relative; }
.stage-title, .call-label { flex: 1; min-width: 0; font-weight: 600; }
.stage-summary .mark { width: 17px; height: 17px; }
.mark.completed { color: var(--ta-green); }
.unknown, .filters, .time { color: var(--ta-text-secondary); }
.running { color: var(--ta-blue); }
.mark.running { animation: tool-spin 1s linear infinite; }
.failed, .interrupted, .problem { color: var(--ta-red); }
.time, .problem, .filters { font-size: 12px; font-weight: 400; }
.time { white-space: nowrap; font-variant-numeric: tabular-nums; }
.tool-stage { position: relative; }
.tool-stage:not(:last-child)::before {
    content: "";
    position: absolute;
    inset: 31px auto -9px 10px;
    width: 1px;
    background: var(--ta-line);
    pointer-events: none;
}
.calls {
    margin: 3px 0 10px 10px;
    padding: 0 0 0 13px;
    list-style: none;
    border-inline-start: 1px solid var(--ta-line);
}
.tool-stage:not(:last-child) .calls { border-color: transparent; }
.calls li + li { margin-top: 9px; }
.call-purpose {
    align-items: flex-start;
    padding: 3px 2px;
    margin: 0;
    color: var(--ta-text-secondary);
}
.call-purpose svg { margin-top: 3px; }
.call-label { display: flex; flex-wrap: wrap; gap: 1px 9px; align-items: baseline; }
.tool-call code {
    display: block;
    margin: 3px 0 6px 23px;
    padding: 7px 9px;
    border-radius: 6px;
    font: 11px/1.65 ui-monospace, monospace;
    color: var(--ta-text-secondary);
    background: var(--ta-surface-muted);
    white-space: normal;
    overflow-wrap: anywhere;
}
@keyframes tool-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .mark.running { animation: none; } }
@media (pointer: coarse) { summary { min-height: 44px; } }
</style>
