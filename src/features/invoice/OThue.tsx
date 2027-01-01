import { clsx } from 'clsx'
import { ChevronDown } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import { Input, Popover } from '@/components/ui'
import { bamChonHet } from '@/components/ui/nhap'
import { boDau, docSo, fmtSo } from '@/lib/format'
import type { MucThue } from '@/lib/types'

const KHONG_CHIU = 'Không chịu thuế'
const ten = (m: MucThue) => (m.vat_exempt ? KHONG_CHIU : m.vat_rate === null ? '' : `${fmtSo(m.vat_rate)}%`)

/**
 * Ô % thuế tự điền: gõ số bất kỳ, hoặc chọn từ các mức đã dùng gần đây / "Không chịu thuế" (gõ chữ k).
 * Phần mềm không viết sẵn mức thuế nào.
 */
export function OThue({ value, onChange, goiY, readOnly, loi, 'aria-label': al }: {
  value: MucThue; onChange: (m: MucThue) => void; goiY: MucThue[]; readOnly?: boolean; loi?: boolean; 'aria-label'?: string
}) {
  const khung = useRef<HTMLSpanElement>(null), o = useRef<HTMLInputElement>(null)
  const [text, datText] = useState<string | null>(null)
  // Giữ thêm bản mới nhất trong ref: Enter chọn xong là rời ô ngay, trước khi React kịp vẽ lại
  const chu = useRef<string | null>(null)
  const setText = (t: string | null) => { chu.current = t; datText(t) }
  // Chữ hiển thị đổi khi vào ô ("10%" thành "10") nên bôi đen ngay sau khi vẽ lại, vẫn trước phím kế tiếp
  const chonHet = useRef<HTMLInputElement | null>(null)
  useLayoutEffect(() => { chonHet.current?.select(); chonHet.current = null })
  const [mo, setMo] = useState(false)
  const [vt, setVt] = useState(-1)
  const goChu = (t: string) => boDau(t.trim()).startsWith('k')
  const lay = (m: MucThue) => { onChange(m); setText(null); setMo(false); setVt(-1) }
  const chot = () => { if (chu.current !== null && goChu(chu.current) && !value.vat_exempt) onChange({ vat_exempt: true, vat_rate: null }) }
  return (
    <span ref={khung} className="relative block">
      <Input ref={o} luoi loi={loi} readOnly={readOnly} inputMode="text" aria-label={al} aria-expanded={mo} value={text ?? ten(value)} className={clsx('so text-right', !readOnly && 'pr-6', value.vat_exempt && text === null && '!text-xs')}
        onMouseDown={readOnly ? undefined : bamChonHet}
        onFocus={(e) => { if (readOnly) return; setText(value.vat_exempt ? KHONG_CHIU : fmtSo(value.vat_rate)); chonHet.current = e.target }}
        onClick={() => { if (!readOnly) setMo(true) }}
        onBlur={() => { chot(); setText(null); setMo(false); setVt(-1) }}
        onChange={(e) => {
          const t = e.target.value
          setText(t); setVt(-1)
          if (goChu(t)) { setMo(true); setVt(goiY.findIndex((m) => m.vat_exempt)); return }
          setMo(false)
          const v = docSo(t, true)
          onChange({ vat_exempt: false, vat_rate: v === null ? null : Math.abs(v) })
        }}
        onKeyDown={(e) => {
          if (readOnly) return
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            if (!mo) setMo(true)
            setVt((i) => Math.max(0, Math.min(goiY.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1))))
          } else if (e.key === 'Enter' && mo && goiY[vt]) lay(goiY[vt]) // Enter vẫn nổi lên để sang ô kế
          else if (e.key === 'Enter' || e.key === 'Tab') setMo(false)
        }} />
      {!readOnly && <button type="button" tabIndex={-1} aria-label="Mở danh sách % thuế" onMouseDown={(e) => e.preventDefault()} onClick={() => { o.current?.focus(); setMo(!mo) }} className="absolute top-0 right-0 flex h-8 w-6 items-center justify-center text-mo hover:text-chu"><ChevronDown size={13} /></button>}
      {mo && !readOnly && (
        <Popover anchor={khung} width={180} align="right" onClose={() => { setMo(false); setVt(-1) }} className="py-1">
          <div onMouseDown={(e) => e.preventDefault()}>
            {goiY.map((m, i) => (
              <button key={ten(m)} type="button" tabIndex={-1} onMouseEnter={() => setVt(i)} onClick={() => { lay(m); o.current?.focus() }}
                className={clsx('block w-full px-3 py-1.5 text-left', i === vt && 'bg-brand-50', m.vat_exempt === value.vat_exempt && m.vat_rate === value.vat_rate && 'font-semibold text-brand-700')}>{ten(m)}</button>))}
            <div className="border-t border-vien px-3 pt-1.5 pb-1 text-xs text-mo">Hoặc gõ thẳng số % ghi trên hóa đơn</div>
          </div>
        </Popover>)}
    </span>)
}
