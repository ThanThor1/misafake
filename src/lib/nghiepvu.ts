import type { Ben, HinhThucTT, Kenh, LoaiHoaDon, LoaiPhieu, LyDo, Settings } from './types'

/** Tên hiển thị của từng loại chứng từ */
export const TEN_PHIEU: Record<LoaiPhieu | 'BH' | 'MH', string> = {
  PT: 'Phiếu thu', PC: 'Phiếu chi', NTTK: 'Thu tiền gửi', UNC: 'Ủy nhiệm chi', BH: 'Hóa đơn bán ra', MH: 'Hóa đơn mua vào',
}
export const TEN_LY_DO: Record<LyDo | 'sale_paid' | 'purchase_paid' | 'opening', string> = {
  collect_invoice: 'Thu tiền khách hàng theo hóa đơn', customer_advance: 'Khách hàng ứng trước', other_in: 'Thu khác',
  withdraw: 'Rút tiền gửi về quỹ', pay_invoice: 'Trả nhà cung cấp theo hóa đơn', supplier_advance: 'Ứng trước cho nhà cung cấp',
  expense: 'Chi phí', other_out: 'Chi khác', deposit: 'Nộp tiền vào ngân hàng',
  sale_paid: 'Bán hàng thu tiền ngay', purchase_paid: 'Mua hàng trả tiền ngay', opening: 'Số dư đầu kỳ',
}
export const LY_DO_THEO_PHIEU: Record<LoaiPhieu, LyDo[]> = {
  PT: ['collect_invoice', 'customer_advance', 'withdraw', 'other_in'],
  NTTK: ['collect_invoice', 'customer_advance', 'deposit', 'other_in'],
  PC: ['pay_invoice', 'supplier_advance', 'expense', 'deposit', 'other_out'],
  UNC: ['pay_invoice', 'supplier_advance', 'expense', 'withdraw', 'other_out'],
}
export const kenhCua = (l: LoaiPhieu): Kenh => (l === 'PT' || l === 'PC' ? 'cash' : 'bank')
export const laThu = (l: LoaiPhieu): boolean => l === 'PT' || l === 'NTTK'
export const theoHoaDon = (r: LyDo): boolean => r === 'collect_invoice' || r === 'pay_invoice'
export const benCuaLyDo = (r: LyDo): Ben | null =>
  r === 'collect_invoice' || r === 'customer_advance' ? 'receivable' : r === 'pay_invoice' || r === 'supplier_advance' ? 'payable' : null

/** Hạch toán mặc định của phiếu thu chi theo Thiết lập (người dùng sửa được trên từng dòng) */
export function hachToanPhieu(loai: LoaiPhieu, lyDo: LyDo, s: Settings): { no: string; co: string } {
  if (lyDo === 'withdraw') return { no: s.acc_cash, co: s.acc_bank }
  if (lyDo === 'deposit') return { no: s.acc_bank, co: s.acc_cash }
  const tien = kenhCua(loai) === 'cash' ? s.acc_cash : s.acc_bank
  switch (lyDo) {
    case 'collect_invoice': case 'customer_advance': return { no: tien, co: s.acc_receivable }
    case 'pay_invoice': case 'supplier_advance': return { no: s.acc_payable, co: tien }
    case 'expense': return { no: s.acc_expense, co: tien }
    case 'other_in': return { no: tien, co: s.acc_other_in }
    default: return { no: s.acc_other_out, co: tien }
  }
}

/** Tài khoản thanh toán của hóa đơn theo hình thức thanh toán */
export function tkThanhToan(kind: LoaiHoaDon, m: HinhThucTT, s: Settings): string {
  if (m === 'cash') return s.acc_cash
  if (m === 'bank') return s.acc_bank
  return kind === 'sale' ? s.acc_receivable : s.acc_payable
}

export const TEN_THANH_TOAN: Record<HinhThucTT, string> = { credit: 'Chưa thanh toán', cash: 'Tiền mặt', bank: 'Chuyển khoản' }

/** Đường dẫn mở các màn nhập chứng từ */
export const duongDan = {
  phieuMoi: (loai: LoaiPhieu, o: { lyDo?: LyDo; doiTuong?: string; saoChep?: string; hoaDon?: string } = {}) => {
    const q = new URLSearchParams({ loai })
    if (o.lyDo) q.set('ly-do', o.lyDo)
    if (o.doiTuong) q.set('doi-tuong', o.doiTuong)
    if (o.saoChep) q.set('sao-chep', o.saoChep)
    if (o.hoaDon) q.set('hoa-don', o.hoaDon)
    return `/phieu/moi?${q}`
  },
  phieu: (id: string, sua = false) => `/phieu/${id}${sua ? '?sua=1' : ''}`,
  hoaDonMoi: (loai: LoaiHoaDon, o: { doiTuong?: string; saoChep?: string } = {}) => {
    const q = new URLSearchParams({ loai })
    if (o.doiTuong) q.set('doi-tuong', o.doiTuong)
    if (o.saoChep) q.set('sao-chep', o.saoChep)
    return `/hoa-don/moi?${q}`
  },
  hoaDon: (id: string, sua = false) => `/hoa-don/${id}${sua ? '?sua=1' : ''}`,
  congNo: (ben: Ben, doiTuong?: string) => `/cong-no/${ben === 'receivable' ? 'phai-thu' : 'phai-tra'}${doiTuong ? '/' + doiTuong : ''}`,
}
