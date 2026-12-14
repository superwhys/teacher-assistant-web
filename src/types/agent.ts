export interface AgentMessage {
    id: string;
    run_id: string;
    role: "user" | "assistant";
    content: string;
    created_at: string;
}

export interface AgentRun {
    id: string;
    status: "queued" | "running" | "completed" | "failed" | "cancelled";
    error?: string;
    last_event_id: number;
    created_at: string;
    duration_ms?: number;
}

export interface AgentAction {
    id: string;
    run_id: string;
    kind: "points" | "redeem";
    status: "pending" | "succeeded" | "rejected" | "expired";
    title: string;
    description: string;
    details: { label: string; value: string }[];
    rows: { name: string; detail: string; value: string }[];
    result?: { summary: string; [field: string]: unknown };
    expires_at: string;
}

export interface AgentResult {
    run_id: string;
    data: { tool: string; result: unknown };
}

interface AgentToolStatus {
    tool: string;
    status: "running" | "completed" | "failed";
}

// 一次调用的开始、结束事件和服务端历史共用 call_id，step 表示它在该轮中的顺序。
export interface AgentToolStep extends AgentToolStatus {
    call_id: string;
    step: number;
    stage_id?: number;
    stage_title?: string;
    tool_title?: string;
    duration_ms?: number;
    stage_duration_ms?: number; // 从阶段开始到本次调用结束的累计耗时。
    purpose?: string; // 小慢调用前给老师的简短说明。较早的工具记录可能没有这个字段。
    arguments?: Record<string, unknown>;
}

export interface AgentRunToolStep {
    run_id: string;
    data: AgentToolStep;
}

export interface AgentConversation {
    id: string;
    class_id: number;
    semester_id: number;
    messages: AgentMessage[];
    runs: AgentRun[];
    actions: AgentAction[];
    results: AgentResult[];
    tool_steps?: AgentRunToolStep[];
}

export interface AgentConversationSummary {
    id: string;
    title: string;
    created_at: string;
}

export interface AgentConversationList {
    items: AgentConversationSummary[];
    has_more: boolean;
}

interface AgentEventPayloads {
    "message.delta": { text: string };
    "tool.status": AgentToolStep | AgentToolStatus;
    "data.result": AgentResult["data"];
    "action.proposed": AgentAction;
    "run.started": { status: "running" };
    "run.completed": { status: "completed"; duration_ms?: number };
    "run.failed": { message: string };
    "run.cancelled": { status: "cancelled" };
}

export type AgentStreamEvent = {
    [Type in keyof AgentEventPayloads]: {
        type: Type;
        run_id: string;
        event_id: number;
        data: AgentEventPayloads[Type];
    };
}[keyof AgentEventPayloads] | { type: "run.snapshot"; data: AgentRun };
