import { clsx } from 'clsx'
import { AlertTriangle, CheckCircle2, ChevronDown, Inbox, Info, Loader2, RefreshCw, X, XCircle } from 'lucide-react'
import {
  forwardRef, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type RefObject, type TextareaHTMLAttributes,
} from 'react'
import { createPortal } from 'react-dom'
import { fmtTien } from '@/lib/format'
import { thongBaoLoi } from '@/lib/loi'
import { tenToHop, useLop } from './lop'

export { useLop, enterSangO, tenToHop } from './lop'

// ---------------- Nút ----------------
type KieuNut = 'chinh' | 'vien' | 'nhat' | 'nguy-hiem' | 'chu'
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { kieu?: KieuNut; icon?: ReactNode; dangChay?: boolean }>(
  function Button({ kieu = 'vien', icon, dangChay, className, children, disabled, type = 'button', ...p }, ref) {
    return (
      <button ref={ref} type={type} disabled={disabled || dangChay} className={clsx(
        'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded px-3 text-sm font-medium whitespace-nowrap transition-colors disabled:opacity-55',
        kieu === 'chinh' && 'bg-brand-600 text-white hover:bg-brand-700',
        kieu === 'vien' && 'border border-[#c5cdd6] bg-white text-chu hover:bg-[#f4f6f8]',
        kieu === 'nhat' && 'bg-brand-50 text-brand-700 hover:bg-brand-100',
        kieu === 'nguy-hiem' && 'bg-am text-white hover:bg-red-800',
        kieu === 'chu' && 'px-1.5 text-brand-700 hover:underline',
        className)} {...p}>
        {dangChay ? <Loader2 size={15} className="animate-spin" /> : icon}{children}
      </button>
    )
  })

/** Nút chỉ có biểu tượng, luôn kèm chú thích */
export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { nhan: string }>(
  function IconButton({ nhan, className, type = 'button', ...p }, ref) {
    return <button ref={ref} type={type} title={nhan} aria-label={nhan} className={clsx('inline-flex size-8 shrink-0 items-center justify-center rounded text-mo hover:bg-[#eef1f4] hover:text-chu disabled:opacity-50', className)} {...p} />
  })

// ---------------- Ô nhập ----------------
export function Field({ label, required, error, hint, className, children }: { label?: ReactNode; required?: boolean; error?: string; hint?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <label className={clsx('block min-w-0', className)}>
      {label && <span className="mb-1 block text-xs font-medium text-[#465361]">{label}{required && <span className="text-am"> *</span>}</span>}
      {children}
      {error ? <span className="mt-0.5 block text-xs text-am">{error}</span> : hint ? <span className="mt-0.5 block text-xs text-mo">{hint}</span> : null}
    </label>
  )
}
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { loi?: boolean; luoi?: boolean }>(
  function Input({ loi, luoi, className, ...p }, ref) {
    return <input ref={ref} autoComplete="off" aria-invalid={loi || undefined} className={clsx('o-nhap', luoi && 'o-luoi', className)} {...p} />
  })
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...p }, ref) { return <textarea ref={ref} rows={2} className={clsx('o-nhap !h-auto py-1.5', className)} {...p} /> })

export function Select<T extends string>({ value, onChange, options, className, disabled, 'aria-label': al }: {
  value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; className?: string; disabled?: boolean; 'aria-label'?: string
}) {
  return (
    <span className={clsx('relative inline-block', className)}>
      <select aria-label={al} disabled={disabled} value={value} onChange={(e) => onChange(e.target.value as T)} className="o-nhap appearance-none truncate pr-7">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={14} className="pointer-events-none absolute top-2 right-2 text-mo" />
    </span>
  )
}
export function Checkbox({ checked, onChange, disabled, nhan, motPhan, children }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; nhan?: string; motPhan?: boolean; children?: ReactNode }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (ref.current) ref.current.indeterminate = Boolean(motPhan && !checked) }, [motPhan, checked])
  return (
    <label className={clsx('inline-flex items-center gap-2 align-middle select-none', disabled ? 'opacity-60' : 'cursor-pointer')}>
      <input ref={ref} type="checkbox" aria-label={nhan} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="size-4 shrink-0 accent-brand-600" />
      {children}
    </label>
  )
}
export function Switch({ checked, onChange, children, disabled }: { checked: boolean; onChange: (v: boolean) => void; children?: ReactNode; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={checked} disabled={disabled} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2 disabled:opacity-60">
      <span className={clsx('relative h-[18px] w-8 rounded-full transition-colors', checked ? 'bg-brand-600' : 'bg-[#b7c0ca]')}>
        <span className={clsx('absolute top-0.5 size-3.5 rounded-full bg-white shadow transition-all', checked ? 'left-4' : 'left-0.5')} />
      </span>{children}
    </button>
  )
}

