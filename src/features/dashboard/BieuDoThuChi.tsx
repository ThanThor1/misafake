import { clsx } from 'clsx'
import { useLayoutEffect, useRef, useState } from 'react'
import { fmtSo, fmtTien } from '@/lib/format'
import { cong } from '@/lib/tien'
import type { Dashboard } from '@/lib/types'

// Cặp màu đã kiểm bằng validate_palette.js: phân biệt được với người mù màu, đủ tương phản trên nền trắng
const MAU_THU = '#0a7a52', MAU_CHI = '#c2410c'
const CAO = 250, LE = { tren: 12, duoi: 26, trai: 58, phai: 6 }

/** Chia trục thành khoảng 4 vạch tròn số */
function thangDo(max: number) {
  if (max <= 0) return { dinh: 1, vach: [0] }
  const tho = max / 4, muoi = 10 ** Math.floor(Math.log10(tho)), r = tho / muoi
  const buoc = Math.max(1, (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * muoi)
  const so = Math.ceil(max / buoc - 1e-9)
  return { dinh: so * buoc, vach: Array.from({ length: so + 1 }, (_, i) => i * buoc) }
}
/** Cả trục dùng chung một đơn vị: nghìn, tr (triệu) hoặc tỷ */
function donVi(dinh: number): [number, string] {
  return dinh >= 1e9 ? [1e9, ' tỷ'] : dinh >= 1e6 ? [1e6, ' tr'] : dinh >= 1e3 ? [1e3, ' nghìn'] : [1, '']
}
function cot(x: number, day: number, rong: number, cao: number) {
  const r = Math.min(4, rong / 2, cao), y = day - cao
  return `M${x},${day}V${y + r}Q${x},${y} ${x + r},${y}H${x + rong - r}Q${x + rong},${y} ${x + rong},${y + r}V${day}Z`
}

export function BieuDoThuChi({ data, nam, dangDoi, bang }: { data: Dashboard['monthly']; nam: number; dangDoi?: boolean; bang: boolean }) {
  const khung = useRef<HTMLDivElement>(null)
  const oThang = useRef<(SVGRectElement | null)[]>([])
  const [rong, setRong] = useState(0)
  const [chon, setChon] = useState<number | null>(null)
  const [tab, setTab] = useState(0)

  useLayoutEffect(() => {
    const el = khung.current
    if (!el) return
    const do_ = () => setRong(el.clientWidth)
    do_()
    const ro = new ResizeObserver(do_)
    ro.observe(el)
    return () => ro.disconnect()
  }, [bang])

  const tongThu = cong(data.map((m) => m.in)), tongChi = cong(data.map((m) => m.out))
  const { dinh, vach } = thangDo(Math.max(0, ...data.flatMap((m) => [m.in, m.out])))
  const [chia, dv] = donVi(dinh)
  const day = CAO - LE.duoi, caoVe = day - LE.tren
  const bang1 = Math.max(0, rong - LE.trai - LE.phai) / 12
  const rongCot = Math.max(3, Math.min(20, (bang1 * 0.66 - 2) / 2))
  const y = (v: number) => (v / dinh) * caoVe
  const trong = tongThu === 0 && tongChi === 0

  const bangSo = (
    <table className="w-full border-collapse">
      <caption className="sr-only">Thu và chi theo tháng năm {nam}, đơn vị đồng</caption>
      <thead><tr className="bg-[#f1f4f7] text-xs text-[#465361]">
        {['Tháng', 'Thu', 'Chi', 'Chênh lệch'].map((h, i) => <th key={h} scope="col" className={clsx('px-3 py-1.5 font-semibold', i ? 'text-right' : 'text-left')}>{h}</th>)}
      </tr></thead>
      <tbody>{data.map((m) => (
        <tr key={m.month} className="border-b border-[#edf0f3]"><th scope="row" className="px-3 py-1.5 text-left font-normal">Tháng {m.month}</th><td className="so px-3 text-right">{fmtTien(m.in)}</td><td className="so px-3 text-right">{fmtTien(m.out)}</td><td className={clsx('so px-3 text-right', m.in < m.out && 'text-am')}>{fmtTien(m.in - m.out)}</td></tr>))}
      </tbody>
      <tfoot><tr className="font-semibold"><th scope="row" className="px-3 py-2 text-left">Cả năm</th><td className="so px-3 text-right">{fmtTien(tongThu)}</td><td className="so px-3 text-right">{fmtTien(tongChi)}</td><td className={clsx('so px-3 text-right', tongThu < tongChi && 'text-am')}>{fmtTien(tongThu - tongChi)}</td></tr></tfoot>
    </table>)
  if (bang) return <div className={clsx('overflow-x-auto', dangDoi && 'opacity-60')}>{bangSo}</div>

  const doiThang = (i: number) => { const k = Math.max(0, Math.min(11, i)); setTab(k); oThang.current[k]?.focus() }
  const m = chon === null ? null : data[chon]
  const traiHop = chon === null ? 0 : Math.max(0, Math.min(rong - 188, chon < 6 ? LE.trai + bang1 * (chon + 1) + 4 : LE.trai + bang1 * chon - 192))
  return (
    <div className={clsx('relative transition-opacity', dangDoi && 'opacity-60')}>
      <div className="mb-1 flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#465361]">
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm" style={{ background: MAU_THU }} />Thu cả năm <b className="so text-chu">{fmtTien(tongThu)}</b></span>
        <span className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm" style={{ background: MAU_CHI }} />Chi cả năm <b className="so text-chu">{fmtTien(tongChi)}</b></span>
      </div>
      <div ref={khung} className="relative" style={{ height: CAO }} onMouseLeave={() => setChon(null)}>
        {rong > 0 && (
          <svg width={rong} height={CAO} role="group" aria-label={`Biểu đồ thu chi theo tháng năm ${nam}. Dùng phím mũi tên trái phải để xem từng tháng.`} className="block">
            {vach.map((v) => (
              <g key={v} aria-hidden="true">
                <line x1={LE.trai} x2={rong - LE.phai} y1={day - y(v)} y2={day - y(v)} stroke={v === 0 ? '#b9c2cc' : '#e8ecf0'} strokeWidth={1} shapeRendering="crispEdges" />
                <text x={LE.trai - 8} y={day - y(v) + 4} textAnchor="end" fontSize={11} fill="#64717f">{v === 0 ? '0' : fmtSo(v / chia) + dv}</text>
              </g>))}
            {data.map((t, i) => {
              const x0 = LE.trai + bang1 * i, giua = x0 + bang1 / 2
              return (
                <g key={t.month}>
                  {chon === i && <rect aria-hidden="true" x={x0} y={LE.tren} width={bang1} height={caoVe} fill="#f1f5f4" />}
                  {t.in > 0 && <path aria-hidden="true" d={cot(giua - rongCot - 1, day, rongCot, Math.max(1.5, y(t.in)))} fill={MAU_THU} />}
                  {t.out > 0 && <path aria-hidden="true" d={cot(giua + 1, day, rongCot, Math.max(1.5, y(t.out)))} fill={MAU_CHI} />}
                  <text aria-hidden="true" x={giua} y={CAO - 8} textAnchor="middle" fontSize={11} fontWeight={chon === i ? 600 : 400} fill={chon === i ? '#1c2733' : '#64717f'}>{bang1 >= 34 ? `T${t.month}` : t.month}</text>
                  <rect ref={(el) => { oThang.current[i] = el }} x={x0} y={0} width={bang1} height={CAO} fill="transparent" role="img" tabIndex={tab === i ? 0 : -1}
                    aria-label={`Tháng ${t.month}: thu ${fmtTien(t.in)} đồng, chi ${fmtTien(t.out)} đồng`} className="outline-none focus-visible:stroke-brand-400 focus-visible:[stroke-width:2]"
                    onMouseEnter={() => setChon(i)} onClick={() => setChon(i)} onFocus={() => { setChon(i); setTab(i) }} onBlur={() => setChon(null)}
                    onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); doiThang(i + 1) } else if (e.key === 'ArrowLeft') { e.preventDefault(); doiThang(i - 1) } }} />
                </g>)
            })}
          </svg>)}
        {trong && <div className="pointer-events-none absolute inset-x-0 top-20 text-center text-mo">Năm {nam} chưa có khoản thu chi nào.</div>}
        {m && !trong && (
          <div aria-hidden="true" className="pointer-events-none absolute top-1 z-10 w-[188px] rounded-md border border-vien bg-white px-3 py-2 text-xs shadow-lg" style={{ left: traiHop }}>
            <div className="mb-1 text-mo">Tháng {m.month}/{nam}</div>
            {([['Thu', m.in, MAU_THU], ['Chi', m.out, MAU_CHI]] as const).map(([ten, v, mau]) => (
              <div key={ten} className="flex items-center gap-2 leading-5"><i className="h-0.5 w-3 rounded" style={{ background: mau }} /><span className="text-mo">{ten}</span><b className="so ml-auto text-sm">{fmtTien(v)}</b></div>))}
            <div className="mt-1 flex justify-between border-t border-vien pt-1"><span className="text-mo">Chênh lệch</span><b className={clsx('so', m.in < m.out && 'text-am')}>{fmtTien(m.in - m.out)}</b></div>
          </div>)}
      </div>
      <div className="sr-only">{bangSo}</div>
    </div>)
}
