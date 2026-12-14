<template>
    <ToolsStandalonePageFrame content-width="wide">
        <section class="tools-lottery-page__content">
            <ToolsLotteryWorkspace />
        </section>
    </ToolsStandalonePageFrame>
</template>

<script setup lang="ts">
import ToolsStandalonePageFrame from "@/v3/components/tools/ToolsStandalonePageFrame.vue";
import ToolsLotteryWorkspace from "@/v3/components/tools/ToolsLotteryWorkspace.vue";

defineOptions({ name: "ToolsLotteryPage" })
</script>

<style scoped>
.tools-lottery-page__content {
    flex: 1 0 auto;
    min-width: 0;
    display: flex;
}

.tools-lottery-page__content :deep(.tools-lottery-workspace) {
    flex: 1;
    min-width: 0;
}
</style>
