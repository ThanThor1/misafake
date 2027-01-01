import { clsx } from 'clsx'
import { AlarmClock, FileSpreadsheet, FileText, HandCoins, Link2, PiggyBank, RefreshCw, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Trang } from '@/components/layout/Shell'
import { IconButton, Input, Select, StatCard, Tabs, Tien, toast, type MucMenu } from '@/components/ui'
import { DataTable, type Cot } from '@/components/ui/bang'
import { PeriodPicker } from '@/components/ui/nhap'
import { useDebtSummary, useSettings } from '@/lib/api'
import { tenKyExcel, xuatBang, type CotExcel } from '@/lib/excel'
import { fmtNgay, fmtTien, homNay, khop } from '@/lib/format'
import { useKy } from '@/lib/ky'
import { duongDan } from '@/lib/nghiepvu'
import { cong } from '@/lib/tien'
import type { Ben, DebtRow } from '@/lib/types'
import { BEN_TU_URL, CHU, useXuatBienBan } from './chung'
import { DoiTruModal } from './DoiTruModal'
import { NutThuTra, useMucThuTra } from './NutThuTra'

type Loc = 'tat-ca' | 'con-no' | 'qua-han' | 'ung-truoc'
const LOC: { value: Loc; label: string }[] = [
  { value: 'tat-ca', label: 'Tất cả' }, { value: 'con-no', label: 'Còn nợ' }, { value: 'qua-han', label: 'Có nợ quá hạn' }, { value: 'ung-truoc', label: 'Có ứng trước' },
]
const locDong = (r: DebtRow, loc: Loc) => (loc === 'con-no' ? r.outstanding > 0 : loc === 'qua-han' ? r.overdue > 0 : loc === 'ung-truoc' ? r.advance > 0
  : !!(r.opening || r.increase || r.paid || r.closing || r.outstanding || r.advance))

// Quá hạn càng lâu màu càng đậm (một dải màu cam, đã kiểm tra độ phân biệt); chưa đến hạn dùng xanh chủ đạo
const TUOI = [
  { key: 'not_due', ten: 'Chưa đến hạn', mau: '#129467' }, { key: 'd1_30', ten: 'Quá hạn 1-30 ngày', mau: '#f2a65a' }, { key: 'd31_60', ten: '31-60 ngày', mau: '#dd7a26' },
  { key: 'd61_90', ten: '61-90 ngày', mau: '#b4530f' }, { key: 'd90', ten: 'Trên 90 ngày', mau: '#7a3206' },
] as const

function ThanhTuoiNo({ rows }: { rows: DebtRow[] }) {
  const tong = cong(rows.map((r) => r.outstanding))
  if (tong <= 0) return null
  const ds = TUOI.map((t) => { const v = cong(rows.map((r) => r[t.key])); return { ...t, v, pt: (v / tong) * 100 } })
  const pt = (x: number) => (x > 0 && x < 1 ? '<1' : Math.round(x)) + '%'
  return (
    <div className="border-b border-vien px-3 py-2.5">
      <div role="img" aria-label={'Tỷ lệ tuổi nợ: ' + ds.map((d) => `${d.ten} ${pt(d.pt)}`).join(', ')} className="flex h-3 gap-[2px]">
        {ds.filter((d) => d.v > 0).map((d) => <span key={d.key} title={`${d.ten}: ${fmtTien(d.v)} (${pt(d.pt)})`} style={{ flexGrow: d.v, flexBasis: 0, minWidth: 4, background: d.mau }} className="first:rounded-l last:rounded-r" />)}
      </div>
      <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs">
        {ds.map((d) => <li key={d.key} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: d.mau }} />{d.ten}<b className="so">{fmtTien(d.v)}</b><span className="text-mo">{pt(d.pt)}</span></li>)}
      </ul>
    </div>)
}

export function DebtPage() {
  const { ben: b = '' } = useParams()
  const ben = BEN_TU_URL[b]
  return ben ? <BangCongNo key={ben} ben={ben} /> : <Navigate to={duongDan.congNo('receivable')} replace />
}

