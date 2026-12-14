<template>
    <div class="settings-view">
        <PageHeader eyebrow="WORKSPACE SETTINGS" title="账号与设置" description="管理账号、班级与学期，设置课堂使用偏好。" />
        <section class="settings-content">
            <SettingsAccountCard :current-class-name="currentClassName" :current-semester-name="currentSemesterName"
                :display-name="displayName" :has-profile="Boolean(profile)" :has-pwd="hasPwd"
                :is-login-expired="isLoginExpired"
                :semester-notice-text="semesterNoticeText" :semester-status-tone-class="semesterStatusToneClass"
                :user-avatar="userAvatar" :user-email="userEmail"
                :user-id="userId" :user-initial="userInitial" />

            <div class="settings-flow">
                <DisplayDensity />
                <SettingsMiniProgramCard :user-id="userId" :wechat-bound="profile?.wechatBound" @bound="onMiniProgramBound" />

                <SettingsClassStatusCard :active-class-id="activeClassId" :classes-loading="classesLoading"
                    :can-write="sessionStore.canWrite" :show-dashboard="sessionStore.canAccess('/dashboard')"
                    :current-class-name="currentClassName" :current-semester-name="currentSemesterName"
                    :semester-notice-text="semesterNoticeText" :semester-permission-text="semesterPermissionText"
                    :semester-permission-tone-class="semesterPermissionToneClass"
                    :semester-status-text="semesterStatusText" @go-dashboard="navigateTo('/dashboard')"
                    @open-next-semester="openNextSemesterDialog" @open-rename-class="openRenameClassDialog" />

                <SettingsLockCard v-model:confirm-password="confirmPwd" v-model:new-password="newPwd"
                    v-model:old-password="oldPwd" :has-pwd="hasPwd" :saving-pwd="savingPwd" :errors="lockPasswordErrors"
                    @clear-password="onClearLockPassword" @lock-now="onLockNow" @save-password="onSaveLockPassword" />

                <SettingsFeedbackCard v-model:feedback-content="feedbackContent"
                    :can-write="sessionStore.canWrite" :feedback-submitting="feedbackSubmitting"
                    @clear="onClearFeedback" @submit="onSubmitFeedback" />
            </div>
        </section>

        <SettingsRenameClassDialog v-model="renameClassDialogVisible" v-model:name="renameClassName"
            :current-class-name="currentClassName" :loading="renameClassLoading" @closed="onRenameClassDialogClosed"
            @confirm="confirmRenameClass" />

        <SettingsNextSemesterDialog v-model="nextSemesterDialogVisible" v-model:clear-points="nextSemesterClearPoints"
            v-model:name="nextSemesterName" :loading="nextSemesterLoading" @closed="onNextSemesterDialogClosed"
            @confirm="confirmNextSemester" />
    </div>
</template>

<script setup lang="ts">
import PageHeader from "@/components/common/PageHeader.vue";
import { submitOpinion } from "@/api/opinion";
import { classManager } from "@/managers/class";
import { useCacheStore } from "@/stores/cacheStore";
import { useSessionStore } from "@/stores/sessionStore";
import type { ClassDTO } from "@/types/class";
import DisplayDensity from "@/v3/components/settings/DisplayDensity.vue";
import SettingsAccountCard from "@/v3/components/settings/SettingsAccountCard.vue";
import SettingsClassStatusCard from "@/v3/components/settings/SettingsClassStatusCard.vue";
import SettingsFeedbackCard from "@/v3/components/settings/SettingsFeedbackCard.vue";
import SettingsLockCard from "@/v3/components/settings/SettingsLockCard.vue";
import SettingsMiniProgramCard from "@/v3/components/settings/SettingsMiniProgramCard.vue";
import SettingsNextSemesterDialog from "@/v3/components/settings/SettingsNextSemesterDialog.vue";
import SettingsRenameClassDialog from "@/v3/components/settings/SettingsRenameClassDialog.vue";
import { ElMessage } from "element-plus";
import { confirmDialog } from "@/utils/confirmDialog";
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";

const cacheStore = useCacheStore()
const sessionStore = useSessionStore()
const router = useRouter()

