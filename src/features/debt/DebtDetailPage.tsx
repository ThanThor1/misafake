import { ArrowLeft, FileText, Link2, Pencil, RefreshCw, Unlink } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { Trang } from '@/components/layout/Shell'
import { PartnerModal } from '@/components/PartnerModal'
import { Badge, Button, CanhBao, DangTai, IconButton, Select, StatCard, Tabs, Tien, TrangThaiLoi, TrangThaiTrong, hoiLai, toast } from '@/components/ui'
import { DataTable, type Cot } from '@/components/ui/bang'
import { PeriodPicker } from '@/components/ui/nhap'
import { api, useDebtDetail, useGhi, useSettings } from '@/lib/api'
import { fmtNgay, fmtTien, homNay } from '@/lib/format'
import { useKy } from '@/lib/ky'
import { TEN_LY_DO, duongDan, theoHoaDon } from '@/lib/nghiepvu'
import { cong } from '@/lib/tien'
import type { Ben, DebtItem, DebtLedgerRow, DebtPayment } from '@/lib/types'
import { BEN_TU_URL, CHU, tenKhoanNo, useXuatBienBan } from './chung'
import { DoiTruModal } from './DoiTruModal'
import { NutThuTra } from './NutThuTra'

const LK = 'font-medium text-brand-700 hover:underline'

export function DebtDetailPage() {
  const { ben: b = '', doiTuong = '' } = useParams()
  const ben = BEN_TU_URL[b]
  return ben ? <ChiTiet key={ben + doiTuong} ben={ben} id={doiTuong} /> : <Navigate to={duongDan.congNo('receivable')} replace />
}

type TabCt = 'hoa-don' | 'thanh-toan' | 'so-chi-tiet'

