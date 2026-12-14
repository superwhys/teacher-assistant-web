import { describe, it, expect, vi, afterEach } from 'vitest'
import { nextTick } from 'vue'
import { density, setupDisplayDensity } from '../displayDensity'
import { requestId } from '../requestId'

afterEach(() => vi.unstubAllGlobals())

describe('工作台密度', () => {
    it('首次打开使用舒适显示，只读写密度设置', async () => {
        const root = { dataset: {} }
        vi.stubGlobal('document', { documentElement: root })
        vi.stubGlobal('localStorage', { getItem: () => '{"oldSetting":true,"density":"bad"}', setItem: vi.fn() })
        const stop = setupDisplayDensity()
        expect(root.dataset).toEqual({ density: 'comfortable' })
        expect(localStorage.setItem).toHaveBeenCalledWith('ta:appearance', '{"density":"comfortable"}')
        density.value = 'compact'
        await nextTick()
        expect(root.dataset).toEqual({ density: 'compact' })
        expect(localStorage.setItem).toHaveBeenLastCalledWith('ta:appearance', '{"density":"compact"}')
        stop()
    })

    it('禁用本地存储时仍可调整当前页面', async () => {
        const root = { dataset: {} }
        vi.stubGlobal('document', { documentElement: root })
        vi.stubGlobal('localStorage', { getItem() { throw Error() }, setItem() { throw Error() } })
        const stop = setupDisplayDensity()
        expect(density.value).toBe('comfortable')
        density.value = 'compact'
        await nextTick()
        expect(root.dataset).toEqual({ density: 'compact' })
        stop()
    })
})

it('教室局域网缺少 randomUUID 时仍用随机字节构造 UUID v4', () => {
    vi.stubGlobal('crypto', { getRandomValues: (b: Uint8Array) => b.fill(255) })
    expect(requestId()).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff')
})