const classes = ref<ClassDTO[]>([])
const classesLoading = ref(false)
const renameClassDialogVisible = ref(false)
const renameClassName = ref("")
const renameClassLoading = ref(false)
const nextSemesterDialogVisible = ref(false)
const nextSemesterName = ref("")
const nextSemesterClearPoints = ref(false)
const nextSemesterLoading = ref(false)
const newPwd = ref("")
const confirmPwd = ref("")
const oldPwd = ref("")
const savingPwd = ref(false)
const oldPasswordError = ref("")
const feedbackContent = ref("")
const feedbackSubmitting = ref(false)

const profile = computed(() => cacheStore.profile)
const displayName = computed(() => cacheStore.displayName || "未登录")
const userEmail = computed(() => profile.value?.email ?? "")
const userAvatar = computed(() => profile.value?.avatar ?? null)
const userId = computed(() => profile.value?.id ?? "")
const isLoginExpired = computed(() => cacheStore.isExpired)
const isAuthenticated = computed(() => cacheStore.isAuthenticated)
const activeClassId = computed(() => cacheStore.getActiveClassId())
const activeClassName = computed(() => cacheStore.getActiveClassName())
const activeSemesterName = computed(() => cacheStore.getActiveSemesterName())
const activeSemesterStatus = computed(() => cacheStore.getActiveSemesterStatus())
const hasPwd = computed(() => cacheStore.hasLockPassword())
const lockPasswordErrors = computed(() => ({
    oldPassword: oldPasswordError.value || (hasPwd.value && !oldPwd.value.trim() ? "请输入原密码" : ""),
    newPassword: newPwd.value.trim().length < 4 ? "密码长度至少为 4 位" : "",
    confirmPassword: !confirmPwd.value.trim() ? "请再次输入锁屏密码"
        : newPwd.value.trim() !== confirmPwd.value.trim() ? "两次输入的密码不一致" : "",
}))

watch(oldPwd, () => { oldPasswordError.value = "" })

function onMiniProgramBound(): void {
    if (!cacheStore.profile) return
    cacheStore.updateProfile({ ...cacheStore.profile, wechatBound: true })
    cacheStore.bumpDataVersion()
    ElMessage.success("小程序绑定成功")
}

/** 返回头像占位用的用户名首字。 */
const userInitial = computed(() => {
    const name = String(displayName.value ?? "").trim()
    if (!name || name === "未登录") {
        return "用"
    }

    return name.charAt(0).toUpperCase()
})

/** 返回当前选中的班级对象。 */
const currentClass = computed<ClassDTO | null>(() => {
    if (!activeClassId.value) {
        return null
    }

    return classes.value.find((item) => item.id === activeClassId.value) ?? null
})

/** 返回当前班级名称。 */
const currentClassName = computed(() => {
    return currentClass.value?.name?.trim() || activeClassName.value?.trim() || ""
})

/** 返回当前学期名称。 */
const currentSemesterName = computed(() => {
    const storeName = activeSemesterName.value?.trim() ?? ""
    if (storeName) {
        return storeName
    }

    return currentClass.value?.semester?.name?.trim()
        || currentClass.value?.semester_name?.trim()
        || ""
})

/** 返回当前学期状态值。 */
const currentSemesterStatus = computed<number | null>(() => {
    const statusFromClass = currentClass.value?.semester?.status
    if (typeof statusFromClass === "number") {
        return statusFromClass
    }

    return activeSemesterStatus.value
})

/** 返回学期状态标签文案。 */
const semesterStatusText = computed(() => {
    if (!currentSemesterName.value) {
        return "未设置学期"
    }

    return currentSemesterStatus.value === 2 ? "归档学期" : "最新学期"
})

/** 返回当前学期权限文案。 */
const semesterPermissionText = computed(() => {
    if (!currentSemesterName.value) return "待设置"
    if (!sessionStore.canWrite) return "积分操作已关闭"
    return currentSemesterStatus.value === 2 ? "积分操作已关闭" : "允许积分操作"
})

