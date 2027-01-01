import { clsx } from 'clsx'
import { ArrowDownToLine, ArrowUpFromLine, Copy, FileSpreadsheet, Filter, Pencil, RefreshCw, Search, Trash2, Wallet, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChiTietNhanh } from '@/components/ChiTietNhanh'
import { Trang } from '@/components/layout/Shell'
import { Badge, Button, CanhBao, Field, IconButton, Input, Modal, NutTach, Select, StatCard, Tabs, Tien, hoiLai, toast, useLop, type MucMenu } from '@/components/ui'
import { DataTable, type Cot } from '@/components/ui/bang'
import { ComboBox, NumberInput, PeriodPicker } from '@/components/ui/nhap'
import { hoiXoaPhieu } from '@/features/voucher/xoaPhieu'
import { api, useAccounts, useCashBook, useGhi, useSettings } from '@/lib/api'
import { tenKyExcel, xuatBang } from '@/lib/excel'
import { fmtNgay, fmtTien, khop } from '@/lib/format'
import { useKy } from '@/lib/ky'
import { thongBaoLoi } from '@/lib/loi'
import { duongDan, LY_DO_THEO_PHIEU, TEN_LY_DO, TEN_PHIEU } from '@/lib/nghiepvu'
import { cong } from '@/lib/tien'
import type { CashBook, CashRow, Kenh, LoaiPhieu } from '@/lib/types'

type Tab = 'phieu' | 'so'
type LoaiLoc = 'tat-ca' | 'thu' | 'chi' | 'chuyen' | 'hoa-don'
interface Loc { doiTuong: string | null; tu: number | null; den: number | null }
const LOC_TRONG: Loc = { doiTuong: null, tu: null, den: null }

const khoaDong = (r: CashRow) => `${r.kind}:${r.id}`
const xemDong = (r: CashRow, sua = false) => (r.kind === 'voucher' ? duongDan.phieu(r.id, sua) : duongDan.hoaDon(r.id, sua))
const laChuyen = (r: CashRow) => r.reason === 'withdraw' || r.reason === 'deposit'
const rong = (r: CashRow) => r.amount_in - r.amount_out

/** Màn Tiền mặt / Tiền gửi: danh sách phiếu và sổ có số dư lũy kế. */
export function CashPage({ kenh }: { kenh: Kenh }) {
  const mat = kenh === 'cash'
  const [q, setQ] = useSearchParams()
  const tab: Tab = q.get('tab') === 'so' ? 'so' : 'phieu'
  const [ky, setKy] = useKy(kenh)
  const [tk, setTk] = useState('')
  const so = useCashBook(kenh, ky.tu, ky.den, tk || null)
  const tenSo = mat ? 'Sổ quỹ' : 'Sổ tiền gửi'
  const am = so.data?.first_negative
  const tuNgay = `${fmtNgay(ky.tu)} – ${fmtNgay(ky.den)}`

  return (
    <Trang title={mat ? 'Tiền mặt' : 'Tiền gửi'}
      tabs={<Tabs<Tab> value={tab} onChange={(v) => setQ(v === 'so' ? { tab: 'so' } : {}, { replace: true })} items={[{ value: 'phieu', label: mat ? 'Thu, chi tiền' : 'Thu, chi tiền gửi' }, { value: 'so', label: tenSo }]} />}>
      <div className="grid shrink-0 gap-3 sm:grid-cols-3">
        <StatCard label="Tổng thu" mau="thu" value={so.data?.total_in} loading={!so.data} icon={<ArrowDownToLine size={17} />} sub={tuNgay} />
        <StatCard label="Tổng chi" mau="chi" value={so.data?.total_out} loading={!so.data} icon={<ArrowUpFromLine size={17} />} sub={tuNgay} />
        <StatCard label={mat ? 'Tồn quỹ' : 'Số dư tiền gửi'} mau="chinh" value={so.data?.closing} loading={!so.data} icon={<Wallet size={17} />} sub={so.data ? `Đầu kỳ ${fmtTien(so.data.opening)}` : ' '} />
      </div>
      {am && <CanhBao mau="do">{mat ? 'Quỹ tiền mặt' : 'Tiền gửi ngân hàng'} bị âm <b className="so">{fmtTien(-am.balance)}</b> đồng từ ngày {fmtNgay(am.posting_date)}, tại chứng từ {am.doc_no}. Kiểm tra xem có thiếu phiếu thu, sai ngày hoặc chưa nhập số dư đầu kỳ không.</CanhBao>}
      <section className="khoi flex min-h-0 flex-1 flex-col">
        {tab === 'phieu'
          ? <DanhSach mat={mat} so={so} ky={ky} setKy={setKy} tk={tk} setTk={setTk} />
          : <SoChiTiet mat={mat} so={so} ky={ky} setKy={setKy} tk={tk} setTk={setTk} tenSo={tenSo} />}
      </section>
    </Trang>)
}

