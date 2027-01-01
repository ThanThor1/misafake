export type LoaiPhieu = 'PT' | 'PC' | 'NTTK' | 'UNC'
export type LyDo =
  | 'collect_invoice' | 'customer_advance' | 'other_in' | 'withdraw'
  | 'pay_invoice' | 'supplier_advance' | 'expense' | 'other_out' | 'deposit'
export type Kenh = 'cash' | 'bank'
export type LoaiHoaDon = 'sale' | 'purchase'
export type HinhThucTT = 'credit' | 'cash' | 'bank'
export type Ben = 'receivable' | 'payable'
export type LoaiKhoanNo = 'invoice' | 'opening' | 'voucher'

export interface Partner {
  id: string; code: string; name: string; is_customer: boolean; is_supplier: boolean; tax_code: string; address: string
  phone: string; email: string; contact_person: string; note: string; is_active: boolean; created_at: string; updated_at: string
}
/** Kèm số dư công nợ hiện tại (dương = còn nợ, âm = ứng trước) */
export interface PartnerRow extends Partner { receivable: number; payable: number }

export interface Account { code: string; name: string; parent_code: string | null; is_active: boolean }

export interface Settings {
  id: 1; company_name: string; tax_code: string; address: string; phone: string; email: string; representative: string; accountant: string
  start_date: string; lock_date: string | null; cash_vat_threshold: number; default_due_days: number; due_soon_days: number
  acc_cash: string; acc_bank: string; acc_receivable: string; acc_payable: string; acc_revenue: string; acc_vat_out: string
  acc_purchase: string; acc_vat_in: string; acc_expense: string; acc_other_in: string; acc_other_out: string
}

export interface OpeningBalance { id: string; account_code: string; partner_id: string | null; debit: number; credit: number; due_date: string | null }

export interface CashRow {
  kind: 'voucher' | 'invoice'; id: string; doc_type: LoaiPhieu | 'BH' | 'MH'; doc_no: string; posting_date: string; doc_date: string
  description: string; reason: LyDo | 'sale_paid' | 'purchase_paid'; partner_id: string | null; partner_name: string; person_name: string
  contra: string | null; amount_in: number; amount_out: number; balance: number; stt: number
}
export interface CashBook {
  opening: number; total_in: number; total_out: number; closing: number
  first_negative: { posting_date: string; doc_no: string; balance: number } | null
  rows: CashRow[]
}

export interface VoucherLine { id?: string; line_no?: number; description: string; debit_account: string; credit_account: string; amount: number }
export interface VoucherAllocation {
  id: string; side: Ben; target_type: LoaiKhoanNo; target_id: string; amount: number
  doc_no: string; invoice_no: string; series: string; doc_date: string; due_date: string | null; total: number
}
export interface Voucher {
  id: string; doc_type: LoaiPhieu; doc_no: string; posting_date: string; doc_date: string; reason: LyDo
  partner_id: string | null; partner_code: string | null; partner_name: string; person_name: string; address: string; description: string
  total: number; created_at: string; updated_at: string; lines: VoucherLine[]; allocations: VoucherAllocation[]
}
export interface VoucherInput {
  id?: string; doc_type: LoaiPhieu; doc_no: string; auto_no: boolean; posting_date: string; doc_date: string; reason: LyDo
  partner_id: string | null; partner_name: string; person_name: string; address: string; description: string
  lines: VoucherLine[]; allocations?: { target_type: LoaiKhoanNo; target_id: string; amount: number }[]
}
export interface SaveResult { id: string; doc_no: string; warnings: string[]; advance?: number }

