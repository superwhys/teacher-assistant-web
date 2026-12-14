import type { AgentAction, AgentConversation, AgentRun, AgentToolStep } from "@/types/agent";

export interface AgentToolCall {
    id: string;
    title: string;
    purpose?: string;
    filters: string;
    text: string;
    status: AgentToolStep["status"] | "interrupted" | "unknown";
    durationMs?: number;
}

export interface AgentToolStage {
    id: string;
    title: string;
    durationMs?: number;
    calls: AgentToolCall[];
}

export interface AgentChatMessage {
    id: string;
    runId: string;
    role: "user" | "assistant";
    text: string;
    complete: boolean;
    toolStages: AgentToolStage[];
    actions: AgentAction[];
    error?: string;
    durationMs?: number;
}

const fallbackTitles = new Map([
    ["query_points_summary", "积分汇总"], ["query_points_records", "积分明细"],
    ["list_students", "学生名单"], ["api_get_student_list", "学生名单"],
    ["search_api", "查找工具"], ["prepare_points_action", "加分预览"], ["prepare_redemption_action", "兑换预览"],
]);

function toolTitle(tool: string, title?: string, view?: unknown): string {
    if (tool === "api_get_points_rule_apply_list" && (!title || title === "积分流水")) {
        if (view === "summary") return "积分汇总";
        if (view === "list") return "积分明细";
        return "积分流水";
    }
    return title || fallbackTitles.get(tool) || "工具调用";
}

const periodNames = new Map([
    ["today", "今天"], ["recent", "近 7 天"], ["week", "本周"], ["previous_week", "上周"],
    ["month", "本月"], ["lesson", "最近一节课"], ["weekly", "本周"], ["monthly", "本月"], ["all", "本学期"],
    ["semester", "所选学期"],
]);
const shortDate = new Intl.DateTimeFormat("zh-CN", { timeZone: "Asia/Shanghai", month: "long", day: "numeric" });

// 只把老师能直接理解的筛选项放到摘要里，内部编号保留在调用详情中。
function toolFilters(args: AgentToolStep["arguments"]): string {
    if (!args) return "";
    const parts: string[] = [];
    const period = periodNames.get(String(args.period ?? args.time_range));
    if (period) parts.push(period);
    if (typeof args.from === "string" && typeof args.to === "string") {
        const from = Date.parse(args.from);
        const to = Date.parse(args.to);
        if (Number.isFinite(from) && Number.isFinite(to)) {
            const start = shortDate.format(from);
            const end = shortDate.format(to);
            parts.push(start === end ? start : `${start} 至 ${end}`);
        }
    }
    if (typeof args.name === "string" && args.name) parts.push(`姓名含${args.name}`);
    if (typeof args.query === "string" && args.query) parts.push(args.query);
    if (args.source === 1) parts.push("积分商城");
    if (args.source === 2) parts.push("规则评分");
    if (args.source === 3) parts.push("导入");
    if (args.type === 1 || args.type === 2) parts.push(args.type === 1 ? "加分" : "扣分");
    if (!parts.length) {
        if (args.class_id) parts.push("当前班级");
        if (args.semester_id) parts.push("所选学期");
    }
    return parts.join(" · ");
}

function toolCallText(step: AgentToolStep): string {
    const parts = [step.tool];
    for (const [key, value] of Object.entries(step.arguments ?? {})) {
        const text = (typeof value === "string" ? value : JSON.stringify(value)).replace(/\s+/g, " ");
        parts.push(`${key}:${text.length > 48 ? text.slice(0, 47) + "…" : text}`);
    }
    return parts.join(" ");
}

function callStatus(step: AgentToolStep, run?: AgentRun): AgentToolCall["status"] {
    if (step.status !== "running") return step.status;
    if (run?.status === "cancelled" || run?.status === "failed") return "interrupted";
    return complete(run) ? "unknown" : "running";
}

function recordedDuration(value?: number): number | undefined {
    return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
}

function toolStagesForRun(conversation: AgentConversation, runId: string, run?: AgentRun): AgentToolStage[] {
    const steps = (conversation.tool_steps ?? []).filter(item => item.run_id === runId)
        .sort((left, right) => left.data.step - right.data.step);
    if (!steps.length) {
        // 最早的会话只记录了结果卡片的工具名，无法还原当时的参数与完成状态。
        const calls = conversation.results.filter(item => item.run_id === runId).map(({ data }, index): AgentToolCall => ({
            id: `legacy:${index}`, title: toolTitle(data.tool), text: data.tool, filters: "", status: "unknown",
        }));
        return calls.length ? [{ id: "legacy", title: "调用过程", calls }] : [];
    }
    const stages = new Map<string, AgentToolStage>();
    for (const { data } of steps) {
        const id = String(data.stage_id ?? "legacy");
        let stage = stages.get(id);
        if (!stage) {
            stage = { id, title: data.stage_title || "调用过程", calls: [] };
            stages.set(id, stage);
        }
        // 阶段耗时已包含之前的调用和间隔，按步骤顺序取最后一条，不能相加。
        stage.durationMs = recordedDuration(data.stage_duration_ms);
        stage.calls.push({
            id: data.call_id, title: toolTitle(data.tool, data.tool_title, data.arguments?.view),
            purpose: data.purpose, filters: toolFilters(data.arguments), text: toolCallText(data),
            status: callStatus(data, run), durationMs: recordedDuration(data.duration_ms),
        });
    }
    return [...stages.values()];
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
            complete: message.role === "user" || complete(runs.get(message.run_id)), toolStages: [], actions: [],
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
        const toolStages = toolStagesForRun(conversation, entry.runId, run);
        const actions = conversation.actions.filter((action) => action.run_id === entry.runId);
        let assistant: AgentChatMessage | undefined;
        for (const message of entry.messages) {
            if (message.role === "assistant") assistant = message;
        }
        if (!assistant) {
            if (!toolStages.length && !actions.length && run?.status !== "failed") continue;
            assistant = {
                id: `result:${entry.runId}`, runId: entry.runId, role: "assistant", text: "",
                complete: complete(run), toolStages: [], actions: [],
            };
            entry.messages.push(assistant);
        }
        assistant.toolStages = toolStages;
        assistant.actions = actions;
        if (run?.status === "completed") assistant.durationMs = recordedDuration(run.duration_ms);
        if (run?.status === "failed") assistant.error = run.error || "本次回复未完成，请重试。";
    }
    return ordered.flatMap((entry) => entry.messages);
}