interface PhanChung {
  mat: boolean; so: ReturnType<typeof useCashBook>; ky: ReturnType<typeof useKy>[0]; setKy: ReturnType<typeof useKy>[1]; tk: string; setTk: (v: string) => void
}

/** Lọc theo tài khoản ngân hàng, chỉ hiện khi công ty dùng từ hai tài khoản 112 trở lên. */
function ChonTaiKhoan({ mat, tk, setTk }: Pick<PhanChung, 'mat' | 'tk' | 'setTk'>) {
  const { data } = useAccounts()
  const ds = (data ?? []).filter((a) => a.is_active && a.code.startsWith('112') && !data!.some((b) => b.parent_code === a.code))
  if (mat || ds.length < 2) return null
  return <Select aria-label="Tài khoản ngân hàng" className="w-52" value={tk} onChange={setTk} options={[{ value: '', label: 'Tất cả tài khoản' }, ...ds.map((a) => ({ value: a.code, label: `${a.code} - ${a.name}` }))]} />
}

function NutChung({ so, onExcel }: { so: PhanChung['so']; onExcel: () => Promise<void> }) {
  const [chay, setChay] = useState(false)
  const xuat = async () => { setChay(true); try { await onExcel() } catch (e) { toast.loi(e) } finally { setChay(false) } }
  return (
    <>
      <IconButton nhan="Tải lại" onClick={() => so.refetch()}><RefreshCw size={16} className={clsx(so.isFetching && 'animate-spin')} /></IconButton>
      <Button icon={<FileSpreadsheet size={15} />} dangChay={chay} disabled={!so.data} onClick={xuat}>Xuất Excel</Button>
    </>)
}

/** Hai nút thu, chi kèm phím tắt của màn. phim: các phím thêm của từng thẻ. */
function NutThuChi({ mat, phim }: { mat: boolean; phim?: Record<string, () => void> }) {
  const nav = useNavigate()
  const thu: LoaiPhieu = mat ? 'PT' : 'NTTK', chi: LoaiPhieu = mat ? 'PC' : 'UNC'
  const mo = (l: LoaiPhieu) => () => nav(duongDan.phieuMoi(l))
  const muc = (l: LoaiPhieu): MucMenu[] => LY_DO_THEO_PHIEU[l].map((r) => ({ label: TEN_LY_DO[r], onClick: () => nav(duongDan.phieuMoi(l, { lyDo: r })) }))
  useLop(true, { phim: { ...phim, 'ctrl+1': mo(thu), 'ctrl+2': mo(chi) } })
  return (
    <>
      <NutTach title="Ctrl + 1" icon={<ArrowDownToLine size={15} />} nhanMui="Chọn loại thu tiền" width={260} items={muc(thu)} onClick={mo(thu)}>Thu tiền</NutTach>
      <NutTach title="Ctrl + 2" icon={<ArrowUpFromLine size={15} />} nhanMui="Chọn loại chi tiền" width={260} items={muc(chi)} lop="!bg-chi hover:!bg-orange-800" onClick={mo(chi)}>Chi tiền</NutTach>
    </>)
}

