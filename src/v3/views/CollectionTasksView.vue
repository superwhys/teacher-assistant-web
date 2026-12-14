<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { groupsWithMembers, studentManager } from '@/managers/student'
import type { StudentGroupDTO } from '@/types/student'
import SemesterFilter from '@/v3/components/SemesterFilter.vue'
import PageHeader from '@/components/common/PageHeader.vue'
import { useBusinessAccess } from '@/composables/useBusinessAccess'
import { useCacheStore } from '@/stores/cacheStore'
import CollectionTaskWorkspace from '@/v3/components/collections/CollectionTaskWorkspace.vue'

const cache = useCacheStore()
const { canWrite, supportsStudentGroups } = useBusinessAccess()
const route = useRoute()
const selectedSemester = ref(0)
const groups = ref<StudentGroupDTO[]>([])
const groupLoadFailed = ref(false)
const retry = ref(0)
const classId = computed(() => cache.getActiveClassId())
const semesterId = computed(() => cache.getActiveSemesterId())
const semesterStatus = computed(() => cache.getActiveSemesterStatus())
watch([classId, semesterId, supportsStudentGroups, retry], async ([id, semester, enabled], previous, onCleanup) => {
    if (id !== previous[0] || semester !== previous[1]) selectedSemester.value = 0
    groupLoadFailed.value = false
    groups.value = []
    let current = true
    onCleanup(() => { current = false })
    if (!id || !enabled) return
    try {
        const [list, students] = await Promise.all([studentManager.listGroups(id), studentManager.list(id)])
        if (current) groups.value = groupsWithMembers(list, students)
    } catch {
        if (current) groupLoadFailed.value = true
    }
}, { immediate: true })
</script>

<template>
    <div class="collection-view">
        <PageHeader title="作业收交清单" description="登记作业，查看待交名单和补交情况。">
            <template #actions>
                <SemesterFilter v-if="classId && semesterId" :class-id="classId" :current="semesterId" v-model="selectedSemester" />
            </template>
        </PageHeader>
        <p v-if="!classId || !semesterId" role="status">请先选择班级和学期。</p>
        <template v-else>
            <p v-if="semesterStatus === 2 || selectedSemester" role="status">本页正在只读查看历史记录，不会切换班级的当前学期。</p>
            <p v-if="groupLoadFailed" role="alert">小组加载失败，仍可按姓名登记。<button type="button" class="ghost-button" @click="retry++">重试</button></p>
            <CollectionTaskWorkspace :key="[cache.profile?.id, classId, semesterId,selectedSemester,route.query.task].join(':')"
                :class-id="classId" :semester-id="selectedSemester || semesterId" :writable="!selectedSemester && canWrite && semesterStatus === 1"
                :groups="groups" :initial-id="selectedSemester ? 0 : Number(route.query.task) || 0" :show-pending="route.query.filter === 'pending'"
                :user-id="cache.profile?.id" />
        </template>
    </div>
</template>

<style scoped>
.collection-view { display: grid; gap: 20px; }
.collection-view > p { margin: 0; color: var(--ta-text-secondary); }
@media (max-width:660px) {
    .collection-view { gap:10px; grid-template-columns:minmax(0,1fr); }
    .collection-view :deep(.page-header) { flex-direction:row; align-items:center; gap:6px; }
    .collection-view :deep(.page-header h1) { font-size:20px; }
    .collection-view :deep(.page-header p) { display:none; }
    .collection-view :deep(.page-header__actions) { width:auto; max-width:48%; min-width:0; }
}
</style>
