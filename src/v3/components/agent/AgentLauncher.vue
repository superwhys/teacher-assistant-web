<script setup lang="ts">
import { ref, watch } from "vue";
import { ArrowRight, Close } from "@element-plus/icons-vue";
import XiaomanAvatar from "./XiaomanAvatar.vue";

const props = defineProps<{
    open: boolean;
    userId?: string;
    example: string;
}>();
const emit = defineEmits<{ open: []; preview: [question: string] }>();
const button = ref<HTMLButtonElement>();
const avatar = ref<HTMLSpanElement>();
const showGuide = ref(false);

function focus() {
    button.value?.focus({ preventScroll: true });
}
defineExpose({ focus });

function dismiss() {
    showGuide.value = false;
    focus();
}

watch([button, () => props.userId], ([target, userId]) => {
    showGuide.value = false;
    if (!target || !userId || props.open) return;
    const key = `teacher-assistant:xiaoman:intro:${encodeURIComponent(userId)}`;
    try {
        if (localStorage.getItem(key)) return;
        localStorage.setItem(key, "1");
    } catch {
        // 存储不可用时，本次使用中仍可关闭提示。
    }
    showGuide.value = true;
});

watch(() => props.open, open => {
    if (open) showGuide.value = false;
});

watch(showGuide, (show, _, onCleanup) => {
    if (!show) return;
    function onKey(event: KeyboardEvent) {
        if (event.key === "Escape") dismiss();
    }
    document.addEventListener("keydown", onKey);
    onCleanup(() => document.removeEventListener("keydown", onKey));
});
</script>

<template>
    <button ref="button" type="button" class="agent-launcher" :class="{ 'is-open': open }"
        aria-label="打开 AI 助手小慢" aria-haspopup="dialog" :aria-expanded="open" aria-controls="agent-assistant-panel"
        :title="showGuide ? undefined : '问小慢 · AI 课堂助手'" @click="emit('open')">
        <span ref="avatar" aria-hidden="true"><XiaomanAvatar :size="42" :animated="!open" /></span>
        <span class="agent-launcher__label">问小慢</span>
        <span class="agent-launcher__badge">AI</span>
    </button>

    <el-popover v-if="showGuide" v-model:visible="showGuide" virtual-triggering :virtual-ref="avatar"
        placement="bottom-end" :width="264" :trigger="[]" :trigger-keys="[]" :hide-after="0"
        popper-class="xiaoman-guide" role="dialog">
        <div class="guide">
            <strong>我是小慢，你的 AI 课堂助手</strong>
            <button type="button" class="guide-close" aria-label="关闭小慢使用提示" @click="dismiss">
                <Close aria-hidden="true" />
            </button>
            <p>点小猫就能提问，也可以试试这句。</p>
            <button type="button" class="guide-example" @click="emit('preview', example)">
                <span>{{ example }}</span>
                <ArrowRight aria-hidden="true" />
            </button>
        </div>
    </el-popover>
</template>

<style scoped>
.agent-launcher {
    position: relative;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 44px;
    min-height: 44px;
    padding: 0 10px 0 5px;
    border: 1px solid var(--ta-line);
    border-radius: 22px;
    background: var(--ta-surface-solid);
    color: var(--ta-text);
    font-weight: 600;
    font-size: 13px;
    white-space: nowrap;
    cursor: pointer;
}
.agent-launcher.is-open {
    opacity: 0;
    pointer-events: none;
}
.agent-launcher__badge {
    padding: 2px 5px;
    border-radius: 6px;
    font-size: 10px;
    font-weight: 700;
    line-height: 1.2;
    background: var(--ta-blue);
    color: #fff;
}
:global(.el-popover.xiaoman-guide) {
    max-width: calc(100vw - 24px);
    border-radius: var(--ta-radius-large);
    box-shadow: var(--ta-shadow-2);
    padding: 14px;
}
:global(.ta-projecting .xiaoman-guide) { display: none; }
.guide {
    position: relative;
    text-align: left;
    color: var(--ta-text);
    font-size: 14px;
}
.guide p {
    margin: 5px 0 10px;
    color: var(--ta-text-secondary);
    font-size: 12px;
}
.guide button {
    display: flex;
    align-items: center;
    border: 0;
    cursor: pointer;
}
.guide svg {
    flex: none;
    width: 15px;
    height: 15px;
}
.guide-close {
    position: absolute;
    top: -10px;
    right: -10px;
    justify-content: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: transparent;
    color: var(--ta-text-secondary);
}
.guide-example {
    width: 100%;
    min-height: 40px;
    justify-content: space-between;
    gap: 6px;
    padding: 8px 10px;
    border-radius: var(--ta-radius-small);
    background: var(--ta-blue-soft);
    color: var(--ta-blue-hover);
    font-size: 13px;
    text-align: left;
}
@media (max-width: 1180px) {
    .agent-launcher {
        padding: 0;
        border-color: transparent;
        background: transparent;
    }
    .agent-launcher__label { display: none; }
    .agent-launcher__badge {
        position: absolute;
        top: 0;
        left: -3px;
        padding: 1px 3px;
        border: 1px solid #fff;
    }
}
@media (hover: hover) and (pointer: fine) {
    .agent-launcher:hover { color: var(--ta-blue); background: var(--ta-surface-muted); }
    .guide-close:hover { background: var(--ta-surface-muted); }
    .guide-example:hover { background: var(--el-color-primary-light-8); }
}
@media (prefers-reduced-motion: no-preference) {
    .agent-launcher { transition: transform 140ms cubic-bezier(0.23, 1, 0.32, 1); }
    .agent-launcher:active { transform: scale(.97); }
}
</style>
