<template>
    <el-dialog
        v-model="visible"
        :width="width"
        :style="{ '--app-dialog-height': height, '--app-dialog-max-height': maxHeight }"
        :title="title"
        :show-close="showClose && !busy"
        :before-close="beforeClose"
        :close-on-click-modal="!busy"
        :close-on-press-escape="!busy"
        destroy-on-close
        align-center
        append-to-body
        class="app-dialog-shell"
        modal-class="app-dialog-shell__overlay"
    >
        <template #header>
            <div class="app-dialog-shell__header">
                <span v-if="eyebrow" class="app-dialog-shell__eyebrow">{{ eyebrow }}</span>
                <h3 class="app-dialog-shell__title">{{ title }}</h3>
                <p v-if="description" class="app-dialog-shell__description">{{ description }}</p>
            </div>
        </template>

        <el-scrollbar height="100%" always class="app-dialog-shell__scrollbar">
            <div class="app-dialog-shell__body">
                <slot />
            </div>
        </el-scrollbar>

        <template v-if="$slots.footer" #footer>
            <div class="app-dialog-shell__footer">
                <slot name="footer" />
            </div>
        </template>
    </el-dialog>
</template>

<script setup lang="ts">
import { ElScrollbar } from "element-plus";
import { computed } from "vue";

defineOptions({ name: "AppDialogShell" })

/** 定义通用弹窗壳组件的属性结构。 */
interface AppDialogShellProps {
    description?: string
    busy?: boolean
    beforeClose?: (done: () => void) => void
    eyebrow?: string
    height?: string
    maxHeight?: string
    modelValue: boolean
    showClose?: boolean
    title: string
    width?: string
}

const props = withDefaults(defineProps<AppDialogShellProps>(), {
    description: "",
    busy: false,
    eyebrow: "",
    showClose: true,
    width: "760px"
})

const emit = defineEmits<{
    (e: "update:modelValue", value: boolean): void
}>()

const visible = computed({
    get: () => props.modelValue,
    set: (value: boolean) => emit("update:modelValue", value)
})
</script>

<style scoped>
:global(.app-dialog-shell__overlay) {
    background: rgba(35, 53, 47, 0.35);
}

:global(.app-dialog-shell__overlay .el-overlay-dialog) {
    padding: 20px;
    align-items: center;
    justify-content: center;
}

:global(.el-dialog.app-dialog-shell) {
    margin: 0 auto;
    padding: 0 !important;
    align-self: center;
    max-width: calc(100vw - 24px);
    height: var(--app-dialog-height, var(--ta-dialog-height)) !important;
    min-height: 0;
    max-height: var(--app-dialog-max-height, calc(100dvh - 40px));
    overflow: hidden;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--ta-line);
    border-radius: 14px;
    background: var(--ta-surface-solid);
    color: var(--ta-text);
    box-shadow: var(--ta-shadow-2);
}

:global(.app-dialog-shell .el-dialog__header),
:global(.app-dialog-shell .el-dialog__body),
:global(.app-dialog-shell .el-dialog__footer) {
    margin: 0;
    padding: 0;
}

:global(.app-dialog-shell .el-dialog__headerbtn) {
    top: 14px;
    right: 14px;
    width: 32px;
    height: 32px;
    border-radius: var(--ta-radius-small);
    color: var(--ta-text-tertiary);
    background: var(--ta-surface-muted);
}

:global(.app-dialog-shell .el-dialog__headerbtn:hover) {
    color: var(--ta-text);
    background: var(--ta-blue-soft);
}

:global(.app-dialog-shell .el-dialog__body) {
    flex: 1;
    min-height: 0;
    overflow: hidden;
}

:global(.app-dialog-shell .el-dialog__header),
:global(.app-dialog-shell .el-dialog__footer) {
    flex-shrink: 0;
}

.app-dialog-shell__header {
    padding: 24px 56px 0 24px;
}

.app-dialog-shell__eyebrow {
    color: var(--ta-blue);
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 1.5px;
}

.app-dialog-shell__title,
.app-dialog-shell__description {
    margin: 0;
}

.app-dialog-shell__title {
    margin-top: 5px;
    font-size: 18px;
    font-weight: 600;
    line-height: 1.25;
    letter-spacing: -0.02em;
}

.app-dialog-shell__description {
    margin-top: 6px;
    color: var(--ta-text-secondary);
    font-size: 13px;
    line-height: 1.55;
}

.app-dialog-shell__body {
    padding: 20px 24px 24px;
}

.app-dialog-shell__footer {
    padding: 18px 24px;
    border-top: 1px solid var(--ta-line);
}

@media (max-width: 660px) {
    :global(.app-dialog-shell__overlay.dialog-fade-enter-active .el-overlay-dialog) {
        animation: app-sheet-enter 200ms cubic-bezier(0.23, 1, 0.32, 1);
    }

    :global(.app-dialog-shell__overlay.dialog-fade-leave-active .el-overlay-dialog) {
        animation: app-sheet-exit 140ms cubic-bezier(0.23, 1, 0.32, 1);
    }

    :global(.app-dialog-shell__overlay .el-overlay-dialog) {
        align-items: flex-end;
        padding: 8px;
    }

    :global(.el-dialog.app-dialog-shell) {
        width: 100% !important;
        max-width: none;
        align-self: flex-end;
        max-height: min(var(--app-dialog-max-height, 100dvh), calc(100dvh - 16px));
        border-radius: 14px;
    }

    :global(.app-dialog-shell .el-dialog__headerbtn) {
        top: 8px;
        right: 8px;
        width: 44px;
        height: 44px;
    }

    .app-dialog-shell__header {
        padding: 18px 48px 0 16px;
    }

    .app-dialog-shell__body {
        padding: 14px 16px 16px;
    }

    .app-dialog-shell__footer {
        padding: 12px 16px calc(16px + env(safe-area-inset-bottom));
    }
}

@keyframes app-sheet-enter {
    from { opacity: 0; transform: translateY(16px); }
    to { opacity: 1; transform: translateY(0); }
}

@keyframes app-sheet-exit {
    from { opacity: 1; transform: translateY(0); }
    to { opacity: 0; transform: translateY(16px); }
}

@media (prefers-reduced-transparency: reduce) {
    :global(.app-dialog-shell__overlay) {
        backdrop-filter: none;
    }

    :global(.el-dialog.app-dialog-shell) {
        background: var(--ta-surface-solid);
        backdrop-filter: none;
    }
}

@media (prefers-reduced-motion: reduce) {
    :global(.app-dialog-shell__overlay .el-overlay-dialog) {
        animation: none !important;
    }
}

@media (prefers-contrast: more) {
    :global(.el-dialog.app-dialog-shell) {
        border-color: var(--ta-line-strong);
        background: var(--ta-surface-solid);
    }
}
</style>