// ---------------- Hộp nổi neo theo một phần tử, không bị khung cuộn cắt mất ----------------
export function Popover({ anchor, onClose, children, width, align = 'left', className }: {
  anchor: RefObject<HTMLElement | null>; onClose: () => void; children: ReactNode; width?: number | 'anchor'; align?: 'left' | 'right'; className?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [vt, setVt] = useState<React.CSSProperties>({ visibility: 'hidden' })
  const dong = useRef(onClose); dong.current = onClose
  useLop(true, { onEsc: onClose }, true)
  useLayoutEffect(() => {
    const dat = () => {
      const a = anchor.current?.getBoundingClientRect(), h = ref.current
      if (!a || !h) return
      const rong = width === 'anchor' ? a.width : Math.min(width ?? h.offsetWidth, window.innerWidth - 16)
      const cao = h.scrollHeight, duoi = window.innerHeight - a.bottom - 8, len = cao > duoi && a.top > duoi
      const trai = Math.max(8, Math.min(align === 'right' ? a.right - rong : a.left, window.innerWidth - rong - 8))
      setVt({ left: trai, width: width ? rong : undefined, maxHeight: Math.max(120, (len ? a.top : window.innerHeight - a.bottom) - 12), ...(len ? { bottom: window.innerHeight - a.top + 4 } : { top: a.bottom + 4 }) })
    }
    dat()
    const ro = new ResizeObserver(dat)
    if (ref.current) ro.observe(ref.current)
    window.addEventListener('scroll', dat, true); window.addEventListener('resize', dat)
    return () => { ro.disconnect(); window.removeEventListener('scroll', dat, true); window.removeEventListener('resize', dat) }
  }, [anchor, width, align])
  useEffect(() => {
    const f = (e: MouseEvent) => {
      const t = e.target as Node
      if (!ref.current?.contains(t) && !anchor.current?.contains(t)) dong.current()
    }
    document.addEventListener('mousedown', f)
    return () => document.removeEventListener('mousedown', f)
  }, [anchor])
  return createPortal(<div ref={ref} style={vt} className={clsx('hien fixed z-[70] overflow-auto rounded-md border border-vien bg-white shadow-lg', className)}>{children}</div>, document.body)
}

export interface MucMenu { label: string; phim?: string; icon?: ReactNode; onClick: () => void; nguyHiem?: boolean; vach?: boolean; an?: boolean; disabled?: boolean }
export function Menu({ trigger, items, align = 'right', width = 190 }: { trigger: (p: { ref: RefObject<HTMLButtonElement | null>; onClick: (e: React.MouseEvent) => void; open: boolean }) => ReactNode; items: MucMenu[]; align?: 'left' | 'right'; width?: number }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      {trigger({ ref, open, onClick: (e) => { e.stopPropagation(); setOpen((o) => !o) } })}
      {open && (
        <Popover anchor={ref} onClose={() => setOpen(false)} align={align} width={width} className="py-1">
          <div role="menu">
            {items.filter((m) => !m.an).map((m) => (
              <button key={m.label} type="button" role="menuitem" disabled={m.disabled} onClick={(e) => { e.stopPropagation(); setOpen(false); m.onClick() }}
                className={clsx('flex w-full items-center gap-2.5 px-3 py-1.5 text-left hover:bg-brand-50 disabled:opacity-50', m.nguyHiem ? 'text-am' : 'text-chu', m.vach && 'mt-1 border-t border-vien pt-2')}>
                {items.some((x) => x.icon) && <span className="flex w-4 justify-center text-mo">{m.icon}</span>}<span className="min-w-0 flex-1">{m.label}</span>{m.phim && <span className="text-2xs text-mo">{m.phim}</span>}
              </button>
            ))}
          </div>
        </Popover>
      )}
    </>
  )
}

