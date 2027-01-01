import { cong, nhanTien, tinhThue } from '@/lib/tien'
import type { InvoiceLine, InvoiceRow, MucThue } from '@/lib/types'

/** Một dòng hàng đang nhập. deTien / deThue: số người dùng tự gõ, khác với số phần mềm tính. */
export interface DongHD {
  khoa: string; item_name: string; unit: string; quantity: number | null; unit_price: number | null; amount: number | null
  vat_exempt: boolean; vat_rate: number | null; vat_amount: number | null; account_code: string; vat_account: string
  deTien: boolean; deThue: boolean
}

let dem = 0
const khoaMoi = () => `d${++dem}`
/** Database lưu số lượng, đơn giá, % thuế tối đa 4 số lẻ nên làm tròn ngay khi nhập để số tính ra khớp số đã lưu. */
const le4 = (n: number | null) => (n === null ? null : Number(n.toFixed(4)))

/** Thành tiền phần mềm tính được, null nếu chưa đủ số lượng và đơn giá */
export const tienTuTinh = (d: Pick<DongHD, 'quantity' | 'unit_price'>): number | null =>
  d.quantity === null || d.unit_price === null ? null : nhanTien(d.quantity, d.unit_price)

/** Tiền thuế phần mềm tính được, null nếu chưa có % thuế hoặc thành tiền */
export const thueTuTinh = (d: Pick<DongHD, 'amount' | 'vat_exempt' | 'vat_rate'>): number | null =>
  d.vat_exempt ? 0 : d.vat_rate === null || d.amount === null ? null : tinhThue(d.amount, d.vat_rate)

type SuaDong = Partial<Omit<DongHD, 'khoa' | 'deTien' | 'deThue'>>

/**
 * Áp dụng thay đổi của người dùng lên một dòng.
 * - Đổi số lượng/đơn giá: tính lại thành tiền. Đổi thành tiền hoặc % thuế: tính lại tiền thuế.
 * - Gõ thẳng vào thành tiền/tiền thuế: giữ đúng số đó cho tới khi các số nguồn ở trên thay đổi.
 */
export function suaDong(cu: DongHD, sua: SuaDong): DongHD {
  const d: DongHD = { ...cu, ...sua }
  d.quantity = le4(d.quantity); d.unit_price = le4(d.unit_price); d.vat_rate = le4(d.vat_rate)
  if (d.vat_exempt) d.vat_rate = null

  if ('amount' in sua) d.deTien = d.amount !== tienTuTinh(d)
  else if (d.quantity !== cu.quantity || d.unit_price !== cu.unit_price) {
    const tu = tienTuTinh(d)
    if (tu !== null) { d.amount = tu; d.deTien = false } else if (!cu.deTien) d.amount = null
  }

  if (d.vat_exempt) { d.vat_amount = 0; d.deThue = false }
  else if ('vat_amount' in sua) d.deThue = d.vat_amount !== thueTuTinh(d)
  else if (d.amount !== cu.amount || d.vat_rate !== cu.vat_rate || d.vat_exempt !== cu.vat_exempt) {
    const tu = thueTuTinh(d)
    if (tu !== null) { d.vat_amount = tu; d.deThue = false } else if (!cu.deThue || cu.vat_exempt) d.vat_amount = null
  }
  return d
}

/** Bỏ số sửa đè, quay về số tự tính */
export const veTienTuTinh = (d: DongHD): DongHD => suaDong(d, { amount: tienTuTinh(d) })
export const veThueTuTinh = (d: DongHD): DongHD => suaDong(d, { vat_amount: thueTuTinh(d) })

/** Có đang dùng số khác với số phần mềm tính không (chỉ khi phần mềm tính được) */
export const lechTien = (d: DongHD) => { const t = tienTuTinh(d); return t !== null && d.amount !== t }
export const lechThue = (d: DongHD) => { const t = thueTuTinh(d); return !d.vat_exempt && t !== null && d.vat_amount !== t }