function BangCongNo({ ben }: { ben: Ben }) {
  const nav = useNavigate(), c = CHU[ben]
  const [q0, setQ0] = useSearchParams()
  const [ky, setKy] = useKy('cong-no', 'nam-nay')
  const [q, setQ] = useState('')
  const [loc, setLoc] = useState<Loc>(() => LOC.find((x) => x.value === q0.get('loc'))?.value ?? 'tat-ca')
  const xemTuoi = q0.get('xem') === 'tuoi-no'
  const { data, error, isFetching, refetch } = useDebtSummary(ben, ky.tu, ky.den)
  const { data: s } = useSettings()
  const { xuat, dang } = useXuatBienBan(ben, ky, s)
  const mucThuTra = useMucThuTra(ben)
  const [doiTru, setDoiTru] = useState<DebtRow | null>(null)

  const rows = useMemo(() => data?.filter((r) => locDong(r, loc) && khop(q, r.code, r.name, r.tax_code, r.phone)), [data, loc, q])
  const t = (k: 'opening' | 'increase' | 'paid' | 'closing' | 'overdue' | 'outstanding' | 'advance' | 'not_due' | 'd1_30' | 'd31_60' | 'd61_90' | 'd90', ds = rows) => cong((ds ?? []).map((r) => r[k]))
  const tienCot = (key: Parameters<typeof t>[0], header: string, width = 128, mau?: 'am'): Cot<DebtRow> => ({ key, header, width, align: 'right', sort: (r) => r[key], render: (r) => <Tien v={r[key]} mau={r[key] ? mau : undefined} />, total: <Tien v={t(key)} mau={t(key) ? mau : undefined} /> })
  const dau: Cot<DebtRow>[] = [
    { key: 'code', header: 'Mã', width: 104, sort: (r) => r.code, render: (r) => r.code },
    { key: 'name', header: `Tên ${c.doiTuong}`, sort: (r) => r.name, render: (r) => <Link to={duongDan.congNo(ben, r.partner_id)} title={r.name} className="font-medium text-brand-700 hover:underline">{r.name}</Link> },
  ]
  const cot: Cot<DebtRow>[] = xemTuoi
    ? [...dau, ...TUOI.map((x, i) => tienCot(x.key, x.ten, i === 1 ? 134 : 106)), tienCot('outstanding', 'Tổng còn nợ', 112), tienCot('advance', 'Ứng trước', 106)]
    : [...dau, tienCot('opening', 'Đầu kỳ'), tienCot('increase', 'Phát sinh tăng'), tienCot('paid', 'Đã thanh toán'), tienCot('closing', 'Cuối kỳ'), tienCot('overdue', 'Quá hạn', 122, 'am')]
  const menu = (r: DebtRow): MucMenu[] => [
    ...mucThuTra(r.partner_id),
    { label: 'Đối trừ ứng trước', icon: <Link2 size={15} />, an: !(r.advance > 0 && r.outstanding > 0), onClick: () => setDoiTru(r) },
    { label: 'Xuất biên bản đối chiếu', icon: <FileText size={15} />, vach: true, disabled: !!dang, onClick: () => xuat(r.partner_id) },
  ]
  const coAm = !xemTuoi && rows?.some((r) => r.closing < 0 || r.opening < 0)
  // Số còn nợ và quá hạn luôn tính tới cuối kỳ, nhưng không vượt quá hôm nay
  const moc = ky.den < homNay() ? ky.den : homNay()

  const xuatExcel = async () => {
    if (!rows?.length) return toast.canhBao('Không có dòng nào để xuất.')
    const m = (key: Parameters<typeof t>[0], header: string): CotExcel<DebtRow> => ({ header, type: 'money', value: (r) => r[key], total: t(key) })
    try {
      await xuatBang<DebtRow>({
        tenFile: `${ben === 'receivable' ? 'Phai-thu' : 'Phai-tra'}${xemTuoi ? '-tuoi-no' : ''}_${ky.den}`, congTy: s?.company_name, tieuDe: `${xemTuoi ? 'Tuổi nợ' : 'Tổng hợp công nợ'} ${c.tieuDe.toLowerCase()}`,
        phuDe: xemTuoi ? `Tính đến ngày ${fmtNgay(moc)}` : tenKyExcel(ky.tu, ky.den), rows,
        cot: [{ header: 'Mã', width: 13, value: (r) => r.code }, { header: `Tên ${c.doiTuong}`, width: 38, value: (r) => r.name }, { header: 'Mã số thuế', width: 15, value: (r) => r.tax_code },
          ...(xemTuoi ? [...TUOI.map((x) => m(x.key, x.ten)), m('outstanding', 'Tổng còn nợ'), m('advance', 'Ứng trước')]
            : [m('opening', 'Đầu kỳ'), m('increase', 'Phát sinh tăng'), m('paid', 'Đã thanh toán'), m('closing', 'Cuối kỳ'), m('overdue', 'Quá hạn')])],
      })
    } catch (e) { toast.loi(e) }
  }

  return (
    <Trang title="Công nợ" tabs={<Tabs<Ben> value={ben} onChange={(v) => nav(duongDan.congNo(v) + (xemTuoi ? '?xem=tuoi-no' : ''))} items={[{ value: 'receivable', label: CHU.receivable.tieuDe }, { value: 'payable', label: CHU.payable.tieuDe }]} />}>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label={c.conNo} value={data && t('outstanding', data)} loading={!data && !error} mau="chinh" icon={<HandCoins size={18} />} sub={`Tính đến ${fmtNgay(moc)}`} />
        <StatCard label="Quá hạn" value={data && t('overdue', data)} loading={!data && !error} mau={t('overdue', data) > 0 ? 'am' : 'thuong'} icon={<AlarmClock size={18} />} sub={data && `${data.filter((r) => r.overdue > 0).length} ${c.doiTuong} · bấm để lọc`} onClick={() => setLoc(loc === 'qua-han' ? 'tat-ca' : 'qua-han')} />
        <StatCard label={c.ungTruoc} value={data && t('advance', data)} loading={!data && !error} icon={<PiggyBank size={18} />} sub="Bấm để lọc" onClick={() => setLoc(loc === 'ung-truoc' ? 'tat-ca' : 'ung-truoc')} />
      </div>
      <section className="khoi flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-vien p-2.5">
          <span className="relative w-full sm:w-60"><Search size={14} className="pointer-events-none absolute top-2 left-2.5 text-mo" /><Input aria-label="Tìm đối tượng" className="!pl-8" placeholder="Tìm mã, tên, MST" value={q} onChange={(e) => setQ(e.target.value)} /></span>
          <Select<Loc> aria-label="Lọc công nợ" className="w-36" value={loc} onChange={setLoc} options={LOC} />
          <PeriodPicker value={ky} onChange={setKy} />
          <div role="group" aria-label="Cách xem" className="flex overflow-hidden rounded border border-[#c5cdd6]">
            {([[false, 'Theo đối tượng'], [true, 'Tuổi nợ']] as const).map(([v, ten]) => (
              <button key={ten} type="button" aria-pressed={xemTuoi === v} onClick={() => setQ0((p) => { const n = new URLSearchParams(p); if (v) n.set('xem', 'tuoi-no'); else n.delete('xem'); return n }, { replace: true })}
                className={clsx('h-[30px] px-3 font-medium whitespace-nowrap', xemTuoi === v ? 'bg-brand-50 text-brand-700' : 'bg-white text-mo hover:bg-[#f4f6f8]')}>{ten}</button>))}
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <IconButton nhan="Tải lại" onClick={() => refetch().then((r) => { if (r.error) toast.loi(r.error) })}><RefreshCw size={16} className={isFetching ? 'animate-spin' : undefined} /></IconButton>
            <IconButton nhan="Xuất Excel" onClick={xuatExcel}><FileSpreadsheet size={17} /></IconButton>
            <NutThuTra ben={ben} />
          </div>
        </div>
        {xemTuoi && rows && <ThanhTuoiNo rows={rows} />}
        <DataTable<DebtRow> rows={rows} cot={cot} rowKey={(r) => r.partner_id} loading={!data} error={data ? undefined : error} onRetry={refetch} tong
          onXem={(r) => nav(duongDan.congNo(ben, r.partner_id))} menu={menu}
          trong={q || loc !== 'tat-ca' ? { title: 'Không có đối tượng nào khớp bộ lọc', hint: 'Thử bỏ bớt điều kiện lọc hoặc đổi kỳ xem.' }
            : { title: `Chưa có công nợ ${ben === 'receivable' ? 'phải thu' : 'phải trả'} trong kỳ này`, hint: `Công nợ tự xuất hiện khi có hóa đơn ${ben === 'receivable' ? 'bán ra' : 'mua vào'} chưa thanh toán hoặc số dư đầu kỳ.` }} />
        {coAm && <p className="border-t border-vien px-3 py-1.5 text-xs text-mo">{c.chuThichAm}</p>}
      </section>
      {doiTru && <DoiTruModal ben={ben} partnerId={doiTru.partner_id} tenDoiTuong={doiTru.name} onClose={() => setDoiTru(null)} />}
    </Trang>)
}
