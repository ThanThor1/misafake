import { clsx } from 'clsx'
import { ArrowDownToLine, ArrowUpFromLine, Copy, FileSpreadsheet, Filter, Landmark, Pencil, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PartnerPicker } from '@/components/chon'
import { ChiTietNhanh } from '@/components/ChiTietNhanh'
import { Trang } from '@/components/layout/Shell'
import { Badge, Button, Field, IconButton, Input, Modal, Select, StatCard, Tien, hoiLai, toast, enterSangO, useLop } from '@/components/ui'
import { DataTable, type Cot } from '@/components/ui/bang'
import { NumberInput, PeriodPicker } from '@/components/ui/nhap'
import { api, useGhi, useInvoices, useSettings } from '@/lib/api'
import { tenKyExcel, xuatBang } from '@/lib/excel'
import { fmtNgay, fmtTien, homNay, khop } from '@/lib/format'
import { useKy } from '@/lib/ky'
import { thongBaoLoi } from '@/lib/loi'
import { TEN_THANH_TOAN, duongDan } from '@/lib/nghiepvu'
import { cong } from '@/lib/tien'
import type { InvoiceRow, LoaiHoaDon, Partner } from '@/lib/types'
import { ngayQuaHan, trangThaiTT } from './tinhDong'

type LocTT = 'tat-ca' | 'chua' | 'mot-phan' | 'xong' | 'qua-han'
interface LocThem { doiTuong: Partner | null; tu: number | null; den: number | null }
const KHONG_LOC: LocThem = { doiTuong: null, tu: null, den: null }

