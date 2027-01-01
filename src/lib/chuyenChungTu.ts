import { api } from './api'

/**
 * Chuyển qua lại giữa các chứng từ: nhớ thứ tự của danh sách vừa xem (nút trước / sau)
 * và đưa sẵn dữ liệu sang màn kế tiếp để không bị nháy màn "đang tải".
 */
let nguonDs = ''
let layDs: () => string[] = () => []

/** Danh sách tự ghi lại thứ tự đường dẫn các dòng đang hiện (sau khi lọc, sắp xếp). */
export const ghiThuTu = (nguon: string, lay: () => string[]) => { nguonDs = nguon; layDs = lay }
/** Chứng từ vừa cất mới nằm đầu danh sách, nếu danh sách vừa xem đúng là nơi chứa nó. */
export function chenDau(nguon: string, duongDan: string) {
  const ds = layDs()
  if (nguon === nguonDs && !ds.includes(duongDan)) layDs = () => [duongDan, ...ds]
}
/** null nếu chứng từ đang mở không nằm trong danh sách vừa xem. */
export function truocSau(duongDan: string): { truoc?: string; sau?: string } | null {
  const ds = layDs(), i = ds.indexOf(duongDan)
  return i < 0 ? null : { truoc: ds[i - 1], sau: ds[i + 1] }
}

// Dữ liệu chỉ dùng đúng một lần cho màn sắp mở, nhận xong là bỏ, nên không bao giờ thành số cũ.
let dua: { id: string; data: unknown } | null = null
export const duaTruoc = (id: string, data: unknown) => { dua = { id, data } }
export const nhanDua = <T>(id: string) => (dua?.id === id ? (dua.data as T) : undefined)
export const boDua = () => { dua = null }

/** Tải sẵn chứng từ sắp mở. Lỗi thì thôi: màn đó sẽ tự tải và tự báo lỗi. */
export async function taiTruoc(duongDan: string) {
  const [, loai, id] = duongDan.split('/')
  try {
    const d = await (loai === 'phieu' ? api.getVoucher(id) : api.getInvoice(id))
    if (d) duaTruoc(id, d)
  } catch { /* màn kế tiếp tự tải lại */ }
}
