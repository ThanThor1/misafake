import { clsx } from 'clsx'
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { forwardRef, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, type InputHTMLAttributes, type ReactNode } from 'react'
import { docNgay, docSo, fmtNgay, fmtSo, fmtTien, homNay, locKhop, taoNgay } from '@/lib/format'
import { TEN_KY, tinhKy, type KieuKy, type Ky } from '@/lib/ky'
import { IconButton, Input, Popover, Select } from './index'

/**
 * Bấm chuột vào ô chưa được chọn: chọn hết nội dung ngay, không đợi nhịp vẽ sau.
 * Nếu bôi đen trễ, người gõ nhanh sẽ bị mất chữ số đầu tiên.
 */
export const bamChonHet = (e: React.MouseEvent<HTMLInputElement>) => {
  if (document.activeElement !== e.currentTarget) { e.preventDefault(); e.currentTarget.focus() }
}

type InputGoc = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>

/**
 * Ô nhập số. Mặc định là tiền (tròn đồng, tự thêm dấu chấm khi gõ).
 * thapPhan: cho nhập số lẻ bằng dấu phẩy (số lượng, đơn giá, % thuế).
 */
export const NumberInput = forwardRef<HTMLInputElement, InputGoc & { value: number | null; onChange: (v: number | null) => void; thapPhan?: boolean; choAm?: boolean; loi?: boolean; luoi?: boolean }>(
  function NumberInput({ value, onChange, thapPhan, choAm, className, onFocus, onBlur, ...p }, ref) {
    const hien = (v: number | null) => (thapPhan ? fmtSo(v) : fmtTien(v))
    const [text, setText] = useState<string | null>(null) // khác null khi đang gõ
    const conTro = useRef<{ o: HTMLInputElement; vt: number } | null>(null)
    const [, veLai] = useReducer((n: number) => n + 1, 0)
    // Đặt lại con trỏ ngay trong nhịp gõ, trước khi phím kế tiếp tới
    useLayoutEffect(() => { const c = conTro.current; if (c) { conTro.current = null; c.o.setSelectionRange(c.vt, c.vt) } })
    return (
      <Input ref={ref} inputMode={thapPhan ? 'decimal' : 'numeric'} className={clsx('so text-right', className)} value={text ?? hien(value)}
        onMouseDown={bamChonHet}
        onFocus={(e) => { setText(hien(value)); e.target.select(); onFocus?.(e) }}
        onBlur={(e) => { setText(null); onBlur?.(e) }}
        onChange={(e) => {
          const g = e.target.value
          let v = docSo(g, thapPhan)
          if (v !== null && !choAm) v = Math.abs(v)
          if (thapPhan) setText(g.replace(/[^\d.,-]/g, ''))
          else {
            // giữ con trỏ đúng chỗ sau khi tự thêm dấu chấm: đếm số chữ số bên phải con trỏ
            const o = e.target, phai = g.slice(o.selectionStart ?? g.length).replace(/\D/g, '').length
            const moi = v === null ? (choAm && g.trim().startsWith('-') ? '-' : '') : (choAm && v === 0 && g.trim().startsWith('-') ? '-0' : fmtTien(v))
            setText(moi)
            let i = moi.length, d = phai
            while (d > 0 && i > 0) { i--; if (/\d/.test(moi[i])) d-- }
            conTro.current = { o, vt: i }
            veLai()
          }
          onChange(v)
        }} {...p} />
    )
  })

const THU = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
function Lich({ value, onPick }: { value: string; onPick: (iso: string) => void }) {
  const moc = value || homNay()
  const [[y, m], setThang] = useState(() => moc.split('-').map(Number) as [number, number])
  const doi = (d: number) => { const t = new Date(Date.UTC(y, m - 1 + d, 1)); setThang([t.getUTCFullYear(), t.getUTCMonth() + 1]) }
  const lech = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, so = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return (
    <div className="w-60 p-2" onMouseDown={(e) => e.preventDefault()}>
      <div className="mb-1 flex items-center justify-between">
        <IconButton nhan="Tháng trước" className="!size-7" onClick={() => doi(-1)}><ChevronLeft size={16} /></IconButton>
        <span className="font-semibold">Tháng {m}/{y}</span>
        <IconButton nhan="Tháng sau" className="!size-7" onClick={() => doi(1)}><ChevronRight size={16} /></IconButton>
      </div>
      <div className="grid grid-cols-7 text-center">
        {THU.map((t) => <span key={t} className="py-1 text-2xs text-mo">{t}</span>)}
        {Array.from({ length: lech }, (_, i) => <span key={'x' + i} />)}
        {Array.from({ length: so }, (_, i) => {
          const iso = taoNgay(y, m, i + 1)!
          return <button key={iso} type="button" onClick={() => onPick(iso)} className={clsx('so size-8 rounded text-sm', iso === value ? 'bg-brand-600 text-white' : iso === homNay() ? 'bg-brand-50 font-semibold text-brand-700' : 'hover:bg-[#eef1f4]')}>{i + 1}</button>
        })}
      </div>
      <button type="button" className="mt-1 w-full rounded py-1 text-brand-700 hover:bg-brand-50" onClick={() => onPick(homNay())}>Hôm nay</button>
    </div>
  )
}

