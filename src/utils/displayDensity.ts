import { ref, watchEffect } from 'vue'

export const density = ref<'comfortable' | 'compact'>('comfortable')
const storageKey = 'ta:appearance'

export function setupDisplayDensity() {
    try {
        const prefs = JSON.parse(localStorage.getItem(storageKey) ?? '{}')
        density.value = prefs?.density === 'compact' ? 'compact' : 'comfortable'
    } catch {
        density.value = 'comfortable'
    }
    return watchEffect(() => {
        document.documentElement.dataset.density = density.value
        try {
            localStorage.setItem(storageKey, JSON.stringify({ density: density.value }))
        } catch { /* 禁用存储时仍在当前页面生效。 */ }
    })
}
