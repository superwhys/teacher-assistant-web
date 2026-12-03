<script setup lang="ts">
import { ArrowRight } from "@element-plus/icons-vue";
import type { AgentChatMessage } from "./agentPresentation";

defineProps<{ calls: AgentChatMessage["toolCalls"]; complete: boolean }>();
</script>

<template>
    <!-- 运行中展开；结束后让出正文空间，老师仍可用鼠标或键盘重新展开。 -->
    <details class="agent-tool-steps" :open="!complete">
        <summary>
            <ArrowRight aria-hidden="true" />
            <span>调用过程</span>
            <span class="step-count">{{ calls.length }} 步</span>
        </summary>
        <ol>
            <li v-for="call in calls" :key="call.id">
                <p v-if="call.purpose">{{ call.purpose }}</p>
                <code>{{ call.text }}</code>
            </li>
        </ol>
    </details>
</template>

<style scoped>
.agent-tool-steps {
    margin: 0 0 12px;
    border: 1px solid var(--ta-line);
    border-radius: 10px;
    background: var(--ta-surface-muted);
    color: var(--ta-text-secondary);
}
summary {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 7px 12px;
    border-radius: inherit;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    list-style: none;
}
summary::-webkit-details-marker {
    display: none;
}
summary:focus-visible {
    outline: 2px solid var(--ta-blue);
    outline-offset: 2px;
}
summary svg {
    width: 12px;
    height: 12px;
}
details[open] > summary svg {
    transform: rotate(90deg);
}
.step-count {
    margin-inline-start: auto;
    font-weight: 400;
}
ol {
    margin: 2px 12px 12px 18px;
    padding: 0 0 0 16px;
    border-inline-start: 1px solid var(--ta-line);
    list-style: none;
}
li {
    position: relative;
    overflow-wrap: anywhere;
}
li + li {
    margin-top: 12px;
}
li::before {
    position: absolute;
    top: 0.7em;
    left: -19px;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--ta-text-secondary);
    content: "";
}
p {
    margin: 0 0 3px;
    color: var(--ta-text);
    font-size: 13px;
    line-height: 1.6;
}
code {
    display: block;
    font: 11px/1.65 ui-monospace, monospace;
    white-space: normal;
    overflow-wrap: anywhere;
}
</style>
