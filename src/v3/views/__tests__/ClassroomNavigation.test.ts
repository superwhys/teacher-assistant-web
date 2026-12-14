import { describe, expect, it, vi } from 'vitest'
import { createSSRApp } from 'vue'
import { renderToString } from 'vue/server-renderer'
import ToolsStandalonePageFrame from '@/v3/components/tools/ToolsStandalonePageFrame.vue'
import ClassroomView from '../ClassroomView.vue'

const history = vi.hoisted(() => ({ state: { back: null as string | null } }))
vi.mock('vue-router', () => ({
    RouterLink: { template: '<a><slot /></a>' },
    useRouter: () => ({ options: { history } }),
    useRoute: () => ({ path: '/students/classroom', query: {} }),
}))
vi.mock('@/stores/cacheStore', () => ({ useCacheStore: () => ({
    getActiveClassId: () => null, getActiveSemesterId: () => null,
}) }))
vi.mock('@/stores/sessionStore', () => ({ useSessionStore: () => ({
    sidebar: [
        { route_key: 'students', name: '学生管理' },
        { route_key: 'dashboard', name: '教学工作台' },
        { route_key: 'points', name: '积分中心' },
    ],
    canAccess: (path: string) => ['/students', '/dashboard', '/points', '/students/classroom'].includes(path.split('?')[0]!),
}) }))
vi.mock('@/managers/student', () => ({ studentManager: {} }))
vi.mock('@/api/points', () => ({ pointsApi: {} }))
vi.mock('@/api/classroom', () => ({ classroomApi: {} }))
vi.mock('@/v3/components/AppDialogShell.vue', () => ({ default: { render: () => null } }))

describe('课堂模式的返回入口', () => {
    it.each([
        ['/students?student=3', '学生管理'],
        ['/dashboard', '教学工作台'],
        ['/points?tab=ranking', '积分中心'],
        [null, '学生管理'],
        ['/auth', '学生管理'],
        ['/students/classroom?mode=pk', '学生管理'],
    ])('从 %s 打开课堂，即使名册不可用也可以返回%s', async (back, label) => {
        history.state.back = back
        const app = createSSRApp(ClassroomView)
        app.component('RouterLink', { render: () => null })
        expect(await renderToString(app)).toContain('返回' + label)
    })

    it.each([
        ['/students/classroom?mode=seats', '返回课堂模式'],
        ['/tools', '返回工具列表'],
        [null, '返回工具列表'],
    ])('从 %s 打开点名，显示%s', async (back, label) => {
        history.state.back = back
        expect(await renderToString(createSSRApp(ToolsStandalonePageFrame))).toContain(label)
    })
})
