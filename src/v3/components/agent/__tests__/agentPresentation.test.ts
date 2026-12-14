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
        expect(messages[1]?.toolStages[0]?.calls[0]?.text).toBe("list_student_groups");
        expect(messages[3]?.toolStages[0]?.calls[0]?.text).toBe("list_prizes");
        expect(messages[3]?.text).toBe("");
        expect(messages[3]?.complete).toBe(false);
    });

    it("groups sorted steps by stage within each run, retaining the latest elapsed time and safe details", () => {
        const stage = { stage_id: 1, stage_title: "核对班级积分", tool: "api_get_points_rule_apply_list" };
        const snapshot = conversation({
            runs: [run("old", "completed"), run("new", "running", "2026-11-03T11:00:00+08:00")],
            tool_steps: [
                { run_id: "old", data: { ...stage, call_id: "b", step: 2, status: "completed", duration_ms: 450,
                    stage_duration_ms: 2200, arguments: { view: "list", name: "李明", student_id: 456 } } },
                { run_id: "new", data: { ...stage, call_id: "d", step: 1, status: "running", tool_title: "课堂评价" } },
                { run_id: "old", data: { ...stage, call_id: "c", step: 3, stage_id: 2, tool: "api_get_student_list",
                    status: "completed", tool_title: "学生名单", stage_duration_ms: 0 } },
                { run_id: "old", data: { ...stage, call_id: "a", step: 1, status: "completed", duration_ms: 0,
                    stage_duration_ms: 1000, purpose: "查本周积分。", tool_title: "积分流水",
                    arguments: { class_id: 7, semester_id: 9, from: "2026-11-02T00:00:00+08:00",
                        to: "2026-11-03T23:59:59+08:00", view: "summary" } } },
            ],
            results: [{ run_id: "old", data: { tool: "list_students", result: "原始结果" } }],
        });
        const before = structuredClone(snapshot);
        const [old, current] = toChatMessages(snapshot);
        expect(old?.toolStages).toMatchObject([
            { id: "1", title: "核对班级积分", durationMs: 2200, calls: [
                { id: "a", status: "completed", title: "积分汇总", durationMs: 0, purpose: "查本周积分。",
                    filters: "11月2日 至 11月3日" },
                { id: "b", status: "completed", title: "积分明细", durationMs: 450,
                    filters: "姓名含李明", text: "api_get_points_rule_apply_list view:list name:李明 student_id:456" },
            ] },
            { id: "2", title: "核对班级积分", durationMs: 0, calls: [{ id: "c", title: "学生名单" }] },
        ]);
        expect(current?.toolStages).toMatchObject([{ id: "1", calls: [{ id: "d", status: "running", title: "课堂评价" }] }]);
        expect(current?.toolStages[0]?.durationMs).toBeUndefined();
        expect(JSON.stringify(old)).not.toContain("原始结果");
        expect(snapshot).toEqual(before);
    });

    it("displays semester summaries and the multi-topic lookup in the tool timeline", () => {
        const [reply] = toChatMessages(conversation({
            runs: [run("run", "completed")],
            tool_steps: [
                { run_id: "run", data: { call_id: "a", step: 1, stage_id: 1, tool: "search_api",
                    status: "completed", arguments: { query: "积分流水、班级作业完成率与连续待交、兑换记录" } } },
                { run_id: "run", data: { call_id: "b", step: 2, stage_id: 1, tool: "api_get_points_rule_apply_list",
                    status: "completed", arguments: { period: "semester", view: "summary", source: 2 } } },
                { run_id: "run", data: { call_id: "c", step: 3, stage_id: 1, tool: "api_get_mall_prizes_records",
                    status: "completed", tool_title: "兑换汇总", arguments: { view: "summary", class_id: 3 } } },
            ],
        }));
        expect(reply?.toolStages[0]?.calls.map(call => [call.title, call.filters])).toEqual([
            ["查找工具", "积分流水、班级作业完成率与连续待交、兑换记录"],
            ["积分汇总", "所选学期 · 规则评分"],
            ["兑换汇总", "当前班级"],
        ]);
    });

    it("translates legacy tool names without inventing success, purpose, arguments or timing", () => {
        const [message] = toChatMessages(conversation({
            runs: [run("run", "completed")],
            results: ["query_points_summary", "query_points_records", "list_students"].map(tool =>
                ({ run_id: "run", data: { tool, result: "原始结果" } })),
        }));
        expect(message?.toolStages).toHaveLength(1);
        const stage = message?.toolStages[0];
        expect(stage?.title).toBe("调用过程");
        expect(stage?.durationMs).toBeUndefined();
        expect(stage?.calls.map(call => call.title)).toEqual(["积分汇总", "积分明细", "学生名单"]);
        for (const call of stage!.calls) {
            expect(call.status).toBe("unknown");
            expect(call.filters).toBe("");
            expect(call.purpose).toBeUndefined();
            expect(call.durationMs).toBeUndefined();
        }
        expect(JSON.stringify(message)).not.toContain("原始结果");
    });

    it("omits invalid snapshot timings and keeps a running stage free of its previous elapsed time", () => {
        const [message] = toChatMessages(conversation({
            runs: [run("run", "running")],
            tool_steps: [
                { run_id: "run", data: { call_id: "a", step: 1, stage_id: 1, tool: "search_api", status: "completed",
                    duration_ms: -5, stage_duration_ms: 100, arguments: { query: "班级周报" } } },
                { run_id: "run", data: { call_id: "b", step: 2, stage_id: 1, tool: "api_get_dashboard_activity",
                    status: "running", arguments: { period: "previous_week" } } },
                { run_id: "run", data: { call_id: "c", step: 3, stage_id: 2, tool: "api_get_points_rule_apply_list",
                    status: "failed", stage_duration_ms: -1, arguments: { type: 2, from: "无效", to: "无效" } } },
            ],
        }));
        expect(message?.toolStages.map(stage => stage.durationMs)).toEqual([undefined, undefined]);
        expect(message?.toolStages[0]?.calls[0]?.durationMs).toBeUndefined();
        expect(message?.toolStages.flatMap(stage => stage.calls.map(call => call.filters))).toEqual(["班级周报", "上周", "扣分"]);
    });

    it("keeps failed, interrupted and unknown states separate from tool details", () => {
        const messages = toChatMessages(conversation({
            runs: [run("run", "cancelled"), run("done", "completed")],
            tool_steps: [
                { run_id: "run", data: { call_id: "first", step: 1, tool: "search_api", status: "failed" } },
                { run_id: "run", data: { call_id: "second", step: 2, tool: "prepare_points_action", status: "running",
                    arguments: { student_ids: [1, 2], rule_id: 3 } } },
                { run_id: "done", data: { call_id: "lost", step: 1, tool: "search_api", status: "running" } },
            ],
        }));
        expect(messages[0]?.toolStages[0]?.calls).toMatchObject([
            { text: "search_api", status: "failed" },
            { text: "prepare_points_action student_ids:[1,2] rule_id:3", status: "interrupted" },
        ]);
        expect(messages[1]?.toolStages[0]?.calls[0]?.status).toBe("unknown");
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
