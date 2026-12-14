/**
 * 日期时间工具函数：提供中文日期与 HH:mm 时间格式化
 */

export function formatTimeHHmm(date: Date): string {
    const twoDigits = (n: number) => n.toString().padStart(2, '0')
    const hours = twoDigits(date.getHours())
    const minutes = twoDigits(date.getMinutes())
    return `${hours}:${minutes}`
}

export function formatChineseDateWithWeek(date: Date): string {
    const year = date.getFullYear()
    const month = date.getMonth() + 1
    const day = date.getDate()
    const weekNames = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
    const week = weekNames[date.getDay()]
    return `${year}年${month}月${day}日${week}`
}

const BEIJING_OFFSET = 8 * 60 * 60 * 1000

export function formatChineseDateTime(date: Date): string {
    if (!Number.isFinite(date.getTime())) return ''
    return new Date(date.getTime() + BEIJING_OFFSET).toISOString().slice(0, 19).replace('T', ' ')
}

// 课表周以北京时间周一零点起算，使用 UTC 日期运算避开设备时区和夏令时。
export function getStartOfWeek(date: Date): Date {
    const d = new Date(date.getTime() + BEIJING_OFFSET)
    d.setUTCHours(0, 0, 0, 0)
    d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7)
    return new Date(d.getTime() - BEIJING_OFFSET)
}

export function getStartOfMonth(date: Date): Date {
    const d = new Date(date.getTime() + BEIJING_OFFSET)
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - BEIJING_OFFSET)
}
