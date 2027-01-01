import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'

/**
 * Quản lý phím tắt theo "lớp": hộp chọn > hộp thoại > màn nhập chứng từ.
 * Esc và Ctrl+S chỉ tác động lên lớp trên cùng, nên đóng hộp chọn không làm đóng cả chứng từ.
 */
interface PhimTat {
  onEsc?: () => void; onSave?: () => void; onSaveNew?: () => void; onSaveClose?: () => void
  /** Phím tắt khác của màn, vd { 'ctrl+1': themMoi, f9: themDoiTuong } (tên tổ hợp: xem tenToHop) */
  phim?: Record<string, (() => void) | undefined>
}
interface Lop { ref: { current: PhimTat }; xuyenQua: boolean }
const nganXep: Lop[] = []

/**
 * Tên tổ hợp phím, vd "ctrl+shift+c", "alt+b", "f9". Đọc theo vị trí phím (code) chứ không theo chữ,
 * để bộ gõ tiếng Việt hay Caps Lock không làm phím tắt mất tác dụng.
 */
export function tenToHop(e: KeyboardEvent): string {
  const p = /^(?:Key|Digit|Numpad)([A-Z0-9])$/.exec(e.code)?.[1] ?? (e.code === 'Slash' ? '/' : e.key)
  return [(e.ctrlKey || e.metaKey) && 'ctrl', e.altKey && 'alt', e.shiftKey && 'shift', p.toLowerCase()].filter(Boolean).join('+')
}
// Trình duyệt gán việc khác cho các tổ hợp này (đánh dấu trang, xem mã nguồn...). Chặn cả khi màn đang mở không dùng tới.
const CHAN_TRINH_DUYET = new Set(['ctrl+1', 'ctrl+2', 'ctrl+d', 'ctrl+e', 'ctrl+q', 'ctrl+u', 'ctrl+shift+c'])

function nghe(e: KeyboardEvent) {
  if (e.isComposing) return
  if (e.key === 'Escape') {
    const tren = nganXep[nganXep.length - 1]
    if (tren?.ref.current.onEsc) { e.preventDefault(); e.stopPropagation(); tren.ref.current.onEsc() }
    return
  }
  const ten = tenToHop(e)
  const lop = [...nganXep].reverse().find((l) => !l.xuyenQua)
  const cat = ({ 'ctrl+s': 'onSave', 'ctrl+shift+s': 'onSaveNew', 'ctrl+q': 'onSaveClose' } as const)[ten]
  if (cat) {
    e.preventDefault()
    if (e.repeat || !lop || (cat === 'onSaveClose' && !lop.ref.current.onSaveClose)) return
    // Rời ô đang gõ để số liệu được ghi nhận, rồi mới lưu ở nhịp kế tiếp
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    setTimeout(() => { const p = lop.ref.current; (p[cat] ?? p.onSave)?.() }, 0)
    return
  }
  const lam = lop?.ref.current.phim?.[ten]
  if (lam || CHAN_TRINH_DUYET.has(ten)) e.preventDefault()
  if (lam && !e.repeat) lam()
}

export function useLop(dangMo: boolean, phim: PhimTat, xuyenQua = false) {
  const ref = useRef(phim)
  ref.current = phim
  useEffect(() => {
    if (!dangMo) return
    const lop: Lop = { ref, xuyenQua }
    if (nganXep.length === 0) window.addEventListener('keydown', nghe, true)
    nganXep.push(lop)
    return () => {
      nganXep.splice(nganXep.indexOf(lop), 1)
      if (nganXep.length === 0) window.removeEventListener('keydown', nghe, true)
    }
  }, [dangMo, xuyenQua])
}

const O_NHAP = 'input:not([type=hidden]):not([type=checkbox]):not([disabled]):not([readonly]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]):not([readonly])'

/**
 * Enter = sang ô kế tiếp. Gắn vào onKeyDown của khối form.
 * Bảng nhập trên dòng đặt thuộc tính data-luoi; Enter ở ô cuối cùng của bảng sẽ gọi themDong().
 */
export function enterSangO(e: React.KeyboardEvent<HTMLElement>, themDong?: () => void) {
  if (e.key !== 'Enter' || e.defaultPrevented || e.nativeEvent.isComposing || e.ctrlKey || e.altKey) return
  const el = e.target as HTMLElement
  if (!(el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)) return
  if (el instanceof HTMLTextAreaElement && e.shiftKey) return
  const goc = e.currentTarget
  const tim = () => Array.from(goc.querySelectorAll<HTMLElement>(O_NHAP)).filter((x) => x.offsetParent !== null)
  e.preventDefault()
  const luoi = el.closest<HTMLElement>('[data-luoi]')
  const ds = tim()
  const vt = ds.indexOf(el)
  if (vt === -1) return // ô vừa chuyển sang chỉ đọc
  const nhay = (x?: HTMLElement) => { x?.focus(); if (x instanceof HTMLInputElement) x.select() }
  if (e.shiftKey) return nhay(ds[vt - 1])
  if (luoi && themDong) {
    const trong = ds.filter((x) => luoi.contains(x))
    if (trong[trong.length - 1] === el) {
      flushSync(themDong) // vẽ dòng mới xong ngay để phím gõ tiếp theo rơi đúng vào ô mới
      nhay(tim()[vt + 1])
      return
    }
  }
  nhay(ds[vt + 1])
}
