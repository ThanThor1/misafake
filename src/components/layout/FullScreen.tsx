import { ChevronLeft, ChevronRight, Keyboard, X } from 'lucide-react'
import { useCallback, useEffect, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useBlocker, useLocation, useNavigate } from 'react-router-dom'
import { boDua, taiTruoc, truocSau } from '@/lib/chuyenChungTu'
import { IconButton, enterSangO, hoiLai, moBangPhim, useLop } from '../ui'

/**
 * Khung màn nhập chứng từ toàn màn hình: đầu trang cố định, nội dung cuộn, thanh dưới cố định.
 * Phím tắt: Ctrl+S cất, Ctrl+Shift+S cất và thêm, Ctrl+Q cất và đóng, Enter sang ô kế, Esc đóng (hỏi lại nếu chưa lưu),
 * F3 / F9 chọn / thêm đối tượng, Ctrl+Insert thêm dòng, Alt+B / Alt+N chứng từ trước / sau. Phím riêng của từng màn truyền qua phim.
 *
 * Cách rời màn sau khi đã lưu: đặt choDi.current = true trước khi chuyển trang để không bị hỏi lại.
 */
export function FullScreen({ title, dauPhai, footer, children, daSua, choDi, onSave, onSaveNew, onSaveClose, themDong, phim, veDau, laMoi }: {
  title: ReactNode; dauPhai?: ReactNode; footer: ReactNode; children: ReactNode
  daSua: boolean; choDi: { current: boolean }; onSave?: () => void; onSaveNew?: () => void; onSaveClose?: () => void; themDong?: () => void
  phim?: Record<string, (() => void) | undefined>; veDau: string
  laMoi?: boolean // đang nhập chứng từ mới: không có trước / sau
}) {
  const dong = useDong(veDau)
  const nav = useNavigate(), { pathname } = useLocation()
  const than = useRef<HTMLDivElement>(null), dangDen = useRef(false), conMo = useRef(true)
  useEffect(() => { conMo.current = true; return () => { conMo.current = false } }, [])

  const ke = laMoi ? null : truocSau(pathname)
  const den = async (dich?: string) => {
    if (!dich || dangDen.current) return
    dangDen.current = true
    try { if (!daSua) await taiTruoc(dich) } finally { dangDen.current = false }
    if (conMo.current) nav(dich, { replace: true }); else boDua()
  }
  // Ô chọn đối tượng là ô duy nhất có dấu + (data-them)
  const nutThemDT = () => than.current?.querySelector<HTMLElement>('[data-them]')
  const chonDT = () => { const o = nutThemDT()?.closest('[data-combo]')?.querySelector('input'); o?.focus(); o?.click() }
  const dongMoi = useRef(themDong); dongMoi.current = themDong
  const themDongPhim = () => {
    (document.activeElement as HTMLElement | null)?.blur()
    setTimeout(() => {
      flushSync(() => dongMoi.current?.())
      than.current?.querySelector<HTMLElement>('[data-luoi] tbody tr:last-child input:not([readonly])')?.focus()
    }, 0)
  }
  useLop(true, { onEsc: dong, onSave, onSaveNew, onSaveClose, phim: {
    ...phim, f3: chonDT, f9: () => nutThemDT()?.click(), 'ctrl+insert': themDong && themDongPhim, 'alt+b': () => void den(ke?.truoc), 'alt+n': () => void den(ke?.sau),
  } })
  const chan = useBlocker(useCallback(() => daSua && !choDi.current, [daSua, choDi]))
  useEffect(() => {
    if (chan.state !== 'blocked') return
    let con = true
    void hoiLai({ title: 'Thoát mà không cất?', message: 'Chứng từ này chưa được cất. Nếu thoát, dữ liệu vừa nhập sẽ bị mất.', ok: 'Thoát, không cất', huy: 'Ở lại', nguyHiem: true })
      .then((ok) => { if (con) { if (ok) chan.proceed?.(); else chan.reset?.() } })
    return () => { con = false }
  }, [chan.state]) // eslint-disable-line
  useEffect(() => {
    if (!daSua) return
    const f = (e: BeforeUnloadEvent) => { if (!choDi.current) e.preventDefault() }
    window.addEventListener('beforeunload', f)
    return () => window.removeEventListener('beforeunload', f)
  }, [daSua, choDi])
  return (
    <div className="flex h-full flex-col bg-nen">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-vien bg-white pr-2 pl-4">
        <h1 className="min-w-0 truncate text-base font-bold sm:text-lg">{title}</h1>
        <div className="ml-auto flex items-center gap-2">{dauPhai}<IconButton nhan="Phím tắt (Ctrl + ?)" onClick={moBangPhim}><Keyboard size={18} /></IconButton><IconButton nhan="Đóng (Esc)" onClick={dong}><X size={20} /></IconButton></div>
      </header>
      <div ref={than} className="min-h-0 flex-1 overflow-y-auto" onKeyDown={(e) => enterSangO(e, themDong)}>{children}</div>
      <footer className="flex shrink-0 flex-wrap items-center gap-2 border-t border-vien bg-white px-4 py-2.5">
        {ke && <span className="mr-1 flex">
          <IconButton nhan="Chứng từ ngay trước trong danh sách (Alt + B)" disabled={!ke.truoc} onClick={() => void den(ke.truoc)}><ChevronLeft size={19} /></IconButton>
          <IconButton nhan="Chứng từ ngay sau trong danh sách (Alt + N)" disabled={!ke.sau} onClick={() => void den(ke.sau)}><ChevronRight size={19} /></IconButton>
        </span>}
        {footer}
      </footer>
    </div>)
}

/** Quay lại màn trước, hoặc về veDau nếu mở trực tiếp bằng đường dẫn. */
export function useDong(veDau: string) {
  const nav = useNavigate()
  // idx do react-router ghi: lớn hơn 0 nghĩa là còn trang trước đó trong ứng dụng
  return useCallback(() => { if ((window.history.state as { idx?: number } | null)?.idx) nav(-1); else nav(veDau, { replace: true }) }, [nav, veDau])
}