/** Nút có thêm mũi tên: bấm phần chữ là làm ngay việc hay dùng, bấm mũi tên để chọn việc khác. */
export function NutTach({ kieu = 'chinh', items, width, nhanMui, lop, children, ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { kieu?: KieuNut; icon?: ReactNode; dangChay?: boolean; items: MucMenu[]; width?: number; nhanMui: string; lop?: string }) {
  return (
    <span className="inline-flex shrink-0">
      <Button kieu={kieu} className={clsx('rounded-r-none', lop)} {...p}>{children}</Button>
      <Menu items={items} width={width} trigger={({ ref, onClick, open }) => (
        <Button ref={ref} kieu={kieu} disabled={p.disabled || p.dangChay} title={nhanMui} aria-label={nhanMui} aria-expanded={open} onClick={onClick}
          className={clsx('rounded-l-none !px-1.5', kieu === 'chinh' ? 'border-l border-white/35' : kieu === 'vien' && 'border-l-0', lop)}><ChevronDown size={15} /></Button>)} />
    </span>)
}

// ---------------- Hộp thoại ----------------
export function Modal({ title, onClose, children, footer, width = 560, onSave }: { title: ReactNode; onClose: () => void; children: ReactNode; footer?: ReactNode; width?: number; onSave?: () => void }) {
  const id = useId(), ref = useRef<HTMLDivElement>(null)
  useLop(true, { onEsc: onClose, onSave })
  useEffect(() => {
    const truoc = document.activeElement as HTMLElement | null
    if (!ref.current?.contains(document.activeElement)) (ref.current?.querySelector<HTMLElement>('[data-tu-dong], input:not([type=checkbox]):not([readonly]):not([disabled]), textarea') ?? ref.current)?.focus()
    return () => truoc?.focus?.()
  }, [])
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/40 p-3 sm:items-center sm:p-6">
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} style={{ maxWidth: width }} className="hien flex max-h-full w-full flex-col rounded-lg bg-white shadow-xl outline-none"
        onKeyDown={(e) => {
          if (e.key !== 'Tab') return
          const ds = ref.current!.querySelectorAll<HTMLElement>('button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([tabindex="-1"]), select:not([disabled]), textarea:not([disabled]), a[href]')
          if (!ds.length) return
          const dau = ds[0], cuoi = ds[ds.length - 1]
          if (e.shiftKey && document.activeElement === dau) { e.preventDefault(); cuoi.focus() }
          else if (!e.shiftKey && document.activeElement === cuoi) { e.preventDefault(); dau.focus() }
        }}>
        <div className="flex items-center justify-between border-b border-vien py-2.5 pr-2.5 pl-5">
          <h2 id={id} className="text-base font-semibold">{title}</h2>
          <IconButton nhan="Đóng" onClick={onClose}><X size={18} /></IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-vien px-5 py-3">{footer}</div>}
      </div>
    </div>, document.body)
}

// ---------------- Kho nhỏ cho thông báo và hộp hỏi lại (gọi được ở bất cứ đâu) ----------------
function taoKho<T>(v: T) {
  const ds = new Set<() => void>()
  return { get: () => v, set: (m: T) => { v = m; ds.forEach((f) => f()) }, sub: (f: () => void) => { ds.add(f); return () => { ds.delete(f) } } }
}
type KieuTB = 'ok' | 'loi' | 'canh-bao' | 'tin'
interface ThongBao { id: number; kieu: KieuTB; text: string }
const khoTB = taoKho<ThongBao[]>([])
let soTB = 0
function baoTin(kieu: KieuTB, text: string, giay: number) {
  const id = ++soTB
  khoTB.set([...khoTB.get().filter((t) => t.text !== text), { id, kieu, text }].slice(-4))
  setTimeout(() => khoTB.set(khoTB.get().filter((t) => t.id !== id)), giay * 1000)
}
/** toast.ok('Đã cất'), toast.loi(error), toast.canhBao('...') */
export const toast = {
  ok: (t: string) => baoTin('ok', t, 3.5),
  loi: (e: unknown) => baoTin('loi', typeof e === 'string' ? e : thongBaoLoi(e), 9),
  canhBao: (t: string) => baoTin('canh-bao', t, 9),
  tin: (t: string) => baoTin('tin', t, 5),
}

interface HoiLai { title: string; message: ReactNode; ok?: string; huy?: string; nguyHiem?: boolean }
const khoHoi = taoKho<(HoiLai & { xong: (v: boolean) => void }) | null>(null)
/** const dongY = await hoiLai({ title, message, ok: 'Xóa', nguyHiem: true }) */
export const hoiLai = (h: HoiLai) => new Promise<boolean>((r) => { khoHoi.get()?.xong(false); khoHoi.set({ ...h, xong: (v) => { khoHoi.set(null); r(v) } }) })