/** 返回当前学期的说明文本。 */
const semesterNoticeText = computed(() => {
    if (!currentSemesterName.value) return "创建班级时可以一并设置第一个学期。"
    if (!sessionStore.canWrite) return sessionStore.entitlementMessage
    return currentSemesterStatus.value === 2
        ? "当前学期已归档，可以查看历史积分记录。"
        : "当前学期状态正常。"
})

/** 返回学期状态标签对应的样式类名。 */
const semesterStatusToneClass = computed(() => {
    return currentSemesterStatus.value === 2 ? "status-chip--slate" : "status-chip--sky"
})

/** 返回学期权限标签对应的样式类名。 */
const semesterPermissionToneClass = computed(() => {
    return !sessionStore.canWrite || currentSemesterStatus.value === 2 ? "status-chip--amber" : "status-chip--emerald"
})

/** 将当前班级和学期信息同步到缓存。 */
function syncCurrentClassContextToCache(): void {
    const className = currentClass.value?.name?.trim() ?? ""
    if (className) {
        cacheStore.setActiveClassName(className)
    } else if (!activeClassId.value) {
        cacheStore.clearActiveClassName()
    }

    const semesterId = currentClass.value?.semester?.id
        ?? currentClass.value?.semester_id
        ?? null
    const semesterName = currentClass.value?.semester?.name?.trim()
        ?? currentClass.value?.semester_name?.trim()
        ?? ""
    const semesterStatus = currentClass.value?.semester?.status

    cacheStore.setActiveSemesterId(typeof semesterId === "number" ? semesterId : null)

    if (semesterName) {
        cacheStore.setActiveSemesterName(semesterName)
    } else {
        cacheStore.clearActiveSemesterName()
    }

    cacheStore.setActiveSemesterStatus(typeof semesterStatus === "number" ? semesterStatus : null)
}

/** 加载班级列表并同步当前上下文。 */
async function loadClassesFromApi(): Promise<void> {
    if (!isAuthenticated.value || classesLoading.value) {
        return
    }

    classesLoading.value = true
    try {
        classes.value = await classManager.list()
        syncCurrentClassContextToCache()
    } finally {
        classesLoading.value = false
    }
}

/** 打开修改班级名称弹窗。 */
function openRenameClassDialog(): void {
    if (!ensureCanWrite()) return
    if (!activeClassId.value) {
        ElMessage.warning("当前没有可操作的班级")
        return
    }

    renameClassName.value = currentClassName.value
    renameClassDialogVisible.value = true
}

/** 在修改班级名称弹窗关闭时重置表单状态。 */
function onRenameClassDialogClosed(): void {
    renameClassName.value = ""
    renameClassLoading.value = false
}

/** 提交修改班级名称的请求。 */
async function confirmRenameClass(): Promise<void> {
    if (!ensureCanWrite()) return
    if (!activeClassId.value || renameClassLoading.value) {
        return
    }

    const className = renameClassName.value.trim()
    if (!className) {
        ElMessage.error("请输入班级名称")
        return
    }

    if (className === currentClassName.value) {
        renameClassDialogVisible.value = false
        ElMessage.success("班级名称未发生变化")
        return
    }

    if (classes.value.some((item) => item.name?.trim() === className && item.id !== activeClassId.value)) {
        ElMessage.error("班级名称已存在")
        return
    }

    renameClassLoading.value = true
    try {
        await classManager.update(activeClassId.value, className)
        renameClassDialogVisible.value = false
        ElMessage.success("已修改班级名称")
        await loadClassesFromApi()
    } finally {
        renameClassLoading.value = false
    }
}

/** 打开新学期弹窗。 */
function openNextSemesterDialog(): void {
    if (!ensureCanWrite()) return
    if (!activeClassId.value) {
        ElMessage.warning("当前没有可操作的班级")
        return
    }

    nextSemesterDialogVisible.value = true
}

/** 在新学期弹窗关闭时重置表单状态。 */
function onNextSemesterDialogClosed(): void {
    nextSemesterName.value = ""
    nextSemesterClearPoints.value = false
    nextSemesterLoading.value = false
}