// ===================== Danh sách phiếu =====================
function DanhSach({ mat, so, ky, setKy, tk, setTk }: PhanChung) {
  const nav = useNavigate()
  const { data: s } = useSettings()
  const [tim, setTim] = useState('')
  const [loai, setLoai] = useState<LoaiLoc>('tat-ca')
  const [moLoc, setMoLoc] = useState(false)
  const [loc, setLoc] = useState<Loc>(LOC_TRONG)
  const [chon, setChon] = useState<Set<string>>(new Set())
  const [loiXoa, setLoiXoa] = useState<{ xong: number; ds: { doc_no: string; ly_do: string }[] } | null>(null)

  const goc = so.data?.rows
  const rows = useMemo(() => {
    if (!goc) return undefined
    return goc.filter((r) => {
      const t = Math.max(r.amount_in, r.amount_out)
      return khop(tim, r.doc_no, r.description, r.partner_name, r.person_name, TEN_LY_DO[r.reason], fmtTien(t), String(t))
        && (loai === 'tat-ca' || (loai === 'thu' ? r.amount_in > 0 : loai === 'chi' ? r.amount_out > 0 : loai === 'chuyen' ? laChuyen(r) : r.kind === 'invoice'))
        && (!loc.doiTuong || r.partner_id === loc.doiTuong) && (loc.tu === null || t >= loc.tu) && (loc.den === null || t <= loc.den)
    }).reverse() // mới nhất lên trên
  }, [goc, tim, loai, loc])
  const doiTuong = useMemo(() => {
    const m = new Map<string, string>()
    goc?.forEach((r) => { if (r.partner_id) m.set(r.partner_id, r.partner_name) })
    return [...m].map(([id, ten]) => ({ id, ten })).sort((a, b) => a.ten.localeCompare(b.ten, 'vi'))
  }, [goc])
  const soLoc = [loc.doiTuong, loc.tu, loc.den].filter((x) => x !== null).length
  const dangLoc = soLoc > 0 || tim.trim() !== '' || loai !== 'tat-ca'
  const thu = cong(rows?.map((r) => r.amount_in) ?? []), chi = cong(rows?.map((r) => r.amount_out) ?? [])
  // Chỉ tính các dòng còn đang nhìn thấy, tránh xóa nhầm dòng đã bị lọc mất
  const dangChon = rows?.filter((r) => chon.has(khoaDong(r))) ?? []
  const tapChon = useMemo(() => new Set(dangChon.map(khoaDong)), [chon, rows]) // eslint-disable-line

  const xoa = useGhi(async (ds: CashRow[]) => {
    const loi: { doc_no: string; ly_do: string }[] = []
    let canhBao: string[] = []
    for (const r of ds) {
      try { canhBao = (await (r.kind === 'voucher' ? api.deleteVoucher(r.id) : api.deleteInvoice(r.id))).warnings } catch (e) { loi.push({ doc_no: r.doc_no, ly_do: thongBaoLoi(e) }) }
    }
    return { xong: ds.length - loi.length, loi, canhBao }
  })
  const chayXoa = async (ds: CashRow[]) => {
    try {
      const k = await xoa.mutateAsync(ds)
      setChon(new Set())
      if (k.xong) toast.ok(ds.length === 1 ? `Đã xóa ${ds[0].doc_no}.` : `Đã xóa ${k.xong} chứng từ.`)
      k.canhBao.forEach((w) => toast.canhBao(w))
      if (k.loi.length) { if (ds.length === 1) toast.loi(k.loi[0].ly_do); else setLoiXoa({ xong: k.xong, ds: k.loi }) }
    } catch (e) { toast.loi(e) }
  }
  const xoaMot = async (r: CashRow) => {
    if (xoa.isPending) return
    try {
      if (r.kind === 'voucher') {
        const v = await api.getVoucher(r.id)
        if (!v) { toast.canhBao(`${r.doc_no} đã được xóa trước đó.`); void so.refetch(); return }
        if (!(await hoiXoaPhieu(v))) return
      } else if (!(await hoiLai({ title: `Xóa hóa đơn ${r.doc_no}?`, message: `Dòng này đến từ ${TEN_PHIEU[r.doc_type].toLowerCase()} thanh toán ngay. Xóa ở đây là xóa cả hóa đơn, không chỉ khoản tiền.`, ok: 'Xóa hóa đơn', huy: 'Không xóa', nguyHiem: true }))) return
      await chayXoa([r])
    } catch (e) { toast.loi(e) }
  }
  const xoaNhieu = async () => {
    const hd = dangChon.filter((r) => r.kind === 'invoice').length
    const y = [`Các chứng từ: ${dangChon.slice(0, 8).map((r) => r.doc_no).join(', ')}${dangChon.length > 8 ? '…' : ''}.`,
      hd ? `Trong đó có ${hd} hóa đơn thanh toán ngay, cả hóa đơn sẽ bị xóa.` : '', 'Hóa đơn đã được các phiếu này thanh toán sẽ trở lại trạng thái còn nợ.'].filter(Boolean).join('\n')
    if (await hoiLai({ title: `Xóa ${dangChon.length} chứng từ đã chọn?`, message: y, ok: `Xóa ${dangChon.length} chứng từ`, huy: 'Không xóa', nguyHiem: true })) await chayXoa(dangChon)
  }

  const cot: Cot<CashRow>[] = [
    { key: 'ht', header: 'Ngày hạch toán', width: 98, sort: (r) => r.posting_date, render: (r) => <span className="so">{fmtNgay(r.posting_date)}</span> },
    { key: 'ct', header: 'Ngày chứng từ', width: 98, sort: (r) => r.doc_date, render: (r) => <span className="so">{fmtNgay(r.doc_date)}</span> },
    { key: 'so', header: 'Số chứng từ', width: 104, sort: (r) => r.doc_no, render: (r) => <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => nav(xemDong(r))}>{r.doc_no}</button> },
    { key: 'mota', header: 'Diễn giải', total: <span className="font-normal text-mo">Thu <b className="text-thu">{fmtTien(thu)}</b> · Chi <b className="text-chi">{fmtTien(chi)}</b></span>, render: (r) => <span title={r.description}>{r.description}</span> },
    { key: 'tien', header: 'Số tiền', width: 124, align: 'right', sort: rong, total: <Tien v={thu - chi} />, render: (r) => r.amount_in > 0 && r.amount_out > 0
      ? <span className="so" title="Chuyển giữa các tài khoản cùng loại, không làm đổi tổng số dư">±{fmtTien(r.amount_in)}</span>
      : <span className={clsx('so font-medium', rong(r) >= 0 ? 'text-thu' : 'text-chi')}>{fmtTien(rong(r))}</span> },
    { key: 'dt', header: 'Đối tượng', width: 200, sort: (r) => r.partner_name, render: (r) => <span title={r.partner_name}>{r.partner_name}</span> },
    { key: 'lydo', header: 'Lý do', width: 214, sort: (r) => TEN_LY_DO[r.reason], render: (r) => laChuyen(r) ? <Badge mau="lam">{TEN_LY_DO[r.reason]}</Badge> : r.kind === 'invoice' ? <Badge mau="xam">{TEN_LY_DO[r.reason]}</Badge> : TEN_LY_DO[r.reason] },
  ]
  const dong = useRef<CashRow | null>(null) // dòng đang chọn trên bảng, cho phím tắt
  const nhanBan = (r: CashRow) => nav(r.kind === 'voucher' ? duongDan.phieuMoi(r.doc_type as LoaiPhieu, { saoChep: r.id }) : duongDan.hoaDonMoi(r.doc_type === 'BH' ? 'sale' : 'purchase', { saoChep: r.id }))
  const voiDong = (f: (r: CashRow) => void) => () => { if (dong.current) f(dong.current) }
  const phim = { 'ctrl+e': voiDong((r) => nav(xemDong(r, true))), 'ctrl+shift+c': voiDong(nhanBan), 'ctrl+d': () => void (dangChon.length ? xoaNhieu() : dong.current && xoaMot(dong.current)) }
  const menu = (r: CashRow): MucMenu[] => [
    { label: 'Sửa', icon: <Pencil size={14} />, onClick: () => nav(xemDong(r, true)) },
    { label: 'Nhân bản', icon: <Copy size={14} />, onClick: () => nhanBan(r) },
    { label: 'Xóa', icon: <Trash2 size={14} />, nguyHiem: true, vach: true, onClick: () => void xoaMot(r) },
  ]
  const xuat = () => xuatBang<CashRow>({
    tenFile: `${mat ? 'Thu-chi-tien-mat' : 'Thu-chi-tien-gui'}_${ky.tu}_${ky.den}`, congTy: s?.company_name, tieuDe: mat ? 'Danh sách thu, chi tiền mặt' : 'Danh sách thu, chi tiền gửi',
    phuDe: tenKyExcel(ky.tu, ky.den) + (dangLoc ? ' (đã lọc)' : ''), rows: rows ?? [],
    cot: [
      { header: 'Ngày hạch toán', type: 'date', width: 14, value: (r) => r.posting_date }, { header: 'Ngày chứng từ', type: 'date', width: 14, value: (r) => r.doc_date },
      { header: 'Số chứng từ', width: 14, value: (r) => r.doc_no }, { header: 'Diễn giải', width: 45, value: (r) => r.description },
      { header: 'Thu', type: 'money', value: (r) => r.amount_in || null, total: thu }, { header: 'Chi', type: 'money', value: (r) => r.amount_out || null, total: chi },
      { header: 'Đối tượng', width: 32, value: (r) => r.partner_name }, { header: 'Lý do', width: 30, value: (r) => TEN_LY_DO[r.reason] }, { header: 'TK đối ứng', width: 13, value: (r) => r.contra },
    ],
  })

  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-vien p-2.5">
        <span className="relative w-full sm:w-48"><Search size={15} className="pointer-events-none absolute top-2 left-2.5 text-mo" /><Input aria-label="Tìm trong danh sách" placeholder="Tìm số, diễn giải, đối tượng" className="pl-8" value={tim} onChange={(e) => setTim(e.target.value)} /></span>
        <Select<LoaiLoc> aria-label="Loại phiếu" className="w-40" value={loai} onChange={setLoai} options={[
          { value: 'tat-ca', label: 'Tất cả phiếu' }, { value: 'thu', label: 'Thu tiền' }, { value: 'chi', label: 'Chi tiền' }, { value: 'chuyen', label: 'Chuyển quỹ, ngân hàng' }, { value: 'hoa-don', label: 'Từ hóa đơn' }]} />
        <PeriodPicker value={ky} onChange={setKy} />
        <ChonTaiKhoan mat={mat} tk={tk} setTk={setTk} />
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
          <NutChung so={so} onExcel={xuat} />
          <Button icon={<Filter size={15} />} aria-expanded={moLoc} kieu={moLoc || soLoc ? 'nhat' : 'vien'} onClick={() => setMoLoc(!moLoc)}>Bộ lọc{soLoc > 0 && ` (${soLoc})`}</Button>
          <NutThuChi mat={mat} phim={phim} />
        </div>
      </div>
      {moLoc && (
        <div className="flex flex-wrap items-end gap-3 border-b border-vien bg-[#fafbfc] p-2.5">
          <Field label="Đối tượng" className="w-full sm:w-64"><ComboBox aria-label="Lọc theo đối tượng" items={doiTuong} value={loc.doiTuong} onChange={(x) => setLoc({ ...loc, doiTuong: x?.id ?? null })} getKey={(x) => x.id} getText={(x) => x.ten} getSearch={(x) => x.ten} placeholder="Tất cả đối tượng" cot={[{ header: 'Đối tượng có trong kỳ', render: (x) => x.ten }]} /></Field>
          <Field label="Số tiền từ" className="w-36"><NumberInput value={loc.tu} onChange={(v) => setLoc({ ...loc, tu: v })} /></Field>
          <Field label="đến" className="w-36"><NumberInput value={loc.den} onChange={(v) => setLoc({ ...loc, den: v })} /></Field>
          <Button icon={<X size={14} />} disabled={!soLoc} onClick={() => setLoc(LOC_TRONG)}>Bỏ lọc</Button>
        </div>)}
      {dangChon.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-brand-200 bg-brand-50 px-3 py-1.5">
          <span>Đang chọn <b>{dangChon.length}</b> chứng từ · thu <b className="so">{fmtTien(cong(dangChon.map((r) => r.amount_in)))}</b> · chi <b className="so">{fmtTien(cong(dangChon.map((r) => r.amount_out)))}</b></span>
          <Button className="ml-auto !text-am" icon={<Trash2 size={14} />} dangChay={xoa.isPending} onClick={() => void xoaNhieu()}>Xóa {dangChon.length} dòng</Button>
          <Button onClick={() => setChon(new Set())}>Bỏ chọn</Button>
        </div>)}
      <DataTable<CashRow> rows={rows} cot={cot} rowKey={khoaDong} loading={so.isPending} error={so.data ? undefined : so.error} onRetry={() => so.refetch()} chon={tapChon} onChon={setChon} onXem={(r) => nav(xemDong(r))} menu={menu} tong
        thuTu={{ nguon: mat ? '/tien-mat' : '/tien-gui', duongDan: xemDong }} dongHienTai={dong} chiTiet={(r) => <ChiTietNhanh loai={r.kind} id={r.id} so={r.doc_no} />}
        trong={dangLoc && goc?.length ? { title: 'Không có chứng từ nào khớp', hint: 'Thử bỏ bớt điều kiện tìm kiếm hoặc bộ lọc.', action: <Button onClick={() => { setTim(''); setLoai('tat-ca'); setLoc(LOC_TRONG) }}>Bỏ tìm và lọc</Button> }
          : { title: 'Chưa có chứng từ nào trong kỳ này', hint: 'Chọn kỳ khác, hoặc bấm Thu tiền / Chi tiền để lập phiếu đầu tiên.' }} />
      {loiXoa && (
        <Modal title={`Không xóa được ${loiXoa.ds.length} chứng từ`} width={600} onClose={() => setLoiXoa(null)} footer={<Button kieu="chinh" data-tu-dong onClick={() => setLoiXoa(null)}>Đã hiểu</Button>}>
          <p className="mb-3 text-mo">{loiXoa.xong ? `Đã xóa ${loiXoa.xong} chứng từ. ` : ''}Các chứng từ sau được giữ nguyên:</p>
          <ul className="space-y-2">{loiXoa.ds.map((x) => <li key={x.doc_no}><b>{x.doc_no}</b>: {x.ly_do}</li>)}</ul>
        </Modal>)}
    </>)
}

