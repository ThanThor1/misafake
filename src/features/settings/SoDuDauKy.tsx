import { useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PartnerModal } from '@/components/PartnerModal'
import { Button, CanhBao, Checkbox, DangTai, Field, Input, Tabs, TrangThaiLoi, TrangThaiTrong, enterSangO, toast, useLop } from '@/components/ui'
import { DateInput, NumberInput } from '@/components/ui/nhap'
import { api, useAccounts, useOpeningBalances, usePartners, useSettings } from '@/lib/api'
import { fmtNgay, fmtTien, khop } from '@/lib/format'
import { cong } from '@/lib/tien'
import type { Ben, OpeningBalance, Settings } from '@/lib/types'
import { Khoi, useChanRoi } from './chung'

/** Số người dùng nhìn thấy: no = còn nợ (hoặc số dư tiền), ung = ứng trước */
interface GiaTri { no: number; ung: number; han: string }
interface DongDoiTuong { khoa: string; tk: string; id: string; ma: string; ten: string; mst: string; ngung: boolean }
const RONG: GiaTri = { no: 0, ung: 0, han: '' }
const khoaCua = (tk: string, id: string | null) => `${tk}|${id ?? ''}`

/** Đổi giữa bên Nợ/Có trong sổ và cách gọi dễ hiểu trên màn hình */
function tuSo(o: OpeningBalance): GiaTri {
  if (/^11[12]/.test(o.account_code)) return { no: o.debit - o.credit, ung: 0, han: '' }
  return o.account_code.startsWith('131') ? { no: o.debit, ung: o.credit, han: o.due_date ?? '' } : { no: o.credit, ung: o.debit, han: o.due_date ?? '' }
}
function raSo(khoa: string, g: GiaTri) {
  const [tk, id] = khoa.split('|')
  if (!id) return { account_code: tk, partner_id: null, debit: Math.max(g.no, 0), credit: Math.max(-g.no, 0), due_date: null }
  const due_date = g.no > 0 && g.han ? g.han : null
  return tk.startsWith('131') ? { account_code: tk, partner_id: id, debit: g.no, credit: g.ung, due_date } : { account_code: tk, partner_id: id, debit: g.ung, credit: g.no, due_date }
}
const giong = (a: GiaTri, b: GiaTri) => a.no === b.no && a.ung === b.ung && (a.no > 0 ? a.han : '') === (b.no > 0 ? b.han : '')