/** 提交切换到新学期的请求。 */
async function confirmNextSemester(): Promise<void> {
    if (!ensureCanWrite()) return
    if (!activeClassId.value || nextSemesterLoading.value) {
        return
    }

    const semesterName = nextSemesterName.value.trim()
    if (!semesterName) {
        ElMessage.error("请输入新学期名称")
        return
    }

    nextSemesterLoading.value = true
    try {
        await classManager.nextSemester(activeClassId.value, {
            semester_name: semesterName,
            is_clear_points: nextSemesterClearPoints.value,
        })
        nextSemesterDialogVisible.value = false
        ElMessage.success("已切换至新学期")
        window.setTimeout(() => {
            window.location.reload()
        }, 300)
    } finally {
        nextSemesterLoading.value = false
    }
}

/** 保存当前输入的锁屏密码。 */
async function onSaveLockPassword(): Promise<void> {
    if (savingPwd.value || Object.values(lockPasswordErrors.value).some(Boolean)) return
    const password = newPwd.value.trim()
    savingPwd.value = true
    try {
        if (hasPwd.value && !await cacheStore.verifyLockPassword(oldPwd.value.trim())) {
            oldPasswordError.value = "原密码不正确"
            return
        }
        const saved = await cacheStore.setLockPassword(password)
        if (!saved) {
            ElMessage.error("保存失败")
            return
        }

        newPwd.value = ""
        confirmPwd.value = ""
        oldPwd.value = ""
        ElMessage.success("锁屏密码已保存")
    } finally {
        savingPwd.value = false
    }
}

/** 清除当前锁屏密码。 */
async function onClearLockPassword(): Promise<void> {
    if (savingPwd.value) return
    const sourcePassword = oldPwd.value.trim()
    if (!sourcePassword) return
    savingPwd.value = true
    try {
        if (!await cacheStore.verifyLockPassword(sourcePassword)) {
            oldPasswordError.value = "原密码不正确"
            return
        }
        try {
            await confirmDialog("确定清除锁屏密码？", "确认操作", { type: "warning" })
        } catch {
            return
        }
        cacheStore.clearLockPassword()
        oldPwd.value = ""
        newPwd.value = ""
        confirmPwd.value = ""
        ElMessage.success("已清除锁屏密码")
    } finally {
        savingPwd.value = false
    }
}

/** 立即进入锁屏状态。 */
function onLockNow(): void {
    if (!hasPwd.value) {
        ElMessage.error("请先设置锁屏密码")
        return
    }

    cacheStore.lock()
    ElMessage.success("已锁定")
}

/** 提交当前填写的意见反馈。 */
async function onSubmitFeedback(): Promise<void> {
    if (feedbackSubmitting.value || !ensureCanWrite()) return
    const content = feedbackContent.value.trim()
    if (!content) {
        ElMessage.warning("请输入反馈内容")
        return
    }

    feedbackSubmitting.value = true
    try {
        await confirmDialog("确定提交这条反馈吗？", "确认提交", {
            type: "info",
            confirmButtonText: "提交",
            cancelButtonText: "取消",
        })
    } catch {
        feedbackSubmitting.value = false
        return
    }

    try {
        if (!ensureCanWrite()) return
        await submitOpinion({ content })
        feedbackContent.value = ""
        ElMessage.success("反馈已提交，感谢你的建议")
    } finally {
        feedbackSubmitting.value = false
    }
}

/** 保护弹窗打开期间发生到期的业务写操作。 */
function ensureCanWrite(): boolean {
    if (sessionStore.canWrite) return true
    ElMessage.warning(sessionStore.entitlementMessage)
    return false
}

/** 清空当前反馈输入内容。 */
function onClearFeedback(): void {
    feedbackContent.value = ""
}

/** 跳转到指定的工作台页面。 */
function navigateTo(path: string): void {
    void router.push(path)
}

onMounted(() => {
    void loadClassesFromApi()
})

watch(currentClass, () => {
    syncCurrentClassContextToCache()
}, { immediate: true })

watch(
    [isAuthenticated, () => cacheStore.profile?.id, activeClassId, () => cacheStore.dataVersion],
    ([authenticated]) => {
        if (authenticated) {
            void loadClassesFromApi()
            return
        }

        classes.value = []
    }
)
</script>

<style scoped>
.settings-view {
    display: grid;
    gap: 20px;
}

.settings-content,
.settings-flow {
    display: grid;
}
</style>
