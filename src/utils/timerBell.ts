import { ref } from 'vue'

const key = 'teacher-assistant:timer-bell'
export const bellEnabled = ref(false)
try { bellEnabled.value = localStorage.getItem(key) === '1' } catch { /* 仅当前页面 */ }
let context: AudioContext | undefined

// 声音只在用户主动打开开关或开始计时时解锁。
export function prepareBell() {
    if (!bellEnabled.value || typeof AudioContext === 'undefined') return
    try {
        context ??= new AudioContext()
        if (context.state === 'suspended') void context.resume().catch(() => {})
    } catch { /* 受限浏览器保留视觉提醒。 */ }
}

export function ringBell() {
    if (!bellEnabled.value || !context || context.state !== 'running') return
    const audio = context
    for (const [index, frequency] of [659.25, 880].entries()) {
        const oscillator = audio.createOscillator()
        const gain = audio.createGain()
        const time = audio.currentTime + index * 0.18
        oscillator.frequency.setValueAtTime(frequency, time)
        gain.gain.setValueAtTime(0.001, time)
        gain.gain.exponentialRampToValueAtTime(0.12, time + 0.02)
        gain.gain.exponentialRampToValueAtTime(0.001, time + 0.45)
        oscillator.connect(gain).connect(audio.destination)
        oscillator.start(time)
        oscillator.stop(time + 0.46)
    }
}

export function toggleBell() {
    bellEnabled.value = !bellEnabled.value
    try { localStorage.setItem(key, bellEnabled.value ? '1' : '0') } catch { /* 网页仍可播放 */ }
    prepareBell()
    ringBell()
}