export function SoDuDauKy({ s }: { s: Settings }) {
  const qc = useQueryClient()
  const tk = useAccounts(), dt = usePartners(), dk = useOpeningBalances()
  const { refetch: taiThietLap } = useSettings()
  const [ngay, setNgay] = useState<string | null>(null)
  const [sua, setSua] = useState<Record<string, GiaTri>>({})
  const [ben, setBen] = useState<Ben>('receivable')
  const [q, setQ] = useState('')
  const [chiCo, setChiCo] = useState(false)
  const [soHien, setSoHien] = useState(100)
  const [them, setThem] = useState(false)
  const [dangCat, setDangCat] = useState(false)

  const goc = useMemo(() => new Map((dk.data ?? []).map((o) => [khoaCua(o.account_code, o.partner_id), tuSo(o)])), [dk.data])
  const xem = (k: string): GiaTri => sua[k] ?? goc.get(k) ?? RONG
  const dat = (k: string, p: Partial<GiaTri>) => setSua((x) => ({ ...x, [k]: { ...(x[k] ?? goc.get(k) ?? RONG), ...p } }))
  const thayDoi = Object.entries(sua).filter(([k, g]) => !giong(g, goc.get(k) ?? RONG))
  const doiNgay = ngay !== null && ngay !== s.start_date
  const daSua = thayDoi.length > 0 || doiNgay
  useChanRoi(daSua)

  // Quỹ và ngân hàng: tài khoản mặc định, tài khoản đang có số dư, và các tài khoản chi tiết đang dùng
  const tien = useMemo(() => {
    const ds = tk.data ?? [], coCon = new Set(ds.map((a) => a.parent_code))
    return ds.filter((a) => /^11[12]/.test(a.code) && (a.code === s.acc_cash || a.code === s.acc_bank || goc.has(khoaCua(a.code, null)) || (a.is_active && !coCon.has(a.code))))
  }, [tk.data, goc, s.acc_cash, s.acc_bank])

  const dauTK = ben === 'receivable' ? '131' : '331', tkMacDinh = ben === 'receivable' ? s.acc_receivable : s.acc_payable
  const doiTuong = useMemo(() => {
    const theo = new Map<string, string[]>()
    for (const o of dk.data ?? []) if (o.partner_id && o.account_code.startsWith(dauTK)) theo.set(o.partner_id, [...(theo.get(o.partner_id) ?? []), o.account_code])
    return (dt.data ?? []).flatMap<DongDoiTuong>((p) => {
      const co = theo.get(p.id)
      if (!co && (!p.is_active || !(ben === 'receivable' ? p.is_customer : p.is_supplier))) return []
      return (co ?? [tkMacDinh]).sort().map((a) => ({ khoa: khoaCua(a, p.id), tk: a, id: p.id, ma: p.code, ten: p.name, mst: p.tax_code, ngung: !p.is_active }))
    })
  }, [dt.data, dk.data, ben, dauTK, tkMacDinh])
  const loc = doiTuong.filter((d) => khop(q, d.ma, d.ten, d.mst) && (!chiCo || xem(d.khoa).no !== 0 || xem(d.khoa).ung !== 0))
  const tongNo = cong(doiTuong.map((d) => xem(d.khoa).no)), tongUng = cong(doiTuong.map((d) => xem(d.khoa).ung))

  const khoaSo = s.lock_date !== null && s.lock_date >= s.start_date

  const luu = async () => {
    if (!daSua || dangCat || khoaSo) return
    setDangCat(true)
    try {
      if (doiNgay) { await api.saveSettings({ start_date: ngay! }); await taiThietLap(); setNgay(null) }
      if (thayDoi.length) { await api.saveOpening(thayDoi.map(([k, g]) => raSo(k, g))); await dk.refetch(); setSua({}) }
      toast.ok('Đã cất số dư đầu kỳ.')
    } catch (e) { toast.loi(e) } finally {
      setDangCat(false)
      void qc.invalidateQueries()
    }
  }
  useLop(true, { onSave: luu })

  const loi = tk.error ?? dt.error ?? dk.error
  if (loi && !(tk.data && dt.data && dk.data)) return <div className="khoi"><TrangThaiLoi error={loi} onRetry={() => { void tk.refetch(); void dt.refetch(); void dk.refetch() }} /></div>
  if (!tk.data || !dt.data || !dk.data) return <div className="khoi"><DangTai /></div>

  const o = 'border-b border-[#edf0f3] px-2.5'
  const tenBen = ben === 'receivable' ? 'khách hàng' : 'nhà cung cấp'
  return (
    <>
      {khoaSo && <CanhBao>Sổ đang khóa đến hết ngày {fmtNgay(s.lock_date)} nên không sửa được số dư đầu kỳ. Muốn sửa, hãy mở khóa ở mục Khóa sổ trước.</CanhBao>}
      <Khoi title="Ngày bắt đầu và số dư tiền" moTa="Nhập số tiền thực có tại đầu ngày bắt đầu ghi sổ, tức cuối ngày hôm trước.">
        <div className="grid max-w-3xl gap-x-8 gap-y-4 md:grid-cols-[200px_minmax(0,1fr)]">
          <Field label="Ngày bắt đầu ghi sổ" hint="Không lập được chứng từ trước ngày này."><DateInput value={ngay ?? s.start_date} readOnly={khoaSo} onChange={(v) => setNgay(v || null)} /></Field>
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full border-separate border-spacing-0">
              <thead><tr className="text-xs text-[#465361]"><th className="bg-[#f1f4f7] px-2.5 py-2 text-left">Tài khoản</th><th className="w-44 bg-[#f1f4f7] px-2.5 py-2 text-right">Số dư đầu kỳ</th></tr></thead>
              <tbody>{tien.map((a) => { const k = khoaCua(a.code, null); return (
                <tr key={k}><td className={clsx(o, 'py-1.5')}><b>{a.code}</b> <span className="text-mo">{a.name}</span></td><td className={clsx(o, '!px-0')}><NumberInput luoi choAm aria-label={`Số dư đầu kỳ ${a.code}`} readOnly={khoaSo} value={xem(k).no || null} placeholder="0" onChange={(v) => dat(k, { no: v ?? 0 })} /></td></tr>) })}</tbody>
              <tfoot><tr className="font-semibold"><td className="px-2.5 py-2">Tổng tiền</td><td className="so px-2.5 text-right">{fmtTien(cong(tien.map((a) => xem(khoaCua(a.code, null)).no)))}</td></tr></tfoot>
            </table>
          </div>
        </div>
      </Khoi>

      <section className="khoi shrink-0">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-vien px-4 pt-1">
          <h2 className="py-2 text-base font-semibold">Công nợ đầu kỳ</h2>
          <Tabs<Ben> value={ben} onChange={(v) => { setBen(v); setSoHien(100) }} items={[{ value: 'receivable', label: 'Khách hàng' }, { value: 'payable', label: 'Nhà cung cấp' }]} />
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <span className="relative w-full sm:w-72"><Search size={15} className="pointer-events-none absolute top-2 left-2.5 text-mo" /><Input aria-label={`Tìm ${tenBen}`} placeholder="Tìm mã, tên hoặc MST" className="pl-8" value={q} onChange={(e) => { setQ(e.target.value); setSoHien(100) }} /></span>
          <Checkbox checked={chiCo} onChange={setChiCo}>Chỉ hiện đối tượng có số dư</Checkbox>
          <Button className="ml-auto" icon={<Plus size={15} />} onClick={() => setThem(true)}>Thêm {tenBen}</Button>
        </div>
        {loc.length === 0 ? <TrangThaiTrong title={doiTuong.length ? 'Không có đối tượng phù hợp' : `Chưa có ${tenBen} nào`} hint={doiTuong.length ? 'Bỏ bớt điều kiện tìm hoặc lọc.' : `Thêm ${tenBen} rồi nhập số còn nợ tại đây.`} /> : (
          <div className="overflow-x-auto" onKeyDown={(e) => enterSangO(e)}>
            <table className="w-full min-w-[720px] table-fixed border-separate border-spacing-0">
              <colgroup><col style={{ width: 110 }} /><col /><col style={{ width: 150 }} /><col style={{ width: 150 }} /><col style={{ width: 140 }} /></colgroup>
              <thead><tr className="text-xs text-[#465361]">{['Mã', 'Tên', ben === 'receivable' ? 'Khách còn nợ' : 'Mình còn nợ', ben === 'receivable' ? 'Khách ứng trước' : 'Mình ứng trước', 'Hạn thanh toán'].map((h, i) => <th key={h} className={clsx('border-y border-vien bg-[#f1f4f7] px-2.5 py-2', i === 2 || i === 3 ? 'text-right' : 'text-left')}>{h}</th>)}</tr></thead>
              <tbody>{loc.slice(0, soHien).map((d) => { const g = xem(d.khoa), moi = !!sua[d.khoa] && !giong(g, goc.get(d.khoa) ?? RONG); return (
                <tr key={d.khoa} className={clsx(moi && 'bg-amber-50/60')}>
                  <td className={clsx(o, 'truncate')}>{d.ma}</td>
                  <td className={clsx(o, 'truncate')} title={d.ten}>{d.ten}{d.tk !== tkMacDinh && <span className="ml-1.5 text-xs text-mo">TK {d.tk}</span>}{d.ngung && <span className="ml-1.5 text-xs text-mo">(ngừng theo dõi)</span>}</td>
                  <td className={clsx(o, '!px-0')}><NumberInput luoi aria-label={`${d.ten}: còn nợ`} readOnly={khoaSo} value={g.no || null} onChange={(v) => dat(d.khoa, v ? { no: v, ung: 0 } : { no: 0 })} /></td>
                  <td className={clsx(o, '!px-0')}><NumberInput luoi aria-label={`${d.ten}: ứng trước`} readOnly={khoaSo} value={g.ung || null} onChange={(v) => dat(d.khoa, v ? { ung: v, no: 0 } : { ung: 0 })} /></td>
                  <td className={clsx(o, '!px-0')}><DateInput luoi aria-label={`${d.ten}: hạn thanh toán`} placeholder="" disabled={g.no <= 0} readOnly={khoaSo} value={g.no > 0 ? g.han : ''} onChange={(v) => dat(d.khoa, { han: v })} /></td>
                </tr>) })}</tbody>
              <tfoot><tr className="font-semibold"><td colSpan={2} className="px-2.5 py-2">Tổng tất cả {doiTuong.length} dòng</td><td className="so px-2.5 text-right">{fmtTien(tongNo)}</td><td className="so px-2.5 text-right">{fmtTien(tongUng)}</td><td /></tr></tfoot>
            </table>
          </div>)}
        {loc.length > soHien && <div className="border-t border-vien p-2 text-center"><Button kieu="chu" onClick={() => setSoHien(soHien + 200)}>Hiện thêm (còn {loc.length - soHien} dòng)</Button></div>}
      </section>

      <div className="khoi sticky bottom-0 z-20 flex shrink-0 flex-wrap items-center justify-end gap-2 px-4 py-3">
        <span className={clsx('mr-auto', daSua ? 'text-amber-700' : 'text-mo')}>{daSua ? `Có ${thayDoi.length + (doiNgay ? 1 : 0)} thay đổi chưa cất` : 'Mỗi đối tượng nhập một bên: còn nợ hoặc ứng trước.'}</span>
        <Button disabled={!daSua || dangCat} onClick={() => { setSua({}); setNgay(null) }}>Hoàn tác</Button>
        <Button kieu="chinh" title="Ctrl + S" disabled={!daSua || khoaSo} dangChay={dangCat} onClick={luu}>Cất</Button>
      </div>
      {them && <PartnerModal loai={ben === 'receivable' ? 'customer' : 'supplier'} onClose={() => setThem(false)} onSaved={(p) => { setQ(p.code); setChiCo(false) }} />}
    </>)
}
