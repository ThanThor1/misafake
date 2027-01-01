import { fmtNgay, homNay } from '@/lib/format'
import { benCuaLyDo, hachToanPhieu, kenhCua, laThu, theoHoaDon } from '@/lib/nghiepvu'
import type { LoaiKhoanNo, LoaiPhieu, LyDo, Partner, Settings, Voucher } from '@/lib/types'

export interface DongPhieu { khoa: string; description: string; no: string; co: string; amount: number | null }

export interface FormPhieu {
  lyDo: LyDo
  partnerId: string | null
  partnerName: string
  personName: string
  nguoiTuDien: string            // tên người nộp/nhận do phần mềm tự điền, để biết khi nào được thay
  address: string
  moTa: string | null            // null = dùng câu gợi ý tự động
  posting: string
  doc: string
  docNo: string
  autoNo: boolean
  lines: DongPhieu[]             // các lý do không theo hóa đơn
  hdNo: string; hdCo: string     // hạch toán khi thu/trả theo hóa đơn
  chia: Record<string, number | null> // khoản nợ được tích -> số tiền trả lần này
  soTienGo: number | null        // số tiền khách trả do người dùng gõ; null = bằng tổng các hóa đơn đã tích
}

let dem = 0
export const dongMoi = (no: string, co: string, p: Partial<DongPhieu> = {}): DongPhieu => ({ khoa: `d${++dem}`, description: '', no, co, amount: null, ...p })
export const khoaNo = (loai: LoaiKhoanNo, id: string) => `${loai}:${id}`
export const laChuyenTien = (r: LyDo) => r === 'withdraw' || r === 'deposit'
export const soNgay = (tu: string, den: string) => Math.round((Date.parse(den) - Date.parse(tu)) / 86_400_000)

export function taoFormMoi(loai: LoaiPhieu, lyDo: LyDo, s: Settings, o: { doiTuong?: string | null; posting?: string; doc?: string } = {}): FormPhieu {
  const { no, co } = hachToanPhieu(loai, lyDo, s)
  const posting = o.posting || homNay()
  return {
    lyDo, partnerId: o.doiTuong ?? null, partnerName: '', personName: '', nguoiTuDien: '', address: '', moTa: null,
    posting, doc: o.doc || posting, docNo: '', autoNo: true, lines: [dongMoi(no, co)], hdNo: no, hdCo: co, chia: {}, soTienGo: null,
  }
}

/** Đổ dữ liệu từ phiếu đã có. saoChep: lập phiếu mới từ phiếu cũ (không mang theo số, ngày và hóa đơn đã trả). */
export function taoFormTuPhieu(v: Voucher, saoChep: boolean): FormPhieu {
  const hd = theoHoaDon(v.reason), d = v.lines[0]
  const chia = saoChep || !hd ? {} : Object.fromEntries(v.allocations.map((a) => [khoaNo(a.target_type, a.target_id), a.amount]))
  const daChia = Object.values(chia).reduce((t, x) => t + x, 0)
  const ngay = homNay()
  return {
    lyDo: v.reason, partnerId: v.partner_id, partnerName: v.partner_name, personName: v.person_name, nguoiTuDien: '', address: v.address,
    moTa: saoChep && hd ? null : v.description,
    posting: saoChep ? ngay : v.posting_date, doc: saoChep ? ngay : v.doc_date, docNo: saoChep ? '' : v.doc_no, autoNo: saoChep,
    lines: v.lines.map((l) => dongMoi(l.debit_account, l.credit_account, { description: l.description, amount: l.amount })),
    hdNo: d?.debit_account ?? '', hdCo: d?.credit_account ?? '', chia, soTienGo: hd && !saoChep && v.total > daChia ? v.total : null,
  }
}

export function dienDoiTuong(f: FormPhieu, p: Partner | null): Partial<FormPhieu> {
  if (!p) return { partnerId: null, partnerName: '', address: '', chia: {} }
  const thay = !f.personName || f.personName === f.nguoiTuDien
  return {
    partnerId: p.id, partnerName: p.name, address: p.address, chia: p.id === f.partnerId ? f.chia : {},
    ...(thay ? { personName: p.contact_person, nguoiTuDien: p.contact_person } : {}),
  }
}