export function InvoiceListPage({ kind }: { kind: LoaiHoaDon }) {
  const nav = useNavigate()
  const ban = kind === 'sale'
  const { data: s } = useSettings()
  const [ky, setKy] = useKy('hoa-don-' + kind)
  const ds = useInvoices(kind, ky.tu, ky.den)
  const [q, setQ] = useState('')
  const [tt, setTT] = useState<LocTT>('tat-ca')
  const [them, setThem] = useState<LocThem>(KHONG_LOC)
  const [moLoc, setMoLoc] = useState(false)
  const [chon, setChon] = useState<Set<string>>(new Set())
  const [dangXuat, setDangXuat] = useState(false)
  const [biChan, setBiChan] = useState<{ xong: number; loi: { so: string; lyDo: string }[] } | null>(null)
  const nay = homNay()

  // Mới nhất lên đầu
  const tatCa = useMemo(() => (ds.data ? [...ds.data].reverse() : undefined), [ds.data])
  const loc = useMemo(() => tatCa?.filter((r) => {
    if (tt === 'qua-han' ? !ngayQuaHan(r, nay) : tt !== 'tat-ca' && trangThaiTT(r) !== tt) return false
    if (them.doiTuong && r.partner_id !== them.doiTuong.id) return false
    if (them.tu !== null && r.total < them.tu) return false
    if (them.den !== null && r.total > them.den) return false
    return khop(q, r.doc_no, r.series, r.invoice_no, r.partner_code, r.partner_name, r.tax_code, r.description)
  }), [tatCa, q, tt, them, nay])
  useEffect(() => setChon(new Set()), [q, tt, them, ky.tu, ky.den])

  const the = useMemo(() => {
    const a = tatCa ?? []
    return { tong: cong(a.map((r) => r.total)), tra: cong(a.map((r) => r.paid)), con: cong(a.map((r) => r.remaining)), quaHan: cong(a.filter((r) => ngayQuaHan(r, nay)).map((r) => r.remaining)) }
  }, [tatCa, nay])
  const tong = useMemo(() => {
    const a = loc ?? []
    return { hang: cong(a.map((r) => r.subtotal)), thue: cong(a.map((r) => r.vat_total)), tong: cong(a.map((r) => r.total)), tra: cong(a.map((r) => r.paid)), con: cong(a.map((r) => r.remaining)) }
  }, [loc])

  // Xóa lần lượt từng hóa đơn; hóa đơn nào bị chặn thì ghi lại lý do rồi làm tiếp
  const xoa = useGhi(async (rows: InvoiceRow[]) => {
    const kq = { xong: 0, loi: [] as { so: string; lyDo: string }[], canhBao: new Set<string>() }
    for (const r of rows) {
      try { (await api.deleteInvoice(r.id)).warnings?.forEach((w) => kq.canhBao.add(w)); kq.xong++ } catch (e) { kq.loi.push({ so: r.doc_no, lyDo: thongBaoLoi(e) }) }
    }
    return kq
  })
  const hoiXoa = async (rows: InvoiceRow[]) => {
    if (!rows.length || xoa.isPending) return
    const mot = rows.length === 1
    if (!(await hoiLai({
      title: mot ? `Xóa hóa đơn ${rows[0].doc_no}?` : `Xóa ${rows.length} hóa đơn đang chọn?`, ok: 'Xóa', nguyHiem: true,
      message: mot ? `${rows[0].partner_name || rows[0].description}\nTổng tiền ${fmtTien(rows[0].total)} đồng. Hóa đơn đã xóa không lấy lại được.`
        : `Tổng tiền ${fmtTien(cong(rows.map((r) => r.total)))} đồng. Hóa đơn đã xóa không lấy lại được. Hóa đơn đã có thanh toán hoặc đã khóa sổ sẽ được giữ lại.`,
    }))) return
    const kq = await xoa.mutateAsync(rows)
    setChon(new Set())
    if (mot && kq.loi.length) toast.loi(kq.loi[0].lyDo)
    else if (kq.loi.length) setBiChan(kq)
    else toast.ok(mot ? `Đã xóa hóa đơn ${rows[0].doc_no}.` : `Đã xóa ${kq.xong} hóa đơn.`)
    kq.canhBao.forEach((w) => toast.canhBao(w))
  }

  const thuTien = (r: InvoiceRow, loai: 'cash' | 'bank') => nav(duongDan.phieuMoi(ban ? (loai === 'cash' ? 'PT' : 'NTTK') : loai === 'cash' ? 'PC' : 'UNC',
    { lyDo: ban ? 'collect_invoice' : 'pay_invoice', doiTuong: r.partner_id!, hoaDon: r.id }))

  const xuat = async () => {
    if (!loc?.length) { toast.tin('Không có hóa đơn nào để xuất.'); return }
    setDangXuat(true)
    try {
      await xuatBang<InvoiceRow>({
        tenFile: `${ban ? 'Hoa-don-ban-ra' : 'Hoa-don-mua-vao'}_${ky.tu}_${ky.den}`, congTy: s?.company_name, tieuDe: `Bảng kê hóa đơn ${ban ? 'bán ra' : 'mua vào'}`, phuDe: tenKyExcel(ky.tu, ky.den),
        rows: [...loc].reverse(),
        cot: [
          { header: 'Ngày hạch toán', type: 'date', value: (r) => r.posting_date }, { header: 'Ngày hóa đơn', type: 'date', value: (r) => r.invoice_date },
          { header: 'Số chứng từ', width: 13, value: (r) => r.doc_no }, { header: 'Ký hiệu', width: 12, value: (r) => r.series }, { header: 'Số hóa đơn', width: 12, value: (r) => r.invoice_no },
          { header: ban ? 'Khách hàng' : 'Nhà cung cấp', width: 34, value: (r) => r.partner_name }, { header: 'Mã số thuế', width: 16, value: (r) => r.tax_code }, { header: 'Diễn giải', width: 40, value: (r) => r.description },
          { header: 'Tiền hàng', type: 'money', value: (r) => r.subtotal, total: tong.hang }, { header: 'Tiền thuế', type: 'money', value: (r) => r.vat_total, total: tong.thue }, { header: 'Tổng tiền', type: 'money', value: (r) => r.total, total: tong.tong },
          { header: ban ? 'Đã thu' : 'Đã trả', type: 'money', value: (r) => r.paid, total: tong.tra }, { header: 'Còn lại', type: 'money', value: (r) => r.remaining, total: tong.con },
          { header: 'Hạn thanh toán', type: 'date', value: (r) => r.due_date }, { header: 'Trạng thái', width: 24, value: (r) => tenTrangThai(r, nay) },
        ],
      })
    } catch (e) { toast.loi(e) } finally { setDangXuat(false) }
  }

  const cot: Cot<InvoiceRow>[] = [
    { key: 'ht', header: 'Ngày hạch toán', width: 96, align: 'center', sort: (r) => r.posting_date, render: (r) => fmtNgay(r.posting_date) },
    { key: 'hd', header: 'Ngày hóa đơn', width: 96, align: 'center', sort: (r) => r.invoice_date, render: (r) => fmtNgay(r.invoice_date) },
    { key: 'so', header: 'Số chứng từ', width: 96, sort: (r) => r.doc_no, render: (r) => <button type="button" className="max-w-full truncate font-medium text-brand-700 hover:underline" onClick={() => nav(duongDan.hoaDon(r.id))}>{r.doc_no}</button> },
    { key: 'sohd', header: 'Hóa đơn', width: 116, sort: (r) => `${r.series} ${r.invoice_no}`, render: (r) => <span title={`Ký hiệu ${r.series || '(trống)'}, số ${r.invoice_no || '(trống)'}`}>{r.series && <span className="text-mo">{r.series} </span>}{r.invoice_no}</span> },
    { key: 'dg', header: 'Diễn giải', toiThieu: 130, render: (r) => <span title={r.description}>{r.description}</span> },
    { key: 'dt', header: ban ? 'Khách hàng' : 'Nhà cung cấp', toiThieu: 140, sort: (r) => r.partner_name, render: (r) => <span title={r.partner_name}>{r.partner_name}</span> },
    { key: 'tong', header: 'Tổng tiền', width: 112, align: 'right', sort: (r) => r.total, total: fmtTien(tong.tong), render: (r) => <Tien v={r.total} dam /> },
    { key: 'con', header: 'Còn lại', width: 112, align: 'right', sort: (r) => r.remaining, total: fmtTien(tong.con), render: (r) => <Tien v={r.remaining} /> },
    { key: 'han', header: 'Hạn TT', width: 98, align: 'center', sort: (r) => r.due_date, render: (r) => <span className={clsx(ngayQuaHan(r, nay) > 0 && 'text-am')}>{fmtNgay(r.due_date)}</span> },
    { key: 'tt', header: 'Trạng thái', width: 162, render: (r) => <TrangThai r={r} nay={nay} /> },
  ]
  const nutThem = (kieu: 'chinh' | 'nhat' = 'chinh') => <Button kieu={kieu} icon={<Plus size={16} />} title="Ctrl + 1" onClick={() => nav(duongDan.hoaDonMoi(kind))}>Thêm hóa đơn {ban ? 'bán' : 'mua'}</Button>
  const dangLoc = q.trim() !== '' || tt !== 'tat-ca' || them !== KHONG_LOC
  const chuLoc = [them.doiTuong && them.doiTuong.name, them.tu !== null && `từ ${fmtTien(them.tu)}`, them.den !== null && `đến ${fmtTien(them.den)}`].filter(Boolean).join(', ')
  const dangChon = (loc ?? []).filter((r) => chon.has(r.id))
  const dong = useRef<InvoiceRow | null>(null) // dòng đang chọn trên bảng, cho phím tắt
  const voiDong = (f: (r: InvoiceRow) => void) => () => { if (dong.current) f(dong.current) }
  const nhanBan = (r: InvoiceRow) => nav(duongDan.hoaDonMoi(kind, { saoChep: r.id }))
  useLop(true, { phim: {
    'ctrl+1': () => nav(duongDan.hoaDonMoi(kind)), 'ctrl+e': voiDong((r) => nav(duongDan.hoaDon(r.id, true))), 'ctrl+shift+c': voiDong(nhanBan),
    'ctrl+d': () => void hoiXoa(dangChon.length ? dangChon : dong.current ? [dong.current] : []),
  } })
  const boLoc = () => { setQ(''); setTT('tat-ca'); setThem(KHONG_LOC) }

  return (
    <Trang title={ban ? 'Bán hàng' : 'Mua hàng'}>
      <div className="grid shrink-0 gap-3 sm:grid-cols-3">
        <StatCard loading={ds.isLoading} label={ban ? 'Tổng tiền bán' : 'Tổng tiền mua'} value={the.tong} sub={`${tatCa?.length ?? 0} hóa đơn trong kỳ`} />
        <StatCard loading={ds.isLoading} label={ban ? 'Đã thu' : 'Đã trả'} value={the.tra} mau="thu" sub="Của các hóa đơn trong kỳ" />
        <StatCard loading={ds.isLoading} label={ban ? 'Còn phải thu' : 'Còn phải trả'} value={the.con} mau="chi" onClick={the.quaHan > 0 ? () => setTT(tt === 'qua-han' ? 'tat-ca' : 'qua-han') : undefined}
          sub={the.quaHan > 0 ? <span className="text-am">Quá hạn {fmtTien(the.quaHan)}</span> : 'Không có hóa đơn quá hạn'} />
      </div>

      <section className="khoi flex min-h-0 flex-1 flex-col">
        <div className="flex flex-wrap items-center gap-2 border-b border-vien p-2.5">
          <span className="relative w-full sm:w-60"><Search size={15} className="pointer-events-none absolute top-2 left-2 text-mo" />
            <Input aria-label="Tìm hóa đơn" placeholder={`Số, ký hiệu, ${ban ? 'khách hàng' : 'nhà cung cấp'}, MST…`} className="!pl-7" value={q} onChange={(e) => setQ(e.target.value)} /></span>
          <Select<LocTT> aria-label="Trạng thái thanh toán" className="w-44" value={tt} onChange={setTT} options={[
            { value: 'tat-ca', label: 'Tất cả trạng thái' }, { value: 'chua', label: 'Chưa thanh toán' }, { value: 'mot-phan', label: 'Thanh toán một phần' }, { value: 'xong', label: 'Đã thanh toán' }, { value: 'qua-han', label: 'Quá hạn' }]} />
          <PeriodPicker value={ky} onChange={setKy} />
          <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
            {dangChon.length > 0 && <Button icon={<Trash2 size={14} />} className="!text-am" dangChay={xoa.isPending} onClick={() => hoiXoa(dangChon)}>Xóa {dangChon.length} dòng</Button>}
            <IconButton nhan="Tải lại" onClick={() => void ds.refetch()}><RefreshCw size={16} className={clsx(ds.isFetching && 'animate-spin')} /></IconButton>
            <Button icon={<FileSpreadsheet size={15} />} dangChay={dangXuat} onClick={xuat}>Xuất Excel</Button>
            <Button kieu={chuLoc ? 'nhat' : 'vien'} icon={<Filter size={14} />} onClick={() => setMoLoc(true)}>Bộ lọc</Button>
            {nutThem()}
          </div>
          {chuLoc && <div className="flex w-full items-center gap-1 text-xs text-mo">Đang lọc: <b className="text-chu">{chuLoc}</b><button type="button" aria-label="Bỏ bộ lọc" title="Bỏ bộ lọc" onClick={() => setThem(KHONG_LOC)} className="rounded p-0.5 hover:bg-[#eef1f4] hover:text-chu"><X size={13} /></button></div>}
        </div>
        <DataTable rows={loc} cot={cot} rowKey={(r) => r.id} loading={ds.isLoading} error={ds.data ? undefined : ds.error} onRetry={() => void ds.refetch()} chon={chon} onChon={setChon} tong
          onXem={(r) => nav(duongDan.hoaDon(r.id))} thuTu={{ nguon: ban ? '/ban-hang' : '/mua-hang', duongDan: (r) => duongDan.hoaDon(r.id) }}
          dongHienTai={dong} chiTiet={(r) => <ChiTietNhanh loai="invoice" id={r.id} so={r.doc_no} />}
          menu={(r) => [
            { label: 'Sửa', icon: <Pencil size={14} />, onClick: () => nav(duongDan.hoaDon(r.id, true)) },
            { label: 'Nhân bản', icon: <Copy size={14} />, onClick: () => nhanBan(r) },
            { label: ban ? 'Thu tiền mặt' : 'Trả tiền mặt', icon: ban ? <ArrowDownToLine size={14} /> : <ArrowUpFromLine size={14} />, an: r.remaining <= 0, vach: true, onClick: () => thuTien(r, 'cash') },
            { label: ban ? 'Thu qua ngân hàng' : 'Trả qua ngân hàng', icon: <Landmark size={14} />, an: r.remaining <= 0, onClick: () => thuTien(r, 'bank') },
            { label: 'Xóa', icon: <Trash2 size={14} />, nguyHiem: true, vach: true, onClick: () => hoiXoa([r]) },
          ]}
          trong={dangLoc && tatCa?.length ? { title: 'Không có hóa đơn nào khớp bộ lọc', hint: 'Thử đổi từ khóa hoặc bỏ bớt điều kiện lọc.', action: <Button onClick={boLoc}>Bỏ lọc</Button> }
            : { title: `Chưa có hóa đơn ${ban ? 'bán ra' : 'mua vào'} trong kỳ này`, hint: `Kỳ đang xem: ${fmtNgay(ky.tu)} – ${fmtNgay(ky.den)}. Đổi kỳ ở thanh trên để xem hóa đơn cũ hơn.`, action: nutThem('nhat') }} />
      </section>

      {moLoc && <HopLoc ban={ban} dau={them} onClose={() => setMoLoc(false)} onLoc={(l) => { setThem(l.doiTuong || l.tu !== null || l.den !== null ? l : KHONG_LOC); setMoLoc(false) }} />}
      {biChan && (
        <Modal title="Kết quả xóa hóa đơn" onClose={() => setBiChan(null)} footer={<Button kieu="chinh" onClick={() => setBiChan(null)}>Đóng</Button>}>
          <p>Đã xóa <b>{biChan.xong}</b> hóa đơn. <b>{biChan.loi.length}</b> hóa đơn được giữ lại:</p>
          <ul className="mt-2 divide-y divide-[#edf0f3]">{biChan.loi.map((l) => <li key={l.so} className="py-2"><b>{l.so}</b><div className="text-mo">{l.lyDo}</div></li>)}</ul>
        </Modal>)}
    </Trang>)
}

