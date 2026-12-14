import type { AgentRunToolStep } from '@/types/agent'
import type { AgentSelection } from '@/v3/composables/useAgentPage'

type Access = (path: string) => boolean
type Prompt = { label: string; prompt: string }
type Link = { label: string; to: string }

export function pagePrompts(page: string, selection: AgentSelection | undefined, writable: boolean, allowed: Access) {
    const items: Prompt[] = []
    const { student, task, prize, label } = selection ?? {}
    if (page === '/students/collection-tasks' && allowed(page)) {
        if (task) items.push({ label: label || '查看未交学生', prompt: `作业编号 ${task} 还有谁没交？按小组列出待交学生。` })
        items.push({ label: '跟进作业', prompt: '本学期哪些学生连续两次或更多次未交作业？' })
    } else if (page === '/shop' && allowed(page)) {
        if (prize) items.push({ label: label || '可兑换的学生', prompt: `哪些学生有足够积分兑换奖品编号 ${prize}？` })
        if (student) items.push({ label: '可兑换清单', prompt: `学生编号 ${student} 目前可以兑换哪些有库存的奖品？` })
        items.push({ label: '查看热门奖品', prompt: '本学期哪些奖品兑换数量最多？请排除已撤销的记录。' })
    } else if (page === '/points' && allowed(page)) {
        if (student) items.push({ label: '查看学生积分', prompt: `汇总学生编号 ${student} 本周的课堂加分和扣分，列出主要原因。` })
        items.push({ label: '常用规则', prompt: '本周哪些积分规则使用最多？分别使用了几次？' })
    } else if (page.startsWith('/students') && allowed('/students') && allowed('/points')) {
        if (student) items.push({ label: label ? `看看${label}的表现` : '查看学生表现', prompt: `结合学生编号 ${student} 近 30 天的积分趋势，概括进步和需要鼓励的地方。` })
        if (page === '/students/classroom') {
            items.push({ label: '今天的课堂加分', prompt: '今天哪些同学获得了课堂加分？' })
        } else {
            items.push({ label: '撰写成长评语', prompt: '帮我把下面的评语改得更适合发给家长，保留具体事实。' })
        }
    }
    if (allowed('/dashboard')) {
        items.push({ label: '看今天的课堂', prompt: '今天还有哪些学生没有获得课堂评价？' })
        items.push({ label: '看看班级这一周', prompt: '总结本周班级积分' })
    }
    if (writable && allowed('/points')) items.push({ label: '为学生的进步加分', prompt: '为学生的进步加分' })
    if (allowed('/shop')) items.push({ label: '看看课堂奖励', prompt: '查看可以兑换的奖品' })
    return items.slice(0, 3)
}

// 只从完成的业务工具取对象编号，链接由本地路由生成。
export function assistantLinks(steps: AgentRunToolStep[], allowed: Access) {
    const links = new Map<string, Link>()
    for (const { run_id, data } of steps) {
        if (data.status !== 'completed') continue
        const args = data.arguments
        const id = (value: unknown) => (typeof value === 'number' || typeof value === 'string') &&
            /^[1-9]\d*$/.test(String(value)) && Number.isSafeInteger(Number(value)) ? Number(value) : 0
        const student = id(args?.student_id)
        const task = id(args?.task_id)
        const add = (label: string, to: string) => {
            if (allowed(to.split('?')[0]!)) links.set(run_id, { label, to })
        }
        switch (data.tool) {
            case 'api_get_class_class_id_collection_tasks':
            case 'api_get_class_class_id_collection_summary':
            case 'api_get_class_class_id_collection_tasks_task_id':
                add('查看作业清单', '/students/collection-tasks' + (task ? '?task=' + task : ''))
                break
            case 'api_get_student_student_id_portfolio':
                if (student) add('查看学生详情', '/students?student=' + student)
                break
            case 'api_get_points_rule_apply_list':
                add('查看积分记录', '/points?tab=records' + (student ? '&student=' + student : ''))
                break
            case 'api_get_points_ranking_class':
            case 'api_get_points_ranking_rule':
                add('查看排行榜', '/points?tab=ranking')
                break
            case 'api_get_mall_prizes_list':
                add('查看奖品', '/shop')
                break
            case 'api_get_mall_prizes_records':
                add('查看兑换记录', '/shop?tab=records' + (student ? '&student=' + student : ''))
                break
            case 'api_get_dashboard_activity':
                add('查看班级总览', '/dashboard')
        }
    }
    return links
}
