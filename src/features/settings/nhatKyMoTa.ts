import { fmtNgay, fmtSo, fmtTien } from '@/lib/format'
import { TEN_LY_DO, TEN_PHIEU, TEN_THANH_TOAN } from '@/lib/nghiepvu'

export const TEN_LOAI: Record<string, string> = {
  vouchers: 'Phiếu thu chi', invoices: 'Hóa đơn', partners: 'Khách hàng, nhà cung cấp', accounts: 'Tài khoản', company_settings: 'Thiết lập',
  opening_balances: 'Số dư đầu kỳ', allocations: 'Đối trừ công nợ', backup: 'Phục hồi dữ liệu',
}
type Kieu = 'chu' | 'tien' | 'so' | 'ngay' | 'co' | Record<string, string>
const BEN = { receivable: 'Phải thu', payable: 'Phải trả' }
const LOAI_NO = { invoice: 'Hóa đơn', opening: 'Nợ đầu kỳ', voucher: 'Phiếu thu chi' }

/** Chỉ những trường có tên ở đây mới hiện ra. Các mã kỹ thuật (id, mốc thời gian) bị bỏ qua. */
const TRUONG: Record<string, [string, Kieu]> = {
  doc_type: ['Loại phiếu', TEN_PHIEU], kind: ['Loại hóa đơn', { sale: 'Bán ra', purchase: 'Mua vào' }], doc_no: ['Số chứng từ', 'chu'],
  code: ['Mã', 'chu'], name: ['Tên', 'chu'], parent_code: ['Thuộc tài khoản', 'chu'],
  posting_date: ['Ngày hạch toán', 'ngay'], doc_date: ['Ngày chứng từ', 'ngay'], invoice_date: ['Ngày hóa đơn', 'ngay'],
  reason: ['Lý do', TEN_LY_DO], partner_code: ['Mã đối tượng', 'chu'], partner_name: ['Đối tượng', 'chu'], person_name: ['Người nộp/nhận', 'chu'],
  series: ['Ký hiệu', 'chu'], invoice_no: ['Số hóa đơn', 'chu'], tax_code: ['Mã số thuế', 'chu'], address: ['Địa chỉ', 'chu'], phone: ['Điện thoại', 'chu'], email: ['Email', 'chu'],
  contact_person: ['Người liên hệ', 'chu'], note: ['Ghi chú', 'chu'], is_customer: ['Là khách hàng', 'co'], is_supplier: ['Là nhà cung cấp', 'co'], is_active: ['Đang sử dụng', 'co'],
  description: ['Diễn giải', 'chu'], due_date: ['Hạn thanh toán', 'ngay'], payment_method: ['Thanh toán', TEN_THANH_TOAN], payment_account: ['TK thanh toán', 'chu'],
  subtotal: ['Tiền hàng', 'tien'], vat_total: ['Tiền thuế', 'tien'], total: ['Tổng tiền', 'tien'], paid: ['Đã thanh toán', 'tien'],
  account_code: ['Tài khoản', 'chu'], debit: ['Dư Nợ', 'tien'], credit: ['Dư Có', 'tien'], side: ['Công nợ', BEN], amount: ['Số tiền', 'tien'],
  company_name: ['Tên công ty', 'chu'], representative: ['Người đại diện', 'chu'], accountant: ['Kế toán', 'chu'], start_date: ['Ngày bắt đầu ghi sổ', 'ngay'], lock_date: ['Khóa sổ đến ngày', 'ngay'],
  cash_vat_threshold: ['Ngưỡng cảnh báo tiền mặt', 'tien'], default_due_days: ['Số ngày nợ mặc định', 'so'], due_soon_days: ['Báo trước hạn (ngày)', 'so'],
  acc_cash: ['TK tiền mặt', 'chu'], acc_bank: ['TK tiền gửi', 'chu'], acc_receivable: ['TK phải thu', 'chu'], acc_payable: ['TK phải trả', 'chu'], acc_revenue: ['TK doanh thu', 'chu'],
  acc_vat_out: ['TK thuế đầu ra', 'chu'], acc_purchase: ['TK hàng mua', 'chu'], acc_vat_in: ['TK thuế đầu vào', 'chu'], acc_expense: ['TK chi phí', 'chu'], acc_other_in: ['TK thu khác', 'chu'], acc_other_out: ['TK chi khác', 'chu'],
  vouchers: ['Số phiếu thu chi', 'so'], invoices: ['Số hóa đơn', 'so'], partners: ['Số đối tượng', 'so'],
}