/** Ô ngày dd/mm/yyyy. Giá trị vào ra là chuỗi ISO yyyy-mm-dd, rỗng là chưa nhập. Gõ tắt được: 5/3, 050326. */
export function DateInput({ value, onChange, className, disabled, readOnly, loi, id, luoi, placeholder = 'dd/mm/yyyy', 'aria-label': al }: {
  value: string; onChange: (iso: string) => void; className?: string; disabled?: boolean; readOnly?: boolean; loi?: boolean; id?: string; luoi?: boolean; placeholder?: string; 'aria-label'?: string
}) {
  const khung = useRef<HTMLSpanElement>(null)
  const [text, setText] = useState<string | null>(null)
  const [mo, setMo] = useState(false)
  const khoa = disabled || readOnly
  const sai = text !== null && text !== '' && docNgay(text) === null
  return (
    <span ref={khung} className={clsx('relative block', className)}>
      <Input id={id} luoi={luoi} aria-label={al} inputMode="numeric" placeholder={placeholder} disabled={disabled} readOnly={readOnly} loi={loi || (sai && !mo)} value={text ?? fmtNgay(value)} className="so pr-7"
        onMouseDown={khoa ? undefined : bamChonHet} onFocus={(e) => { if (!khoa) { setText(fmtNgay(value)); e.target.select() } }}
        onChange={(e) => { setText(e.target.value); const v = docNgay(e.target.value); if (v && e.target.value.length >= 8) onChange(v); if (e.target.value === '') onChange('') }}
        onBlur={() => { if (text !== null) { const v = docNgay(text); if (v) onChange(v); setText(null) } }} />
      {!khoa && <button type="button" tabIndex={-1} aria-label="Mở lịch" onClick={() => setMo((o) => !o)} className="absolute top-0 right-0 flex h-8 w-7 items-center justify-center text-mo hover:text-chu"><CalendarDays size={15} /></button>}
      {mo && <Popover anchor={khung} onClose={() => setMo(false)}><Lich value={value} onPick={(v) => { onChange(v); setText(null); setMo(false) }} /></Popover>}
    </span>
  )
}

export interface CotChon<T> { header: string; width?: number | string; render: (x: T) => ReactNode }
/**
 * Ô chọn gõ để tìm (không cần gõ dấu). Mũi tên để di chuyển, Enter để chọn rồi sang ô kế.
 * onCreate: hiện dấu + để thêm mới ngay tại chỗ, nhận chữ đang gõ.
 */
