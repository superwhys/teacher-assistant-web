<script setup lang="ts">
import still from "./xiaoman-still.webp?inline";
import idle from "./xiaoman.webp?inline";
import thinking from "./xiaoman-walk.webp?inline";
import speaking from "./xiaoman-wave.webp?inline";

const clips = { idle, thinking, speaking };

withDefaults(defineProps<{
    size?: number;
    animated?: boolean;
    mood?: keyof typeof clips;
}>(), {
    size: 48,
    animated: false,
    mood: "idle",
});
</script>

<template>
    <picture class="xiaoman-avatar" aria-hidden="true">
        <source v-if="animated" media="(prefers-reduced-motion: no-preference)" :srcset="clips[mood]" type="image/webp" />
        <img :src="still" :width="size" :height="size" alt="" draggable="false" />
    </picture>
</template>

<style scoped>
.xiaoman-avatar {
    display: block;
    flex: none;
    line-height: 0;
}
</style>