function ChiTiet({ ben, id }: { ben: Ben; id: string }) {
  const c = CHU[ben]
  const [ky, setKy] = useKy('cong-no', 'nam-nay')
  const { data: d, error, isFetching, refetch } = useDebtDetail(ben, id, ky.tu, ky.den)
  const { data: s } = useSettings()
  const { xuat, dang } = useXuatBienBan(ben, ky, s)
  const [tab, setTab] = useState<TabCt>('hoa-don')
  const [doiTru, setDoiTru] = useState(false)
  const [sua, setSua] = useState(false)

  const quayLai = <Link to={duongDan.congNo(ben)} className="inline-flex items-center gap-1 align-middle font-medium text-brand-700 hover:underline"><ArrowLeft size={15} />{c.tieuDe}</Link>
  const taiLai = () => refetch().then((r) => { if (r.error) toast.loi(r.error) })
  if (!d) return <Trang title="Chi tiết công nợ" tabs={quayLai}><section className="khoi flex-1">{error ? <TrangThaiLoi error={error} onRetry={taiLai} /> : <DangTai />}</section></Trang>
  if (!d.partner) return <Trang title="Chi tiết công nợ" tabs={quayLai}><section className="khoi flex-1"><TrangThaiTrong title="Không tìm thấy đối tượng này" hint="Đối tượng có thể đã bị xóa khỏi danh mục." action={<Link to={duongDan.congNo(ben)} className={LK}>Về danh sách công nợ</Link>} /></section></Trang>

  const p = d.partner
  const tang = cong(d.ledger.map((x) => x.increase)), giam = cong(d.ledger.map((x) => x.paid)), cuoi = d.opening + tang - giam
  const conNo = cong(d.items.map((x) => x.remaining)), ung = cong(d.advances.map((x) => x.remaining))
  const quaHan = d.items.filter((x) => x.remaining > 0 && (x.overdue_days ?? 0) > 0)
  const moc = ky.den < homNay() ? ky.den : homNay()
  const phu = [p.code, p.tax_code && `MST ${p.tax_code}`, p.phone && `ĐT ${p.phone}`, p.address].filter(Boolean).join(' · ')

  return (
    <Trang title={p.name} phai={<>
      <PeriodPicker value={ky} onChange={setKy} />
      <IconButton nhan="Tải lại" onClick={taiLai}><RefreshCw size={16} className={isFetching ? 'animate-spin' : undefined} /></IconButton>
      <IconButton nhan={`Sửa thông tin ${c.doiTuong}`} onClick={() => setSua(true)}><Pencil size={15} /></IconButton>
      <Button icon={<FileText size={15} />} dangChay={!!dang} onClick={() => xuat(p.id)}>Biên bản đối chiếu</Button>
      <NutThuTra ben={ben} doiTuong={p.id} />
    </>}>
      <p className="-mt-2 text-mo">{quayLai} · {phu}{!p.is_active && <> · <Badge mau="xam">Ngừng theo dõi</Badge></>}</p>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        <StatCard label="Đầu kỳ" value={d.opening} />
        <StatCard label="Phát sinh tăng" value={tang} />
        <StatCard label="Đã thanh toán" value={giam} />
        <StatCard label="Cuối kỳ" value={cuoi} mau="chinh" sub={cuoi < 0 ? (ben === 'receivable' ? 'Khách đang ứng trước' : 'Đang ứng trước cho họ') : undefined} />
        <StatCard label="Quá hạn" value={cong(quaHan.map((x) => x.remaining))} mau={quaHan.length ? 'am' : 'thuong'} sub={quaHan.length ? `${quaHan.length} khoản, tính đến ${fmtNgay(moc)}` : undefined} />
      </div>
      {ung > 0 && <CanhBao mau="lam" action={conNo > 0 ? <Button kieu="nhat" className="!h-7" icon={<Link2 size={14} />} onClick={() => setDoiTru(true)}>Đối trừ ứng trước</Button> : undefined}>
        {ben === 'receivable' ? 'Khách hàng đang ứng trước' : 'Công ty đang ứng trước cho nhà cung cấp'} <b className="so">{fmtTien(ung)}</b> đồng chưa trừ vào hóa đơn nào.{conNo > 0 && <> Trong khi đó còn <b className="so">{fmtTien(conNo)}</b> đồng hóa đơn chưa thanh toán.</>}
      </CanhBao>}
      <section className="khoi flex min-h-0 flex-1 flex-col lg:min-h-72">
        <div className="border-b border-vien px-2"><Tabs<TabCt> value={tab} onChange={setTab} items={[{ value: 'hoa-don', label: 'Hóa đơn' }, { value: 'thanh-toan', label: 'Lịch sử thanh toán' }, { value: 'so-chi-tiet', label: 'Sổ chi tiết' }]} /></div>
        {tab === 'hoa-don' ? <TabHoaDon ben={ben} partnerId={p.id} items={d.items} /> : tab === 'thanh-toan' ? <TabThanhToan payments={d.payments} /> : <TabSo d={d} tang={tang} giam={giam} cuoi={cuoi} />}
      </section>
      {doiTru && <DoiTruModal ben={ben} partnerId={p.id} tenDoiTuong={p.name} onClose={() => setDoiTru(false)} />}
      {sua && <PartnerModal loai={ben === 'receivable' ? 'customer' : 'supplier'} partner={p} onClose={() => setSua(false)} />}
    </Trang>)
}

function MoChungTu({ loai, id, children }: { loai: 'invoice' | 'voucher' | 'opening'; id: string; children: React.ReactNode }) {
  if (loai === 'opening') return <>{children}</>
  return <Link className={LK} to={loai === 'invoice' ? duongDan.hoaDon(id) : duongDan.phieu(id)}>{children}</Link>
}