function doc(v: unknown, k: Kieu): string {
  if (v === null || v === undefined || v === '') return ''
  if (k === 'tien') return fmtTien(Number(v))
  if (k === 'so') return fmtSo(Number(v))
  if (k === 'ngay') return fmtNgay(String(v))
  if (k === 'co') return v ? 'Có' : 'Không'
  if (k === 'chu') return String(v)
  return k[String(v)] ?? String(v)
}

type Obj = Record<string, unknown>
export interface DongSoSanh { ten: string; truoc: string; sau: string }
export function soSanh(truoc: Obj | null, sau: Obj | null): DongSoSanh[] {
  return Object.entries(TRUONG).flatMap(([k, [ten, kieu]]) => {
    if (!(k in (truoc ?? {})) && !(k in (sau ?? {}))) return []
    const a = doc(truoc?.[k], kieu), b = doc(sau?.[k], kieu)
    return a === b || typeof (sau?.[k] ?? truoc?.[k]) === 'object' ? [] : [{ ten, truoc: a, sau: b }]
  })
}

export interface CotCT { ten: string; phai?: boolean; doc: (x: Obj) => string }
const chu = (k: string) => (x: Obj) => doc(x[k], 'chu'), tien = (k: string) => (x: Obj) => doc(x[k], 'tien')
const PHIEU: CotCT[] = [{ ten: 'Diễn giải', doc: chu('description') }, { ten: 'TK Nợ', doc: chu('debit_account') }, { ten: 'TK Có', doc: chu('credit_account') }, { ten: 'Số tiền', phai: true, doc: tien('amount') }]
const HANG: CotCT[] = [
  { ten: 'Tên hàng', doc: chu('item_name') }, { ten: 'ĐVT', doc: chu('unit') }, { ten: 'Số lượng', phai: true, doc: (x) => doc(x.quantity, 'so') }, { ten: 'Đơn giá', phai: true, doc: (x) => doc(x.unit_price, 'so') },
  { ten: 'Thành tiền', phai: true, doc: tien('amount') }, { ten: '% thuế', phai: true, doc: (x) => (x.vat_exempt ? 'Không chịu thuế' : doc(x.vat_rate, 'so') + '%') }, { ten: 'Tiền thuế', phai: true, doc: tien('vat_amount') },
  { ten: 'TK', doc: chu('account_code') }, { ten: 'TK thuế', doc: chu('vat_account') },
]
/** Khoản nợ gắn với đối trừ: ưu tiên số hóa đơn, không có thì số chứng từ, không có nữa thì tên loại */
const khoanNo = (x: Obj) => { const so = [x.invoice_no && `HĐ ${x.invoice_no}`, x.doc_no].filter(Boolean).join(' - '); return so || (LOAI_NO[x.target_type as keyof typeof LOAI_NO] ?? '') }

/** Các bảng con đi kèm chứng từ */
export function bangCon(entity: string): { khoa: string; ten: string; cot: CotCT[] }[] {
  if (entity === 'vouchers') return [{ khoa: 'lines', ten: 'Dòng hạch toán', cot: PHIEU }, { khoa: 'allocations', ten: 'Thanh toán cho', cot: [{ ten: 'Khoản nợ', doc: khoanNo }, { ten: 'Số tiền', phai: true, doc: tien('amount') }] }]
  if (entity === 'invoices') return [{ khoa: 'lines', ten: 'Dòng hàng', cot: HANG }, { khoa: 'payments', ten: 'Thanh toán, đối trừ', cot: [{ ten: 'Chứng từ', doc: chu('doc_no') }, { ten: 'Ngày', doc: (x) => doc(x.posting_date, 'ngay') }, { ten: 'Số tiền', phai: true, doc: tien('amount') }] }]
  if (entity === 'allocations') return [{ khoa: 'targets', ten: 'Đối trừ vào', cot: [{ ten: 'Khoản nợ', doc: khoanNo }, { ten: 'Số tiền', phai: true, doc: tien('amount') }] }]
  return []
}
