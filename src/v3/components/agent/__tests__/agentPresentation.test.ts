import { describe, expect, it } from "vitest";
import type { AgentAction, AgentConversation, AgentRun } from "@/types/agent";
import { formatDuration, toChatMessages } from "../agentPresentation";

function conversation(fields: Partial<AgentConversation> = {}): AgentConversation {
    return {
        id: "conversation", class_id: 7, semester_id: 9,
        messages: [], runs: [], actions: [], results: [], ...fields,
    };
}

function run(id: string, status: AgentRun["status"], createdAt = "2026-11-03T10:00:00+08:00"): AgentRun {
    return { id, status, created_at: createdAt, last_event_id: 1 };
}

function action(status: AgentAction["status"]): AgentAction {
    return {
        id: "action", run_id: "run", kind: "points", status,
        title: "确认添加学生积分", description: "确认后才会写入",
        details: [{ label: "积分规则", value: "作业完成 · 每人 +3 分" }],
        rows: [{ name: "林小满", detail: "作业完成", value: "+3 分" }],
        expires_at: "2026-11-03T10:15:00+08:00",
    };
}

describe("agent conversation presentation", () => {
    it("attaches the completed run duration only to its final assistant message", () => {
        const messages = toChatMessages(conversation({
            runs: [{ ...run("run", "completed"), duration_ms: 12340 }],
            messages: [
                { id: "user", run_id: "run", role: "user", content: "查询班级", created_at: "2026-11-03T10:00:00+08:00" },
                { id: "first", run_id: "run", role: "assistant", content: "正在查询", created_at: "2026-11-03T10:00:01+08:00" },
                { id: "final", run_id: "run", role: "assistant", content: "查询完成", created_at: "2026-11-03T10:00:12+08:00" },
            ],
        }));
        expect(messages.map((message) => [message.id, message.durationMs])).toEqual([
            ["user", undefined], ["first", undefined], ["final", 12340],
        ]);
    });

    it.each(["query", "action"])("keeps the duration on a completed %s result without an assistant text", (kind) => {
        const messages = toChatMessages(conversation({
            runs: [{ ...run("run", "completed"), duration_ms: 0 }],
            results: kind === "query" ? [{ run_id: "run", data: { tool: "list_prizes", result: [] } }] : [],
            actions: kind === "action" ? [action("pending")] : [],
        }));
        expect(messages[0]?.id).toBe("result:run");
        expect(messages[0]?.durationMs).toBe(0);
    });

    it.each(["queued", "running", "failed", "cancelled"] as const)("hides duration for a %s run", (status) => {
        const messages = toChatMessages(conversation({
            runs: [{ ...run("run", status), duration_ms: 12000 }],
            messages: [{ id: "assistant", run_id: "run", role: "assistant", content: "回复内容",
                created_at: "2026-11-03T10:00:00+08:00" }],
        }));
        expect(messages[0]?.durationMs).toBeUndefined();
    });

    it.each([undefined, -1, NaN, Infinity])("hides missing or invalid duration (%s)", (duration) => {
        const messages = toChatMessages(conversation({
            runs: [{ ...run("run", "completed"), duration_ms: duration }],
            messages: [{ id: "assistant", run_id: "run", role: "assistant", content: "回复内容",
                created_at: "2026-11-03T10:00:00+08:00" }],
        }));
        expect(messages[0]?.durationMs).toBeUndefined();
    });

    it("does not invent an assistant reply while a user message is only queued", () => {
        const messages = toChatMessages(conversation({
            runs: [run("run", "queued")],
            messages: [{ id: "user", run_id: "run", role: "user", content: "查询班级", created_at: "2026-11-03T10:00:00+08:00" }],
        }));
        expect(messages.map((message) => message.id)).toEqual(["user"]);
    });

    it("attaches tool results to the matching run while preserving user and assistant order", () => {
        const messages = toChatMessages(conversation({
            runs: [run("new", "running", "2026-11-03T11:00:00+08:00"), run("old", "completed")],
            messages: [
                { id: "u1", run_id: "old", role: "user", content: "查询分组", created_at: "2026-11-03T10:00:00+08:00" },
                { id: "a1", run_id: "old", role: "assistant", content: "这是查询结果", created_at: "2026-11-03T10:01:00+08:00" },
                { id: "u2", run_id: "new", role: "user", content: "查询奖品", created_at: "2026-11-03T11:00:00+08:00" },
            ],
            results: [
                { run_id: "old", data: { tool: "list_student_groups", result: [{ id: 20, name: "阅读组" }] } },
                { run_id: "new", data: { tool: "list_prizes", result: [{ id: 4, name: "笔记本", points: 40, stock: 12 }] } },
            ],
        }));
        expect(messages.map((message) => message.id)).toEqual(["u1", "a1", "u2", "result:new"]);
        expect(messages[1]?.toolCalls[0]?.text).toBe("list_student_groups");
        expect(messages[3]?.toolCalls[0]?.text).toBe("list_prizes");
        expect(messages[3]?.text).toBe("");
        expect(messages[3]?.complete).toBe(false);
    });

    it("keeps short failure and interruption indicators on the same lines as the tools", () => {
        const messages = toChatMessages(conversation({
            runs: [run("run", "cancelled")],
            tool_steps: [
                { run_id: "run", data: { call_id: "first", step: 1, tool: "search_api", status: "failed" } },
                { run_id: "run", data: { call_id: "second", step: 2, tool: "prepare_points_action", status: "running",
                    arguments: { student_ids: [1, 2], rule_id: 3 } } },
            ],
        }));
        expect(messages[0]?.toolCalls.map(call => call.text)).toEqual([
            "search_api （失败）", "prepare_points_action student_ids:[1,2] rule_id:3 （已中断）",
        ]);
    });

    it("keeps the current action status and actual server success summary without fabricating a reply", () => {
        const succeeded = { ...action("succeeded"), result: { summary: "已为林小满加 3 分", wallets: [] } };
        const snapshot = conversation({ runs: [run("run", "completed")], actions: [succeeded] });
        const before = structuredClone(snapshot);
        const messages = toChatMessages(snapshot);
        expect(messages[0]?.id).toBe("result:run");
        expect(messages[0]?.text).toBe("");
        expect(messages[0]?.actions[0]?.status).toBe("succeeded");
        expect(messages[0]?.actions[0]?.result?.summary).toBe("已为林小满加 3 分");
        expect(snapshot).toEqual(before);
        expect(toChatMessages(conversation({ actions: [action("expired")] }))[0]?.actions[0]?.status).toBe("expired");
    });

    it("shows a failed run error even if no assistant message was persisted", () => {
        const messages = toChatMessages(conversation({ runs: [{ ...run("failed", "failed"), error: "回复超时，请重试" }] }));
        expect(messages[0]?.error).toBe("回复超时，请重试");
        expect(messages[0]?.text).toBe("");
        expect(messages[0]?.complete).toBe(true);
        expect(toChatMessages(null)).toEqual([]);
    });
});

describe("agent duration presentation", () => {
    it.each([
        { duration: 300, expected: "<1 秒" },
        { duration: 12000, expected: "12 秒" },
        { duration: 12340, expected: "12.3 秒" },
        { duration: 60000, expected: "1 分" },
        { duration: 68900, expected: "1 分 8 秒" },
    ])("formats $duration ms as $expected", ({ duration, expected }) => {
        expect(formatDuration(duration)).toBe(expected);
    });
});