function TabHoaDon({ ben, partnerId, items }: { ben: Ben; partnerId: string; items: DebtItem[] }) {
  const [loc, setLoc] = useState<'con-no' | 'tat-ca'>('con-no')
  const rows = useMemo(() => (loc === 'con-no' ? items.filter((x) => x.remaining > 0) : items), [items, loc])
  const t = (k: 'total' | 'paid' | 'remaining') => <Tien v={cong(rows.map((r) => r[k]))} />
  const han = (r: DebtItem) => {
    if (r.remaining <= 0) return <Badge mau="xanh">Đã trả hết</Badge>
    if (!r.due_date) return <span className="text-mo">Không có hạn</span>
    return r.overdue_days ? <Badge mau="do">Quá {r.overdue_days} ngày</Badge> : <Badge mau="xam">Chưa đến hạn</Badge>
  }
  const cot: Cot<DebtItem>[] = [
    { key: 'so', header: 'Số hóa đơn', width: 158, sort: tenKhoanNo, render: (r) => <MoChungTu loai={r.item_type} id={r.item_id}>{tenKhoanNo(r)}</MoChungTu> },
    { key: 'ct', header: 'Số chứng từ', width: 104, sort: (r) => r.doc_no, render: (r) => (r.item_type === 'opening' ? '' : r.doc_no) },
    { key: 'ngay', header: 'Ngày', width: 104, sort: (r) => r.doc_date, render: (r) => <span className="so">{r.item_type === 'opening' ? '' : fmtNgay(r.doc_date)}</span> },
    { key: 'dg', header: 'Diễn giải', render: (r) => <span title={r.description}>{r.description}</span> },
    { key: 'han', header: 'Hạn trả', width: 104, sort: (r) => r.due_date, render: (r) => <span className="so">{fmtNgay(r.due_date)}</span> },
    { key: 'tong', header: 'Tổng tiền', width: 120, align: 'right', sort: (r) => r.total, render: (r) => <Tien v={r.total} />, total: t('total') },
    { key: 'tra', header: 'Đã trả', width: 120, align: 'right', sort: (r) => r.paid, render: (r) => <Tien v={r.paid} />, total: t('paid') },
    { key: 'con', header: 'Còn lại', width: 120, align: 'right', sort: (r) => r.remaining, render: (r) => <Tien v={r.remaining} dam />, total: t('remaining') },
    { key: 'qh', header: 'Quá hạn', width: 118, align: 'center', sort: (r) => (r.remaining > 0 ? r.overdue_days ?? 0 : -1), render: han },
    { key: 'nut', header: '', width: 112, align: 'right', catChu: false, render: (r) => (r.remaining > 0 ? <NutThuTra nho ben={ben} doiTuong={partnerId} hoaDon={r.item_id} /> : null) },
  ]
  return (
    <>
      <div className="flex items-center gap-2 border-b border-vien px-3 py-2"><Select aria-label="Lọc hóa đơn" className="w-44" value={loc} onChange={setLoc} options={[{ value: 'con-no', label: 'Chưa trả hết' }, { value: 'tat-ca', label: 'Tất cả hóa đơn' }]} /></div>
      <DataTable<DebtItem> rows={rows} cot={cot} rowKey={(r) => r.item_id} tong
        trong={loc === 'con-no' && items.length ? { title: 'Đã thanh toán hết các hóa đơn', action: <Button onClick={() => setLoc('tat-ca')}>Xem tất cả hóa đơn</Button> } : { title: 'Chưa có hóa đơn ghi nợ nào' }} />
    </>)
}