export function ComboBox<T>({ items, value, onChange, getKey, getText, getSearch, cot, onCreate, createLabel = 'Thêm mới', placeholder, disabled, readOnly, loi, luoi, className, dropWidth, id, autoFocus, 'aria-label': al }: {
  items: T[]; value: string | null; onChange: (x: T | null) => void; getKey: (x: T) => string; getText: (x: T) => string; getSearch: (x: T) => string
  cot: CotChon<T>[]; onCreate?: (text: string) => void; createLabel?: string; placeholder?: string; disabled?: boolean; readOnly?: boolean; loi?: boolean; luoi?: boolean
  className?: string; dropWidth?: number; id?: string; autoFocus?: boolean; 'aria-label'?: string
}) {
  const khung = useRef<HTMLSpanElement>(null), oChu = useRef<HTMLInputElement>(null), ds = useRef<HTMLDivElement>(null)
  const [mo, setMo] = useState(false)
  const [text, setText] = useState<string | null>(null)
  const [vt, setVt] = useState(0)
  const chon = useMemo(() => items.find((x) => getKey(x) === value) ?? null, [items, value]) // eslint-disable-line
  // danh sách chưa tải xong thì không hiện mã kỹ thuật (uuid)
  const hien = chon ? getText(chon) : /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(value ?? '') ? '' : value ?? ''
  const loc = useMemo(() => {
    const q = text ?? ''
    if (!q || q === hien) return items.slice(0, 200)
    return locKhop(q, items, getText, getSearch).slice(0, 200)
  }, [items, text, hien]) // eslint-disable-line
  const khoa = disabled || readOnly
  const daGo = text !== null && text !== hien
  useEffect(() => { ds.current?.querySelector('[data-chon=true]')?.scrollIntoView({ block: 'nearest' }) }, [vt, mo])
  const moRa = () => { setMo(true); setVt(Math.max(0, chon ? items.slice(0, 200).indexOf(chon) : 0)) }
  const lay = (x: T | null) => { onChange(x); setText(null); setMo(false) }
  const phai = (onCreate ? 28 : 0)
  return (
    <span ref={khung} data-combo="" className={clsx('relative block', className)}>
      <Input ref={oChu} id={id} role="combobox" aria-expanded={mo} aria-label={al} autoFocus={autoFocus} luoi={luoi} loi={loi} disabled={disabled} readOnly={readOnly} placeholder={placeholder} value={text ?? hien} style={khoa ? undefined : { paddingRight: phai + 24 }}
        onMouseDown={khoa ? undefined : bamChonHet} onFocus={(e) => { if (!khoa) e.target.select() }}
        onClick={() => { if (!khoa && !mo) moRa() }}
        onChange={(e) => { setText(e.target.value); setVt(0); setMo(true) }}
        onBlur={() => { if (text === '' && value) onChange(null); setText(null); setMo(false) }}
        onKeyDown={(e) => {
          if (khoa) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            if (!mo) return moRa()
            setVt((i) => Math.max(0, Math.min(loc.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))))
          } else if ((e.key === 'Enter' || e.key === 'Tab') && mo) {
            if (text === '') lay(null)
            else if (loc[vt] && (daGo || e.key === 'Enter')) lay(loc[vt])
            else if (daGo && !loc.length && onCreate && e.key === 'Enter') { e.preventDefault(); const t = text!; setText(null); setMo(false); onCreate(t) }
            else setMo(false)
          }
        }} />
      {!khoa && (
        <span className="absolute top-0 right-0 flex h-8 items-center">
          <button type="button" tabIndex={-1} aria-label="Mở danh sách" onMouseDown={(e) => e.preventDefault()} onClick={() => { oChu.current?.focus(); if (mo) setMo(false); else moRa() }} className="flex h-8 w-6 items-center justify-center text-mo hover:text-chu"><ChevronDown size={14} /></button>
          {onCreate && <button type="button" data-them="" tabIndex={-1} title={`${createLabel} (F9)`} aria-label={createLabel} onMouseDown={(e) => e.preventDefault()} onClick={() => { const t = daGo ? text! : ''; setMo(false); setText(null); onCreate(t) }} className="flex h-[30px] w-7 items-center justify-center rounded-r border-l border-vien bg-brand-50 text-brand-700 hover:bg-brand-100"><Plus size={15} /></button>}
        </span>
      )}
      {mo && !khoa && (
        <Popover anchor={khung} width={dropWidth ?? 'anchor'} onClose={() => { setMo(false); setText(null) }}>
          <div ref={ds} onMouseDown={(e) => e.preventDefault()}>
            {loc.length > 0 ? (
              <table className="w-full border-collapse text-sm">
                <thead><tr className="sticky top-0 bg-[#f1f4f7]">{cot.map((c) => <th key={c.header} style={{ width: c.width }} className="px-2.5 py-1.5 text-left text-xs font-semibold text-[#465361]">{c.header}</th>)}</tr></thead>
                <tbody>{loc.map((x, i) => (
                  <tr key={getKey(x)} data-chon={i === vt} onMouseEnter={() => setVt(i)} onClick={() => { lay(x); oChu.current?.focus() }} className={clsx('cursor-pointer', i === vt && 'bg-brand-50', getKey(x) === value && 'font-semibold text-brand-700')}>
                    {cot.map((c) => <td key={c.header} className="px-2.5 py-1.5 align-top">{c.render(x)}</td>)}
                  </tr>))}</tbody>
              </table>
            ) : <div className="px-3 py-3 text-mo">Không tìm thấy{text ? ` "${text}"` : ' dữ liệu nào'}.</div>}
            {onCreate && loc.length === 0 && <button type="button" onClick={() => { const t = daGo ? text! : ''; setMo(false); setText(null); onCreate(t) }} className="flex w-full items-center gap-2 border-t border-vien px-3 py-2 font-medium text-brand-700 hover:bg-brand-50"><Plus size={15} />{createLabel}{daGo && ` "${text}"`}</button>}
          </div>
        </Popover>
      )}
    </span>
  )
}

/** Chọn kỳ xem số liệu */
export function PeriodPicker({ value, onChange }: { value: Ky; onChange: (k: Ky) => void }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <Select<KieuKy> aria-label="Kỳ" className="w-32" value={value.kieu} onChange={(k) => onChange(k === 'tuy-chon' ? { ...value, kieu: k } : tinhKy(k))} options={(Object.keys(TEN_KY) as KieuKy[]).map((k) => ({ value: k, label: TEN_KY[k] }))} />
      {value.kieu === 'tuy-chon'
        ? <><DateInput aria-label="Từ ngày" className="w-32" value={value.tu} onChange={(v) => v && onChange({ ...value, tu: v, den: v > value.den ? v : value.den })} /><span className="text-mo">–</span><DateInput aria-label="Đến ngày" className="w-32" value={value.den} onChange={(v) => v && onChange({ ...value, den: v, tu: v < value.tu ? v : value.tu })} /></>
        : <span className="so text-xs text-mo">{fmtNgay(value.tu)} – {fmtNgay(value.den)}</span>}
    </span>
  )
}