export interface InvoiceRow {
  id: string; doc_no: string; posting_date: string; invoice_date: string; partner_id: string | null; partner_code: string | null
  partner_name: string; tax_code: string; series: string; invoice_no: string; description: string; due_date: string | null
  payment_method: HinhThucTT; subtotal: number; vat_total: number; total: number; paid: number; remaining: number
}
export interface InvoiceLine {
  id?: string; line_no?: number; item_name: string; unit: string; quantity: number | null; unit_price: number | null; amount: number
  vat_exempt: boolean; vat_rate: number | null; vat_amount: number; account_code: string; vat_account: string
}
export interface InvoicePayment {
  id: string; source_type: 'voucher' | 'opening'; source_id: string; amount: number; doc_no: string; posting_date: string; reason: LyDo | 'opening'
}
export interface Invoice {
  id: string; kind: LoaiHoaDon; doc_no: string; posting_date: string; invoice_date: string; partner_id: string | null; partner_code: string | null
  partner_name: string; tax_code: string; address: string; series: string; invoice_no: string; description: string; due_date: string | null
  payment_method: HinhThucTT; payment_account: string; subtotal: number; vat_total: number; total: number; paid: number
  created_at: string; updated_at: string; lines: InvoiceLine[]; payments: InvoicePayment[]
}
export interface InvoiceInput {
  id?: string; kind: LoaiHoaDon; doc_no: string; auto_no: boolean; posting_date: string; invoice_date: string; partner_id: string | null
  partner_name: string; tax_code: string; address: string; series: string; invoice_no: string; description: string; due_date: string | null
  payment_method: HinhThucTT; payment_account: string; advance_amount?: number; lines: InvoiceLine[]
}
export interface TrungHoaDon { id: string; doc_no: string; invoice_date: string; partner_name: string; total: number }
export interface MucThue { vat_exempt: boolean; vat_rate: number | null }

/** Khoản còn nợ. remaining = số còn nợ KHÔNG tính phần của phiếu đang sửa; current = phần phiếu đang sửa đã trả */
export interface OpenItem {
  item_type: LoaiKhoanNo; item_id: string; doc_no: string; series: string; invoice_no: string; doc_date: string; due_date: string | null
  description: string; total: number; paid: number; remaining: number; current: number
}
export interface OpenItems { items: OpenItem[]; advance: number }

export interface DebtRow {
  partner_id: string; code: string; name: string; tax_code: string; phone: string
  opening: number; increase: number; paid: number; closing: number
  overdue: number; outstanding: number; advance: number; not_due: number; d1_30: number; d31_60: number; d61_90: number; d90: number
}
export interface DebtItem {
  partner_id: string; item_type: LoaiKhoanNo; item_id: string; doc_no: string; series: string; invoice_no: string; posting_date: string
  doc_date: string; due_date: string | null; description: string; total: number; paid: number; remaining: number; overdue_days: number | null
}
export interface AdvanceItem {
  partner_id: string; item_type: 'voucher' | 'opening'; item_id: string; doc_no: string; posting_date: string; description: string
  total: number; used: number; remaining: number
}
export interface DebtPayment {
  item_type: 'voucher' | 'opening'; item_id: string; doc_no: string; doc_type: LoaiPhieu | ''; reason: LyDo | 'opening'; posting_date: string
  description: string; amount: number
  allocations: { id: string; target_type: LoaiKhoanNo; target_id: string; doc_no: string; invoice_no: string; amount: number }[]
}
export interface DebtLedgerRow {
  kind: 'voucher' | 'invoice'; id: string; posting_date: string; doc_date: string; doc_no: string; series: string; invoice_no: string
  description: string; increase: number; paid: number; balance: number
}
export interface DebtDetail {
  partner: Partner; opening: number; items: DebtItem[]; advances: AdvanceItem[]; payments: DebtPayment[]; ledger: DebtLedgerRow[]
}

export interface DueItem {
  side: Ben; partner_id: string; partner_name: string; item_type: LoaiKhoanNo; item_id: string; doc_no: string; series: string
  invoice_no: string; due_date: string; remaining: number; days_left: number
}
export interface Dashboard {
  today: string; due_soon_days: number; cash: number; bank: number; receivable: number; payable: number
  customer_advance: number; supplier_advance: number; overdue_receivable: number; overdue_payable: number
  monthly: { month: number; in: number; out: number }[]; due_items: DueItem[]
}
export interface SearchHit {
  kind: 'partner' | 'invoice' | 'voucher'; id: string; doc_no: string; title: string; sub: string; ngay: string | null; amount: number | null; doc_type: string
}
export interface CheckBooks {
  total_debit: number; total_credit: number; voucher_count: number; invoice_count: number; unbalanced: number; debt_mismatch: number
}
export interface AuditLog {
  id: string; at: string; user_email: string; action: 'insert' | 'update' | 'delete' | 'restore'; entity: string; entity_id: string; label: string
  before: Record<string, unknown> | null; after: Record<string, unknown> | null
}
export interface BackupFile { app: 'so-gon'; version: number; exported_at: string; company_name: string; data: Record<string, unknown[]> }