function TabThanhToan({ payments }: { payments: DebtPayment[] }) {
  const ghi = useGhi(api.removeAllocation)
  const conUng = (r: DebtPayment) => r.amount - cong(r.allocations.map((a) => a.amount))
  const bo = async (r: DebtPayment, a: DebtPayment['allocations'][number]) => {
    const nguon = r.reason === 'opening' ? 'số dư ứng trước đầu kỳ' : `phiếu ${r.doc_no}`
    const ok = await hoiLai({ title: 'Bỏ đối trừ?', ok: 'Bỏ đối trừ', message: `${fmtTien(a.amount)} đồng của ${nguon} sẽ không còn trừ vào ${a.target_type === 'opening' ? 'nợ đầu kỳ' : `chứng từ ${a.doc_no}`} nữa. Chứng từ đó trở lại còn nợ và số tiền này trở lại thành ứng trước.` })
    if (!ok) return
    try { await ghi.mutateAsync(a.id); toast.ok('Đã bỏ đối trừ.') } catch (e) { toast.loi(e) }
  }
  const cot: Cot<DebtPayment>[] = [
    { key: 'ngay', header: 'Ngày', width: 104, sort: (r) => r.posting_date, render: (r) => <span className="so">{r.item_type === 'opening' ? '' : fmtNgay(r.posting_date)}</span> },
    { key: 'phieu', header: 'Số phiếu', width: 112, sort: (r) => r.doc_no, render: (r) => <MoChungTu loai={r.item_type} id={r.item_id}>{r.doc_no}</MoChungTu> },
    { key: 'ld', header: 'Lý do', width: 200, render: (r) => (r.item_type === 'opening' ? 'Ứng trước đầu kỳ' : TEN_LY_DO[r.reason]) },
    { key: 'dg', header: 'Diễn giải', render: (r) => <span title={r.description}>{r.item_type === 'opening' ? '' : r.description}</span> },
    { key: 'tien', header: 'Số tiền', width: 120, align: 'right', sort: (r) => r.amount, render: (r) => <Tien v={r.amount} dam />, total: <Tien v={cong(payments.map((r) => r.amount))} /> },
    { key: 'cho', header: 'Trả cho', width: 300, catChu: false, render: (r) => (r.allocations.length === 0 ? <span className="text-mo">Chưa trừ vào hóa đơn nào</span> : (
      <ul>{r.allocations.map((a) => (
        <li key={a.id} className="flex min-h-7 items-center gap-1.5">
          <span className="min-w-0 truncate"><MoChungTu loai={a.target_type} id={a.target_id}>{a.target_type === 'opening' ? 'Nợ đầu kỳ' : a.doc_no}</MoChungTu>{a.invoice_no && <span className="text-mo"> · HĐ {a.invoice_no}</span>}</span>
          <span className="so ml-auto">{fmtTien(a.amount)}</span>
          {(r.reason === 'opening' || !theoHoaDon(r.reason)) && <IconButton nhan="Bỏ đối trừ" className="!size-7 hover:!text-am" disabled={ghi.isPending} onClick={() => bo(r, a)}><Unlink size={14} /></IconButton>}
        </li>))}</ul>)) },
    { key: 'ung', header: 'Còn là ứng trước', width: 128, align: 'right', render: (r) => <Tien v={conUng(r)} rongKhi0 />, total: <Tien v={cong(payments.map(conUng))} rongKhi0 /> },
  ]
  return <DataTable<DebtPayment> rows={payments} cot={cot} rowKey={(r) => r.item_id} tong trong={{ title: 'Chưa có lần thanh toán nào' }} />
}

function TabSo({ d, tang, giam, cuoi }: { d: { opening: number; ledger: DebtLedgerRow[] }; tang: number; giam: number; cuoi: number }) {
  const cot: Cot<DebtLedgerRow>[] = [
    { key: 'ngay', header: 'Ngày hạch toán', width: 112, render: (r) => <span className="so">{fmtNgay(r.posting_date)}</span> },
    { key: 'ct', header: 'Số chứng từ', width: 112, render: (r) => <MoChungTu loai={r.kind} id={r.id}>{r.doc_no}</MoChungTu> },
    { key: 'hd', header: 'Số hóa đơn', width: 150, render: (r) => `${r.series} ${r.invoice_no}`.trim() },
    { key: 'dg', header: 'Diễn giải', render: (r) => <span title={r.description}>{r.description}</span> },
    { key: 'tang', header: 'Phát sinh tăng', width: 130, align: 'right', render: (r) => <Tien v={r.increase} rongKhi0 />, total: <Tien v={tang} /> },
    { key: 'giam', header: 'Đã thanh toán', width: 130, align: 'right', render: (r) => <Tien v={r.paid} rongKhi0 />, total: <Tien v={giam} /> },
    { key: 'con', header: 'Còn lại', width: 130, align: 'right', render: (r) => <Tien v={r.balance} dam />, total: <Tien v={cuoi} /> },
  ]
  return (
    <DataTable<DebtLedgerRow> rows={d.ledger} cot={cot} rowKey={(r) => r.kind + r.id} tong trong={{ title: 'Không có phát sinh trong kỳ này' }}
      dauBang={<tr className="bg-[#fafbfc] font-medium"><td colSpan={6} className="h-9 border-b border-[#edf0f3] px-2.5">Số dư đầu kỳ</td><td className="so border-b border-[#edf0f3] px-2.5 text-right"><Tien v={d.opening} dam /></td></tr>} />)
}
