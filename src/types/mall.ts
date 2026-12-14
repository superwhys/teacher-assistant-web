/**
 * Mall 组接口类型定义（来自 swagger）
 */

export type Prize = {
    category?: string
    image_url?: string
    is_voucher?: boolean
    description?: string
    icon?: string
    id?: number
    name?: string
    points?: number
    stock?: number
}

export type PrizeRecord = {
    used_at?: string
    is_voucher?: boolean
    count?: number
    created_at?: string | number
    description?: string
    id?: number
    points?: number
    prize_id?: number
    student_id?: number
    student_name?: string
}

export type CreatePrizeReq = {
    category?: string
    image_url?: string
    is_voucher?: boolean
    description?: string
    icon?: string
    name?: string
    points?: number
    stock?: number
}

export type UpdatePrizeReq = {
    expected_stock?: number
    category?: string
    image_url?: string
    is_voucher?: boolean
    description?: string
    icon?: string
    id?: number
    name?: string
    points?: number
    stock?: number
}

export type ExchangePrizeReq = {
    client_request_id?: string
    expected_points?: number
    semester_id?: number
    class_id?: number
    count?: number
    prize_id?: number
    student_id?: number
}

export type UndoExchangePrizeReq = {
    order_id?: number
}

export type PaginatedPrizeResp = {
    items?: Prize[]
    total?: number
}

export type PaginatedPrizeRecordResp = {
    prize_counts?: Record<number, number>
    items?: PrizeRecord[]
    total?: number
}

export type ListPrizeRecordsQuery = {
    include_counts?: number
    class_id?: number
    limit?: number
    offset?: number
    student_id?: number
}