const PHIM_TAT: [string, [string, string][]][] = [
  ['Khi nhập chứng từ', [
    ['Ctrl + S', 'Cất, vẫn ở lại chứng từ'], ['Ctrl + Shift + S', 'Cất và Thêm'], ['Ctrl + Q', 'Cất và Đóng'], ['Enter', 'Sang ô kế tiếp'],
    ['Ctrl + Insert', 'Thêm dòng'], ['Ctrl + Delete', 'Xóa dòng đang đứng'], ['F3', 'Đến ô chọn khách hàng, nhà cung cấp'], ['F9', 'Thêm nhanh khách hàng, nhà cung cấp'],
    ['Ctrl + U', 'Hoãn: bỏ phần đang sửa, xem lại bản đã cất'], ['Esc', 'Đóng'],
  ]],
  ['Khi xem chứng từ', [
    ['Ctrl + 1', 'Thêm chứng từ mới cùng loại'], ['Ctrl + E', 'Sửa'], ['Ctrl + D', 'Xóa'], ['Ctrl + Shift + C', 'Nhân bản'], ['Alt + B', 'Chứng từ ngay trước'], ['Alt + N', 'Chứng từ ngay sau'],
  ]],
  ['Ở màn danh sách', [
    ['Ctrl + 1', 'Thêm mới (Tiền mặt, Tiền gửi: thu tiền)'], ['Ctrl + 2', 'Chi tiền (Tiền mặt, Tiền gửi)'], ['Ctrl + E', 'Sửa dòng đang chọn'], ['Ctrl + D', 'Xóa dòng đang chọn'], ['Ctrl + Shift + C', 'Nhân bản dòng đang chọn'],
  ]],
]
const khoPhim = taoKho(false)
/** Mở bảng liệt kê phím tắt (cũng mở được bằng Ctrl + ?) */
export const moBangPhim = () => khoPhim.set(true)

/** Đặt một lần ở gốc ứng dụng */
export function LopNoi() {
  const bangPhim = useSyncExternalStore(khoPhim.sub, khoPhim.get)
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (['ctrl+/', 'ctrl+shift+/'].includes(tenToHop(e))) { e.preventDefault(); khoPhim.set(!khoPhim.get()) } }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [])
  const tb = useSyncExternalStore(khoTB.sub, khoTB.get)
  const h = useSyncExternalStore(khoHoi.sub, khoHoi.get)
  const ICON = { ok: <CheckCircle2 size={18} className="text-brand-600" />, loi: <XCircle size={18} className="text-am" />, 'canh-bao': <AlertTriangle size={18} className="text-amber-600" />, tin: <Info size={18} className="text-sky-700" /> }
  return (
    <>
      {h && (
        <Modal title={h.title} width={440} onClose={() => h.xong(false)} footer={<>
          <Button onClick={() => h.xong(false)}>{h.huy ?? 'Không'}</Button>
          <Button data-tu-dong kieu={h.nguyHiem ? 'nguy-hiem' : 'chinh'} onClick={() => h.xong(true)}>{h.ok ?? 'Đồng ý'}</Button>
        </>}><div className="leading-relaxed whitespace-pre-line">{h.message}</div></Modal>
      )}
      {bangPhim && (
        <Modal title="Phím tắt" width={760} onClose={() => khoPhim.set(false)} footer={<Button data-tu-dong kieu="chinh" onClick={() => khoPhim.set(false)}>Đóng</Button>}>
          <div className="gap-x-8 sm:columns-2">{PHIM_TAT.map(([ten, ds]) => (
            <section key={ten} className="mb-4 break-inside-avoid">
              <h3 className="mb-1 font-semibold text-brand-700">{ten}</h3>
              <dl>{ds.map(([p, viec]) => <div key={p} className="flex gap-3 border-b border-[#edf0f3] py-1.5"><dt className="w-32 shrink-0 font-medium">{p}</dt><dd className="min-w-0 flex-1 text-mo">{viec}</dd></div>)}</dl>
            </section>))}</div>
        </Modal>)}
      {createPortal(
        <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-2 z-[80] mx-auto flex w-[min(400px,calc(100vw-24px))] flex-col gap-2">
          {tb.map((t) => (
            <div key={t.id} role={t.kieu === 'loi' ? 'alert' : 'status'} className="hien pointer-events-auto flex items-start gap-2.5 rounded-md border border-vien bg-white px-3 py-2.5 shadow-lg">
              <span className="mt-px shrink-0">{ICON[t.kieu]}</span><span className="min-w-0 flex-1 break-words">{t.text}</span>
              <button type="button" aria-label="Tắt thông báo" onClick={() => khoTB.set(khoTB.get().filter((x) => x.id !== t.id))} className="shrink-0 text-mo hover:text-chu"><X size={15} /></button>
            </div>
          ))}
        </div>, document.body)}
    </>
  )
}