function tenTrangThai(r: InvoiceRow, nay: string): string {
  const n = ngayQuaHan(r, nay), t = trangThaiTT(r)
  if (n > 0) return `Quá hạn ${n} ngày`
  if (t === 'xong') return r.payment_method === 'credit' ? 'Đã thanh toán' : `Đã thanh toán ${TEN_THANH_TOAN[r.payment_method].toLowerCase()}`
  return t === 'mot-phan' ? 'Thanh toán một phần' : 'Chưa thanh toán'
}
function TrangThai({ r, nay }: { r: InvoiceRow; nay: string }) {
  const t = trangThaiTT(r)
  return <Badge mau={ngayQuaHan(r, nay) > 0 ? 'do' : t === 'xong' ? 'xanh' : t === 'mot-phan' ? 'vang' : 'xam'}>{tenTrangThai(r, nay)}</Badge>
}

function HopLoc({ ban, dau, onClose, onLoc }: { ban: boolean; dau: LocThem; onClose: () => void; onLoc: (l: LocThem) => void }) {
  const [l, setL] = useState(dau)
  const nguoc = l.tu !== null && l.den !== null && l.tu > l.den
  const xong = () => { if (!nguoc) onLoc(l) }
  return (
    <Modal title="Bộ lọc" width={460} onClose={onClose} onSave={xong} footer={<><Button onClick={() => onLoc(KHONG_LOC)}>Bỏ lọc</Button><Button kieu="chinh" onClick={xong}>Áp dụng</Button></>}>
      <div className="grid grid-cols-2 gap-x-4 gap-y-3" onKeyDown={(e) => enterSangO(e)}>
        <Field className="col-span-2" label={ban ? 'Khách hàng' : 'Nhà cung cấp'}><PartnerPicker hienMa={false} loai={ban ? 'customer' : 'supplier'} value={l.doiTuong?.id ?? null} onChange={(p) => setL({ ...l, doiTuong: p })} /></Field>
        <Field label="Tổng tiền từ"><NumberInput value={l.tu} onChange={(v) => setL({ ...l, tu: v })} /></Field>
        <Field label="Đến" error={nguoc ? 'Phải lớn hơn số "từ"' : undefined}><NumberInput loi={nguoc} value={l.den} onChange={(v) => setL({ ...l, den: v })} /></Field>
      </div>
    </Modal>)
}