export function goiYMoTa(lyDo: LyDo, ten: string, hoaDon: string[]): string {
  const theo = hoaDon.length ? ` theo hóa đơn ${hoaDon.slice(0, 5).join(', ')}${hoaDon.length > 5 ? '…' : ''}` : ''
  switch (lyDo) {
    case 'collect_invoice': return `Thu tiền ${ten || 'khách hàng'}${theo}`
    case 'customer_advance': return `${ten || 'Khách hàng'} ứng trước tiền hàng`
    case 'withdraw': return 'Rút tiền gửi ngân hàng về nhập quỹ tiền mặt'
    case 'deposit': return 'Nộp tiền mặt vào tài khoản ngân hàng'
    case 'pay_invoice': return `Trả tiền ${ten || 'nhà cung cấp'}${theo}`
    case 'supplier_advance': return `Ứng trước tiền hàng cho ${ten || 'nhà cung cấp'}`
    case 'expense': return ten ? `Chi trả chi phí cho ${ten}` : 'Chi trả chi phí'
    case 'other_in': return ten ? `Thu tiền của ${ten}` : 'Thu khác'
    default: return ten ? `Chi tiền cho ${ten}` : 'Chi khác'
  }
}

/** Các đầu số tài khoản được phép ở từng bên, theo đúng quy tắc kiểm tra của database. */
export function dauSo(loai: LoaiPhieu, lyDo: LyDo, ben: 'no' | 'co'): string[] | undefined {
  if (lyDo === 'withdraw') return ben === 'no' ? ['111'] : ['112']
  if (lyDo === 'deposit') return ben === 'no' ? ['112'] : ['111']
  if ((ben === 'no') === laThu(loai)) return [kenhCua(loai) === 'cash' ? '111' : '112']
  const cn = benCuaLyDo(lyDo)
  return cn === 'receivable' ? ['131'] : cn === 'payable' ? ['331'] : undefined
}

/** Kiểm tra trước khi gửi lên. Khóa là tên ô, giá trị là câu báo lỗi. */
export function kiemTraPhieu(f: FormPhieu, s: Settings, o: { sua: boolean; tongChia: number; dongDung: DongPhieu[] }): Record<string, string> {
  const e: Record<string, string> = {}
  const ben = benCuaLyDo(f.lyDo), hd = theoHoaDon(f.lyDo)
  if (ben && !f.partnerId) e.partner = ben === 'receivable' ? 'Chưa chọn khách hàng' : 'Chưa chọn nhà cung cấp'
  if (!ben && !laChuyenTien(f.lyDo) && !f.partnerId && o.dongDung.some((l) => /^(131|331)/.test(l.no) || /^(131|331)/.test(l.co)))
    e.partner = 'Dòng dùng TK công nợ 131/331 nên phải chọn đối tượng'
  if (!f.posting) e.posting = 'Chưa nhập ngày hạch toán'
  else if (f.posting < s.start_date) e.posting = `Sớm hơn ngày bắt đầu ghi sổ ${fmtNgay(s.start_date)}`
  else if (s.lock_date && f.posting <= s.lock_date) e.posting = `Sổ đã khóa đến hết ngày ${fmtNgay(s.lock_date)}`
  if (!f.doc) e.doc = 'Chưa nhập ngày chứng từ'
  if (o.sua && !f.docNo.trim()) e.docNo = 'Chưa nhập số chứng từ'
  if (hd) {
    if (!f.hdNo || !f.hdCo) e.taiKhoan = 'Chưa chọn tài khoản hạch toán'
    if (f.partnerId && o.tongChia <= 0) e.hoaDon = 'Chưa tích hóa đơn nào để ghi nhận thanh toán'
  } else {
    o.dongDung.forEach((l) => {
      const n = f.lines.indexOf(l) + 1
      if (!l.no) e[`no:${l.khoa}`] = `Dòng ${n}: chưa chọn TK Nợ`
      if (!l.co) e[`co:${l.khoa}`] = `Dòng ${n}: chưa chọn TK Có`
      if (l.no && l.no === l.co) e[`co:${l.khoa}`] = `Dòng ${n}: TK Nợ và TK Có phải khác nhau`
      if (!l.amount || l.amount <= 0) e[`tien:${l.khoa}`] = `Dòng ${n}: chưa nhập số tiền`
    })
  }
  return e
}