/** Nạp dòng đã lưu: giữ nguyên mọi con số, không tính lại. */
export function napDong(l: InvoiceLine): DongHD {
  const d: DongHD = {
    khoa: khoaMoi(), item_name: l.item_name, unit: l.unit, quantity: l.quantity, unit_price: l.unit_price, amount: l.amount,
    vat_exempt: l.vat_exempt, vat_rate: l.vat_rate, vat_amount: l.vat_amount, account_code: l.account_code, vat_account: l.vat_account, deTien: false, deThue: false,
  }
  d.deTien = d.amount !== tienTuTinh(d)
  d.deThue = !d.vat_exempt && d.vat_amount !== thueTuTinh(d)
  return d
}

/** Dòng mới: % thuế lấy theo dòng gần nhất phía trên, chưa có thì theo mức dùng gần nhất, chưa từng dùng thì để trống. */
export function dongMoi(truoc: DongHD[], ganDay: MucThue[], tk: { hang: string; thue: string }): DongHD {
  const tren = [...truoc].reverse().find((d) => d.vat_exempt || d.vat_rate !== null)
  const muc = tren ?? ganDay[0]
  const cuoi = truoc[truoc.length - 1]
  const mien = muc?.vat_exempt ?? false
  return {
    khoa: khoaMoi(), item_name: '', unit: '', quantity: null, unit_price: null, amount: null, vat_exempt: mien, vat_rate: mien ? null : muc?.vat_rate ?? null,
    vat_amount: mien ? 0 : null, account_code: cuoi?.account_code || tk.hang, vat_account: cuoi?.vat_account || tk.thue, deTien: false, deThue: false,
  }
}

export const dongTrong = (d: DongHD): boolean =>
  !d.item_name.trim() && !d.unit.trim() && d.quantity === null && d.unit_price === null && !d.amount && !d.vat_amount

export function tongHD(ds: DongHD[]) {
  const hang = cong(ds.map((d) => d.amount)), thue = cong(ds.map((d) => d.vat_amount))
  return { hang, thue, tong: hang + thue }
}

export const goiDong = (d: DongHD): InvoiceLine => ({
  item_name: d.item_name.trim(), unit: d.unit.trim(), quantity: d.quantity, unit_price: d.unit_price, amount: d.amount ?? 0,
  vat_exempt: d.vat_exempt, vat_rate: d.vat_exempt ? null : d.vat_rate, vat_amount: d.vat_exempt ? 0 : d.vat_amount ?? 0, account_code: d.account_code, vat_account: d.vat_account,
})

/** Danh sách gợi ý % thuế: các mức dùng gần nhất trước, rồi tới mức mới gõ trong hóa đơn này, cuối cùng là "Không chịu thuế". */
export function goiYThue(ds: DongHD[], ganDay: MucThue[]): MucThue[] {
  const kq: MucThue[] = []
  const them = (m: MucThue) => {
    if (!m.vat_exempt && m.vat_rate === null) return
    if (!kq.some((x) => x.vat_exempt === m.vat_exempt && x.vat_rate === m.vat_rate)) kq.push({ vat_exempt: m.vat_exempt, vat_rate: m.vat_rate })
  }
  ganDay.forEach(them)
  ds.forEach(them)
  them({ vat_exempt: true, vat_rate: null })
  return kq
}

// ---------------- Trạng thái thanh toán ----------------
export type TrangThaiTT = 'chua' | 'mot-phan' | 'xong'
export const trangThaiTT = (r: Pick<InvoiceRow, 'paid' | 'remaining'>): TrangThaiTT => (r.remaining <= 0 ? 'xong' : r.paid > 0 ? 'mot-phan' : 'chua')
/** Số ngày quá hạn, 0 nếu chưa quá hạn hoặc đã trả đủ */
export function ngayQuaHan(r: { remaining: number; due_date: string | null }, homNay: string): number {
  if (r.remaining <= 0 || !r.due_date || r.due_date >= homNay) return 0
  return Math.round((Date.parse(homNay) - Date.parse(r.due_date)) / 86_400_000)
}
