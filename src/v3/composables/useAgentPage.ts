import { inject, watch, type InjectionKey, type ShallowRef } from 'vue'

export type AgentSelection = {
    student?: number
    task?: number
    prize?: number
    semester?: number
    label?: string
}

export const agentSelectionKey: InjectionKey<ShallowRef<AgentSelection | undefined>> = Symbol('agent-selection')
export const agentDraftKey: InjectionKey<() => ((draft: string) => boolean) | undefined> = Symbol('agent-draft')

// 只在当前视图挂载期间共享选中的对象，不持久化学生、作业或评语。
export function useAgentPage(selection: () => AgentSelection | undefined) {
    const current = inject(agentSelectionKey, null)
    if (!current) return
    watch(selection, (value, _, onCleanup) => {
        current.value = value
        onCleanup(() => {
            if (current.value === value) current.value = undefined
        })
    }, { immediate: true })
}
