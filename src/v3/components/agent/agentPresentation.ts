import type { AgentAction, AgentConversation, AgentRun, AgentToolStep } from "@/types/agent";

export interface AgentChatMessage {
    id: string;
    runId: string;
    role: "user" | "assistant";
    text: string;
    complete: boolean;
    toolCalls: { id: string; text: string; purpose?: string }[];
    actions: AgentAction[];
    error?: string;
    durationMs?: number;
}

// 每次实际调用占一行，只展示名称与简短参数。换行和长参数会压缩，避免盖住老师要看的回答。
function toolCallText(step: AgentToolStep, run?: AgentRun): string {
    const parts = [step.tool];
    for (const [key, value] of Object.entries(step.arguments ?? {})) {
        const text = (typeof value === "string" ? value : JSON.stringify(value)).replace(/\s+/g, " ");
        parts.push(`${key}:${text.length > 48 ? text.slice(0, 47) + "…" : text}`);
    }
    if (step.status === "failed") parts.push("（失败）");
    // 取消或异常终止的运行可能只持久化了开始事件，无法确定工具已成功。
    else if (step.status === "running" && (run?.status === "cancelled" || run?.status === "failed")) parts.push("（已中断）");
    else if (step.status === "running" && run?.status === "completed") parts.push("（未记录完成状态）");
    return parts.join(" ");
}

function complete(run: AgentRun | undefined): boolean {
    return !run || (run.status !== "queued" && run.status !== "running");
}

export function formatDuration(durationMs: number): string {
    if (durationMs < 1000) return "<1 秒";
    if (durationMs < 60000) return `${Math.floor(durationMs / 100) / 10} 秒`;
    const totalSeconds = Math.floor(durationMs / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return seconds ? `${minutes} 分 ${seconds} 秒` : `${minutes} 分`;
}

export function toChatMessages(conversation: AgentConversation | null): AgentChatMessage[] {
    if (!conversation) return [];
    const runs = new Map(conversation.runs.map((run) => [run.id, run]));
    const groups = new Map<string, { runId: string; createdAt: string; messages: AgentChatMessage[]; order: number }>();
    function group(runId: string, createdAt = "") {
        let entry = groups.get(runId);
        if (!entry) {
            entry = { runId, createdAt: runs.get(runId)?.created_at ?? createdAt, messages: [], order: groups.size };
            groups.set(runId, entry);
        }
        return entry;
    }
    for (const message of conversation.messages) {
        group(message.run_id, message.created_at).messages.push({
            id: message.id, runId: message.run_id, role: message.role, text: message.content,
            complete: message.role === "user" || complete(runs.get(message.run_id)), toolCalls: [], actions: [],
        });
    }
    for (const run of conversation.runs) group(run.id, run.created_at);
    for (const result of conversation.results) group(result.run_id);
    for (const action of conversation.actions) group(action.run_id);
    for (const step of conversation.tool_steps ?? []) group(step.run_id);

    const ordered = [...groups.values()].sort((left, right) => {
        const difference = Date.parse(left.createdAt) - Date.parse(right.createdAt);
        return Number.isFinite(difference) && difference !== 0 ? difference : left.order - right.order;
    });
    for (const entry of ordered) {
        const run = runs.get(entry.runId);
        const steps = (conversation.tool_steps ?? []).filter(item => item.run_id === entry.runId)
            .sort((left, right) => left.data.step - right.data.step);
        // 旧版会话只在结果卡片里留有工具名，无法恢复当时的参数。
        const toolCalls = steps.length
            ? steps.map(({ data }) => ({ id: data.call_id, text: toolCallText(data, run), purpose: data.purpose }))
            : conversation.results.filter(item => item.run_id === entry.runId)
                .map(({ data }, index) => ({ id: `legacy:${index}`, text: data.tool }));
        const actions = conversation.actions.filter((action) => action.run_id === entry.runId);
        let assistant: AgentChatMessage | undefined;
        for (const message of entry.messages) {
            if (message.role === "assistant") assistant = message;
        }
        if (!assistant) {
            if (!toolCalls.length && !actions.length && run?.status !== "failed") continue;
            assistant = {
                id: `result:${entry.runId}`, runId: entry.runId, role: "assistant", text: "",
                complete: complete(run), toolCalls: [], actions: [],
            };
            entry.messages.push(assistant);
        }
        assistant.toolCalls = toolCalls;
        assistant.actions = actions;
        if (run?.status === "completed" && typeof run.duration_ms === "number" && Number.isFinite(run.duration_ms) && run.duration_ms >= 0) {
            assistant.durationMs = run.duration_ms;
        }
        if (run?.status === "failed") assistant.error = run.error || "本次回复未完成，请重试。";
    }
    return ordered.flatMap((entry) => entry.messages);
}