// ---------------- Trạng thái đang tải / trống / lỗi ----------------
export function DangTai({ text = 'Đang tải dữ liệu…', className }: { text?: string; className?: string }) {
  return <div role="status" className={clsx('flex items-center justify-center gap-2 py-12 text-mo', className)}><Loader2 size={18} className="animate-spin text-brand-600" />{text}</div>
}
export function TrangThaiLoi({ error, onRetry, className }: { error: unknown; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={clsx('flex flex-col items-center justify-center gap-3 px-4 py-12 text-center', className)}>
      <XCircle size={30} className="text-am" /><div className="max-w-md">{thongBaoLoi(error)}</div>
      {onRetry && <Button icon={<RefreshCw size={15} />} onClick={onRetry}>Thử lại</Button>}
    </div>
  )
}
export function TrangThaiTrong({ title, hint, action, className }: { title: string; hint?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={clsx('flex flex-col items-center justify-center gap-1.5 px-4 py-12 text-center', className)}>
      <Inbox size={34} strokeWidth={1.4} className="text-[#a9b4bf]" /><div className="font-medium">{title}</div>
      {hint && <div className="max-w-md text-mo">{hint}</div>}{action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

// ---------------- Khác ----------------
type Mau = 'thu' | 'chi' | 'am' | 'chinh' | 'thuong'
const MAU_CHU: Record<Mau, string> = { thu: 'text-thu', chi: 'text-chi', am: 'text-am', chinh: 'text-brand-700', thuong: 'text-chu' }
/** Thẻ số liệu đầu trang danh sách */
export function StatCard({ label, value, mau = 'thuong', sub, icon, onClick, loading }: { label: string; value: number | null | undefined; mau?: Mau; sub?: ReactNode; icon?: ReactNode; onClick?: () => void; loading?: boolean }) {
  const The = onClick ? 'button' : 'div'
  return (
    <The {...(onClick ? { type: 'button' as const, onClick } : {})} className={clsx('khoi flex min-w-0 items-center gap-3 px-4 py-2.5 text-left', onClick && 'hover:border-brand-400')}>
      {icon && <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">{icon}</span>}
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-mo">{label}</span>
        {loading ? <span className="mt-1 block h-5 w-28 animate-pulse rounded bg-[#e8ecf0]" /> : <span className={clsx('so block truncate text-lg leading-6 font-semibold', (value ?? 0) < 0 ? 'text-am' : MAU_CHU[mau])}>{fmtTien(value ?? 0)}</span>}
        {sub && <span className="block truncate text-xs text-mo">{sub}</span>}
      </span>
    </The>
  )
}
export function Tien({ v, mau, dam, rongKhi0 }: { v: number | null | undefined; mau?: Mau; dam?: boolean; rongKhi0?: boolean }) {
  if (rongKhi0 && !v) return null
  return <span className={clsx('so', (v ?? 0) < 0 ? 'text-am' : mau && MAU_CHU[mau], dam && 'font-semibold')}>{fmtTien(v ?? 0)}</span>
}
export function Badge({ mau, children }: { mau: 'xanh' | 'vang' | 'do' | 'xam' | 'lam'; children: ReactNode }) {
  return <span className={clsx('inline-block rounded-full px-2 py-0.5 text-2xs font-medium whitespace-nowrap', {
    xanh: 'bg-brand-50 text-brand-700', vang: 'bg-amber-50 text-amber-800', do: 'bg-red-50 text-red-700', xam: 'bg-[#eef1f4] text-[#465361]', lam: 'bg-sky-50 text-sky-800' }[mau])}>{children}</span>
}
export function Tabs<T extends string>({ value, onChange, items }: { value: T; onChange: (v: T) => void; items: { value: T; label: string }[] }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto">
      {items.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={t.value === value} onClick={() => onChange(t.value)}
          className={clsx('-mb-px border-b-2 px-3 py-2 font-medium whitespace-nowrap', t.value === value ? 'border-brand-600 text-brand-700' : 'border-transparent text-mo hover:text-chu')}>{t.label}</button>
      ))}
    </div>
  )
}
export function CanhBao({ children, mau = 'vang', action }: { children: ReactNode; mau?: 'vang' | 'do' | 'lam'; action?: ReactNode }) {
  return (
    <div role="note" className={clsx('flex items-start gap-2 rounded-md border px-3 py-2', { vang: 'border-amber-200 bg-amber-50 text-amber-900', do: 'border-red-200 bg-red-50 text-red-900', lam: 'border-sky-200 bg-sky-50 text-sky-900' }[mau])}>
      {mau === 'lam' ? <Info size={16} className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" />}<div className="min-w-0 flex-1">{children}</div>{action}
    </div>
  )
}