// ===================== Sổ quỹ / Sổ tiền gửi =====================
type DongSo = Pick<CashRow, 'posting_date' | 'doc_date' | 'doc_no' | 'description' | 'partner_name' | 'contra'> & { amount_in: number | null; amount_out: number | null; balance: number | null }

function SoChiTiet({ mat, so, ky, setKy, tk, setTk, tenSo }: PhanChung & { tenSo: string }) {
  const nav = useNavigate()
  const { data: s } = useSettings()
  const b: CashBook | undefined = so.data
  const cot: Cot<CashRow>[] = [
    { key: 'ht', header: 'Ngày hạch toán', width: 98, render: (r) => <span className="so">{fmtNgay(r.posting_date)}</span> },
    { key: 'ct', header: 'Ngày chứng từ', width: 98, render: (r) => <span className="so">{fmtNgay(r.doc_date)}</span> },
    { key: 'so', header: 'Số chứng từ', width: 104, render: (r) => <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => nav(xemDong(r))}>{r.doc_no}</button> },
    { key: 'mota', header: 'Diễn giải', render: (r) => <span title={r.description}>{r.description}</span> },
    { key: 'dt', header: 'Đối tượng', toiThieu: 150, render: (r) => <span title={r.partner_name}>{r.partner_name}</span> },
    { key: 'tk', header: 'TK đối ứng', width: 92, render: (r) => r.contra },
    { key: 'thu', header: 'Thu', width: 114, align: 'right', total: fmtTien(b?.total_in), render: (r) => <Tien v={r.amount_in} mau="thu" rongKhi0 /> },
    { key: 'chi', header: 'Chi', width: 114, align: 'right', total: fmtTien(b?.total_out), render: (r) => <Tien v={r.amount_out} mau="chi" rongKhi0 /> },
    { key: 'ton', header: mat ? 'Tồn quỹ' : 'Số dư', width: 120, align: 'right', total: <Tien v={b?.closing} />, render: (r) => <Tien v={r.balance} dam /> },
  ]
  const o = 'h-9 border-b border-[#edf0f3] bg-[#fafbfc] px-2.5 font-medium'
  const xuat = async () => {
    if (!b) return
    const trong: DongSo = { posting_date: '', doc_date: '', doc_no: '', description: '', partner_name: '', contra: null, amount_in: null, amount_out: null, balance: null }
    await xuatBang<DongSo>({
      tenFile: `${mat ? 'So-quy-tien-mat' : 'So-tien-gui'}_${ky.tu}_${ky.den}`, congTy: s?.company_name, tieuDe: mat ? 'Sổ quỹ tiền mặt' : 'Sổ tiền gửi ngân hàng', phuDe: tenKyExcel(ky.tu, ky.den) + (tk ? ` - Tài khoản ${tk}` : ''), coTong: false,
      dongDau: [null, null, null, 'Số dư đầu kỳ', null, null, null, null, b.opening],
      rows: [...b.rows, { ...trong, description: 'Cộng phát sinh trong kỳ', amount_in: b.total_in, amount_out: b.total_out }, { ...trong, description: 'Số dư cuối kỳ', balance: b.closing }],
      cot: [
        { header: 'Ngày hạch toán', type: 'date', width: 14, value: (r) => r.posting_date }, { header: 'Ngày chứng từ', type: 'date', width: 14, value: (r) => r.doc_date },
        { header: 'Số chứng từ', width: 14, value: (r) => r.doc_no }, { header: 'Diễn giải', width: 45, value: (r) => r.description }, { header: 'Đối tượng', width: 32, value: (r) => r.partner_name },
        { header: 'TK đối ứng', width: 13, value: (r) => r.contra }, { header: 'Thu', type: 'money', value: (r) => r.amount_in || null }, { header: 'Chi', type: 'money', value: (r) => r.amount_out || null }, { header: mat ? 'Tồn quỹ' : 'Số dư', type: 'money', width: 18, value: (r) => r.balance },
      ],
    })
  }
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b border-vien p-2.5">
        <PeriodPicker value={ky} onChange={setKy} />
        <ChonTaiKhoan mat={mat} tk={tk} setTk={setTk} />
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2"><NutChung so={so} onExcel={xuat} /><NutThuChi mat={mat} /></div>
      </div>
      <DataTable<CashRow> key={`${ky.tu}|${ky.den}|${tk}`} rows={b?.rows} cot={cot} rowKey={khoaDong} loading={so.isPending} error={b ? undefined : so.error} onRetry={() => so.refetch()} onXem={(r) => nav(xemDong(r))} tong thuTu={{ nguon: mat ? '/tien-mat' : '/tien-gui', duongDan: xemDong }}
        lopDong={(r) => (r.balance < 0 ? '[&>td]:!bg-red-50' : undefined)}
        dauBang={b && <tr><td className={o} colSpan={3} /><td className={o}>Số dư đầu kỳ</td><td className={o} colSpan={4} /><td className={clsx(o, 'text-right')}><Tien v={b.opening} dam /></td><td className={o} /></tr>}
        trong={{ title: `Chưa có phát sinh nào trong ${tenSo.toLowerCase()} ở kỳ này`, hint: 'Số dư cuối kỳ bằng số dư đầu kỳ.' }} />
    </>)
}
