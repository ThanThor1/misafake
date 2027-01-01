import { clsx } from 'clsx'
import { Copy, HandCoins, RotateCcw, Trash2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { BangNhap, KhungTren, ThanhCat, useHienTaiKhoan, type CotNhap } from '@/components/ChungTu'
import { AccountPicker, PartnerPicker } from '@/components/chon'
import { FullScreen, useDong } from '@/components/layout/FullScreen'
import { Badge, Button, CanhBao, Checkbox, DangTai, Field, Input, Menu, Tien, TrangThaiLoi, TrangThaiTrong, hoiLai, toast } from '@/components/ui'
import { DateInput, NumberInput } from '@/components/ui/nhap'
import { api, useGhi, useInvoice, useOpenItems, usePartners, useRecentVat, useSettings } from '@/lib/api'
import { boDua, chenDau, duaTruoc, nhanDua } from '@/lib/chuyenChungTu'
import { congNgay, fmtNgay, fmtTien, homNay } from '@/lib/format'
import { TEN_LY_DO, TEN_PHIEU, duongDan, tkThanhToan } from '@/lib/nghiepvu'
import type { HinhThucTT, Invoice, InvoiceInput, LoaiHoaDon, MucThue, Partner, Settings, TrungHoaDon } from '@/lib/types'
import { OThue } from './OThue'
import {
  dongMoi, dongTrong, goiDong, goiYThue, lechThue, lechTien, napDong, ngayQuaHan, suaDong, thueTuTinh, tienTuTinh, tongHD, veThueTuTinh, veTienTuTinh, type DongHD,
} from './tinhDong'

interface Tiep { lan: number; ngay: { hachToan: string; hoaDon: string }; muc?: MucThue }
interface Form {
  doc_no: string; auto_no: boolean; posting_date: string; invoice_date: string
  partner_id: string | null; partner_name: string; tax_code: string; address: string; series: string; invoice_no: string
  description: string; moTaTuDong: boolean; due_date: string; hanTuDong: boolean
  payment_method: HinhThucTT; payment_account: string | null   // null = theo Thiết lập
}

const chuThe = (k: LoaiHoaDon) => (k === 'sale' ? 'khách hàng' : 'nhà cung cấp')
const goiYMoTa = (k: LoaiHoaDon, ten: string, so: string) => {
  const t = ten.trim(), s = so.trim()
  return `${k === 'sale' ? 'Bán hàng' : 'Mua hàng'}${t ? (k === 'sale' ? ' cho ' : ' của ') + t : ''}${s ? ` theo hóa đơn số ${s}` : ''}`
}

function khoiTao(kind: LoaiHoaDon, s: Settings, o: { goc?: Invoice; laSao?: boolean; doiTuong?: Partner; ngay?: Tiep['ngay'] }): Form {
  const nay = homNay(), g = o.goc
  if (!g) {
    const p = o.doiTuong
    return {
      doc_no: '', auto_no: true, posting_date: o.ngay?.hachToan ?? nay, invoice_date: o.ngay?.hoaDon ?? nay,
      partner_id: p?.id ?? null, partner_name: p?.name ?? '', tax_code: p?.tax_code ?? '', address: p?.address ?? '', series: '', invoice_no: '',
      description: '', moTaTuDong: true, due_date: '', hanTuDong: true, payment_method: 'credit', payment_account: null,
    }
  }
  const f: Form = {
    doc_no: g.doc_no, auto_no: false, posting_date: g.posting_date, invoice_date: g.invoice_date, partner_id: g.partner_id, partner_name: g.partner_name,
    tax_code: g.tax_code, address: g.address, series: g.series, invoice_no: g.invoice_no, description: g.description,
    moTaTuDong: g.description === goiYMoTa(kind, g.partner_name, g.invoice_no), due_date: g.due_date ?? '',
    // Hạn chỉ tự chạy theo ngày hóa đơn nếu trước đó vẫn đúng bằng hạn mặc định (hoặc chưa từng có hạn vì trả ngay)
    hanTuDong: g.payment_method !== 'credit' || g.due_date === congNgay(g.invoice_date, s.default_due_days),
    payment_method: g.payment_method, payment_account: g.payment_account,
  }
  return o.laSao ? { ...f, doc_no: '', auto_no: true, posting_date: nay, invoice_date: nay, invoice_no: '', due_date: '', hanTuDong: true } : f
}

/** Màn hóa đơn: nạp đủ dữ liệu cần thiết rồi mới dựng biểu mẫu, nhờ vậy tải lại ngầm không ghi đè số đang gõ. */
export function InvoiceForm() {
  const { id = 'moi' } = useParams()
  const [q] = useSearchParams()
  const nav = useNavigate(), loc = useLocation(), qc = useQueryClient()
  const laMoi = id === 'moi'
  const saoChep = laMoi ? q.get('sao-chep') : null
  const doiTuong = laMoi ? q.get('doi-tuong') : null
  const { data: s } = useSettings()
  const goc = useInvoice(laMoi ? saoChep : id)
  const dl = goc.data ?? (laMoi ? undefined : nhanDua<Invoice>(id)) // vừa cất hoặc bấm trước / sau: có sẵn, khỏi chờ tải
  useEffect(() => { if (goc.data) boDua() }, [goc.data])
  const kind: LoaiHoaDon = dl?.kind ?? (q.get('loai') === 'purchase' ? 'purchase' : 'sale')
  const mucThue = useRecentVat(kind)
  const doiTac = usePartners()
  const [suaId, setSuaId] = useState<string | null>(null)
  useEffect(() => setSuaId(null), [id]) // sang hóa đơn khác rồi quay lại thì mở ở chế độ xem
  const [tiep, setTiep] = useState<Tiep | null>(null)
  const tuTrang = (loc.state ?? null) as Tiep | null
  const lan = [tiep, tuTrang].filter((x): x is Tiep => !!x?.lan).sort((a, b) => b.lan - a.lan)[0]

  const canGoc = !laMoi || !!saoChep
  const veDau = kind === 'sale' ? '/ban-hang' : '/mua-hang'
  if ((canGoc && !dl && goc.isLoading) || mucThue.isLoading || !s || (doiTuong && doiTac.isLoading)) return <DangTai className="h-full" text="Đang mở hóa đơn…" />
  if (canGoc && !dl) {
    return (
      <div className="flex h-full items-center justify-center p-4"><div className="khoi w-full max-w-lg">
        {goc.error ? <TrangThaiLoi error={goc.error} onRetry={goc.refetch} />
          : <TrangThaiTrong title="Không tìm thấy hóa đơn này" hint="Hóa đơn có thể đã bị xóa." action={<Button kieu="chinh" onClick={() => nav(veDau, { replace: true })}>Về danh sách</Button>} />}
      </div></div>)
  }

  const daKhoa = !laMoi && !!s.lock_date && dl!.posting_date <= s.lock_date
  const xem = !laMoi && (daKhoa || !(q.get('sua') === '1' || suaId === id))
  const khoa = laMoi ? `moi|${kind}|${saoChep}|${doiTuong}|${lan?.lan ?? 0}` : xem ? `xem|${id}|${dl!.updated_at}` : `sua|${id}`
  return (
    <BieuMau key={khoa} kind={kind} s={s} goc={laMoi ? undefined : dl!} mau={saoChep ? dl! : undefined} xem={xem} daKhoa={daKhoa} ngay={lan?.ngay}
      doiTuong={doiTuong ? doiTac.data?.find((p) => p.id === doiTuong) : undefined} ganDay={lan?.muc ? [lan.muc, ...(mucThue.data ?? [])] : mucThue.data ?? []} veDau={veDau}
      onSua={() => setSuaId(id)}
      onXem={(hd, moi) => {
        if (moi && hd === id) qc.setQueryData(['invoice', id], moi); else if (moi) duaTruoc(hd, moi)
        setSuaId(null)
        nav(duongDan.hoaDon(hd), { replace: true })
      }}
      onTiep={(ngay, muc) => {
        const t: Tiep = { lan: Date.now(), ngay, muc }
        if (laMoi && !saoChep && !doiTuong) setTiep(t)
        else nav(duongDan.hoaDonMoi(kind), { replace: true, state: t })
      }} />)
}

function BieuMau({ kind, s, goc, mau, xem, daKhoa, ngay, doiTuong, ganDay, veDau, onSua, onXem, onTiep }: {
  kind: LoaiHoaDon; s: Settings; goc?: Invoice; mau?: Invoice; xem: boolean; daKhoa: boolean; ngay?: Tiep['ngay']; doiTuong?: Partner; ganDay: MucThue[]; veDau: string
  onSua: () => void; onTiep: (ngay: Tiep['ngay'], muc?: MucThue) => void
  onXem: (id: string, moi?: Invoice | null) => void   // về chế độ xem của hóa đơn id, moi = bản vừa cất nếu đã tải được
}) {
  const nav = useNavigate()
  const dong = useDong(veDau)
  const ban = kind === 'sale', ben = ban ? 'receivable' : 'payable'
  const tkMacDinh = { hang: ban ? s.acc_revenue : s.acc_purchase, thue: ban ? s.acc_vat_out : s.acc_vat_in }
  const [f, setF] = useState<Form>(() => khoiTao(kind, s, { goc: goc ?? mau, laSao: !!mau, doiTuong, ngay }))
  const [rows, setRows] = useState<DongHD[]>(() => { const n = (goc ?? mau)?.lines.map(napDong) ?? []; return n.length ? n : [dongMoi([], ganDay, tkMacDinh)] })
  const [daSua, setDaSua] = useState(false)
  const [thu, setThu] = useState(false)           // đã bấm Cất ít nhất một lần -> tô đỏ ô sai
  const [hienTK, setHienTK] = useHienTaiKhoan()
  const [truUng, setTruUng] = useState(!goc)
  const [tienTru, setTienTru] = useState<number | null>(null) // null = trừ tối đa
  const [trung, setTrung] = useState<TrungHoaDon | null>(null)
  const [dangCat, setDangCat] = useState(false)
  const khoaCat = useRef(false), choDi = useRef(false), than = useRef<HTMLDivElement>(null)
  const luu = useGhi(api.saveInvoice), xoa = useGhi(api.deleteInvoice)

  const dat = (p: Partial<Form>) => { setDaSua(true); setF((x) => ({ ...x, ...p })) }
  const doiDong = (khoa: string, fn: (d: DongHD) => DongHD) => { setDaSua(true); setRows((ds) => ds.map((d) => (d.khoa === khoa ? fn(d) : d))) }

  // ----- Các giá trị suy ra -----
  const ghiNo = f.payment_method === 'credit'
  const moTa = f.moTaTuDong ? goiYMoTa(kind, f.partner_name, f.invoice_no) : f.description
  const han = !ghiNo ? '' : f.hanTuDong ? (f.invoice_date ? congNgay(f.invoice_date, s.default_due_days) : '') : f.due_date
  const tkTT = f.payment_account ?? tkThanhToan(kind, f.payment_method, s)
  const t = useMemo(() => tongHD(rows), [rows])
  const goiY = useMemo(() => goiYThue(rows, ganDay), [rows, ganDay])
  const daTra = goc?.payment_method === 'credit' ? goc.paid : 0
  const khoaTT = !xem && daTra > 0
  const no = useOpenItems(!xem && ghiNo && f.partner_id ? ben : null, f.partner_id)
  const ungTruoc = !xem && ghiNo && f.partner_id ? no.data?.advance ?? 0 : 0
  const truToiDa = Math.max(0, Math.min(ungTruoc, t.tong - daTra))
  const tru = truUng ? Math.min(tienTru ?? truToiDa, truToiDa) : 0
  const vuotNguong = !ban && f.payment_method === 'cash' && s.cash_vat_threshold > 0 && t.tong >= s.cash_vat_threshold
  const loaiPhieu = ban ? 'BH' : 'MH'

  useEffect(() => { document.title = `${TEN_PHIEU[loaiPhieu]} ${f.doc_no} - Sổ Gọn` }, [loaiPhieu, f.doc_no])
  useEffect(() => {
    if (goc) return
    let con = true
    api.nextDocNo(loaiPhieu).then((so) => { if (con) setF((x) => (x.auto_no ? { ...x, doc_no: so } : x)) }).catch(() => { /* để trống, khi cất máy chủ tự cấp số */ })
    return () => { con = false }
  }, []) // eslint-disable-line

  // Báo trùng hóa đơn ngay khi đang nhập
  useEffect(() => {
    if (xem || !f.invoice_no.trim()) { setTrung(null); return }
    let con = true
    const h = setTimeout(() => { api.findDuplicate(kind, f.tax_code, f.series, f.invoice_no, goc?.id).then((r) => { if (con) setTrung(r) }).catch(() => { /* lúc cất sẽ kiểm tra lại */ }) }, 350)
    return () => { con = false; clearTimeout(h) }
  }, [kind, xem, f.tax_code, f.series, f.invoice_no, goc?.id])

  // ----- Kiểm tra trước khi cất -----
  const loi = useMemo(() => {
    const dongLoi: Record<string, { ten?: boolean; tien?: boolean; muc?: boolean; thue?: boolean; tk?: boolean; tkThue?: boolean }> = {}
    const ds: string[] = []
    const thieuDT = ghiNo && !f.partner_id
    if (thieuDT) ds.push(`Chưa chọn ${chuThe(kind)}. Hóa đơn chưa thanh toán phải gắn với một ${chuThe(kind)} trong danh mục.`)
    if (!f.posting_date) ds.push('Chưa nhập ngày hạch toán.')
    if (!f.invoice_date) ds.push('Chưa nhập ngày hóa đơn.')
    const co = rows.filter((d) => !dongTrong(d))
    if (!co.length) ds.push('Hóa đơn chưa có dòng hàng nào.')
    rows.forEach((d, i) => {
      if (dongTrong(d)) return
      const l: (typeof dongLoi)[string] = {}
      const bao = (k: keyof typeof l, m: string) => { l[k] = true; ds.push(`Dòng ${i + 1}: ${m}`) }
      if (!d.item_name.trim()) bao('ten', 'chưa nhập tên hàng hóa, dịch vụ.')
      if (d.amount === null) bao('tien', 'chưa nhập thành tiền.')
      if (!d.vat_exempt && d.vat_rate === null) bao('muc', 'chưa nhập % thuế GTGT. Hãy gõ số % hoặc chọn "Không chịu thuế".')
      else if (!d.vat_exempt && d.vat_rate! > 100) bao('muc', '% thuế không được lớn hơn 100.')
      else if (!d.vat_exempt && d.vat_amount === null && d.amount !== null) bao('thue', 'chưa nhập tiền thuế.')
      if (!d.account_code || /^(111|112|131|331)/.test(d.account_code)) bao('tk', d.account_code ? `tài khoản ${ban ? 'doanh thu' : 'hàng/chi phí'} không được là tài khoản tiền hoặc công nợ.` : 'chưa chọn tài khoản.')
      if (!d.vat_account || /^(111|112|131|331)/.test(d.vat_account)) bao('tkThue', d.vat_account ? 'tài khoản thuế không được là tài khoản tiền hoặc công nợ.' : 'chưa chọn tài khoản thuế.')
      if (Object.keys(l).length) dongLoi[d.khoa] = l
    })
    if (co.length && !ds.length && t.tong <= 0) ds.push('Tổng tiền hóa đơn phải lớn hơn 0.')
    if (co.length && t.tong > 0 && t.tong < daTra) ds.push(`Hóa đơn đã được thanh toán ${fmtTien(daTra)} đồng nên tổng tiền không được nhỏ hơn số này.`)
    return { ds, dong: dongLoi, thieuDT }
  }, [rows, f, ghiNo, kind, ban, t.tong, daTra])

  /** Cất xong thì ở lại hóa đơn, mở hóa đơn mới, hay đóng về danh sách. */
  const cat = async (cach: 'o-lai' | 'them' | 'dong') => {
    if (xem || khoaCat.current) return
    setThu(true)
    if (loi.ds.length) {
      if (Object.values(loi.dong).some((l) => l.tk || l.tkThue)) setHienTK(true)
      toast.loi(loi.ds[0] + (loi.ds.length > 1 ? ` (còn ${loi.ds.length - 1} lỗi khác)` : ''))
      setTimeout(() => than.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus(), 30)
      return
    }
    khoaCat.current = true; setDangCat(true)
    try {
      // Hóa đơn đang sửa mà không đổi MST, ký hiệu, số thì không hỏi lại chuyện trùng
      const doiSo = !goc || goc.tax_code !== f.tax_code.trim() || goc.series !== f.series.trim() || goc.invoice_no !== f.invoice_no.trim()
      const tr = doiSo && f.invoice_no.trim() ? await api.findDuplicate(kind, f.tax_code, f.series, f.invoice_no, goc?.id) : null
      if (tr) {
        setTrung(tr)
        if (!(await hoiLai({ title: 'Hóa đơn này có vẻ bị trùng', message: `Đã có hóa đơn cùng ${ban ? '' : 'mã số thuế, '}ký hiệu và số:\n${moTaTrung(tr)}\n\nBạn vẫn muốn cất hóa đơn này?`, ok: 'Vẫn cất', huy: 'Kiểm tra lại' }))) return
      }
      const p: InvoiceInput = {
        id: goc?.id, kind, doc_no: f.doc_no.trim(), auto_no: f.auto_no, posting_date: f.posting_date, invoice_date: f.invoice_date, partner_id: f.partner_id,
        partner_name: f.partner_name.trim(), tax_code: f.tax_code.trim(), address: f.address.trim(), series: f.series.trim(), invoice_no: f.invoice_no.trim(),
        description: moTa.trim(), due_date: han || null, payment_method: f.payment_method, payment_account: tkTT, advance_amount: tru,
        lines: rows.filter((d) => !dongTrong(d)).map(goiDong),
      }
      const r = await luu.mutateAsync(p)
      choDi.current = true
      toast.ok(`Đã cất hóa đơn ${r.doc_no}.${tru > 0 ? ` Đã trừ ${fmtTien(tru)} tiền ứng trước.` : ''}`)
      r.warnings?.forEach(toast.canhBao)
      if (cach === 'them') {
        const cuoi = p.lines[p.lines.length - 1] // mức thuế vừa dùng là gợi ý đầu tiên của hóa đơn kế tiếp
        onTiep({ hachToan: f.posting_date, hoaDon: f.invoice_date }, { vat_exempt: cuoi.vat_exempt, vat_rate: cuoi.vat_rate })
      } else if (cach === 'dong') dong()
      else {
        const moi = await api.getInvoice(r.id).catch(() => null) // lỗi mạng thì màn xem tự tải lại
        chenDau(veDau, duongDan.hoaDon(r.id))
        onXem(r.id, moi)
      }
    } catch (e) { toast.loi(e) } finally { khoaCat.current = false; setDangCat(false) }
  }

  const xoaHD = async () => {
    if (!goc || !(await hoiLai({ title: `Xóa hóa đơn ${goc.doc_no}?`, message: `${goc.partner_name || goc.description}\nTổng tiền ${fmtTien(goc.total)} đồng. Hóa đơn đã xóa không lấy lại được.`, ok: 'Xóa', nguyHiem: true }))) return
    try {
      const r = await xoa.mutateAsync(goc.id)
      choDi.current = true
      toast.ok(`Đã xóa hóa đơn ${goc.doc_no}.`)
      r.warnings?.forEach(toast.canhBao)
      dong()
    } catch (e) { toast.loi(e) }
  }

  const hoan = async () => {
    if (khoaCat.current || !goc) return
    if (daSua && !(await hoiLai({ title: 'Hoãn việc sửa?', message: 'Phần vừa sửa sẽ bị bỏ, hóa đơn trở lại như lần cất gần nhất.', ok: 'Hoãn, bỏ phần sửa', huy: 'Sửa tiếp', nguyHiem: true }))) return
    choDi.current = true
    onXem(goc.id)
  }
  const nhanBan = () => nav(duongDan.hoaDonMoi(kind, { saoChep: goc!.id }), { replace: true })
  const themMoi = () => nav(duongDan.hoaDonMoi(kind), { replace: true })

  const themDong = () => { setDaSua(true); setRows((ds) => [...ds, dongMoi(ds, ganDay, tkMacDinh)]) }
  const enterThemDong = () => { if (!dongTrong(rows[rows.length - 1])) themDong() }
  const chonDoiTuong = (p: Partner | null) => {
    setTienTru(null)
    dat(p ? { partner_id: p.id, partner_name: p.name, tax_code: p.tax_code, address: p.address } : { partner_id: null, partner_name: '', tax_code: '', address: '' })
  }
  const doiNgayHT = (v: string) => dat({ posting_date: v, ...(f.invoice_date === f.posting_date ? { invoice_date: v } : {}) })

  const sai = (k: string, c: 'ten' | 'tien' | 'muc' | 'thue' | 'tk' | 'tkThue') => thu && !!loi.dong[k]?.[c]
  const cot: CotNhap<DongHD>[] = [
    { key: 'ten', header: 'Tên hàng hóa, dịch vụ', render: (d, i) => <Input luoi readOnly={xem} aria-label={`Tên hàng dòng ${i + 1}`} title={d.item_name} loi={sai(d.khoa, 'ten')} value={d.item_name} onChange={(e) => doiDong(d.khoa, (x) => suaDong(x, { item_name: e.target.value }))} /> },
    { key: 'dvt', header: 'ĐVT', width: 80, render: (d, i) => <Input luoi readOnly={xem} aria-label={`Đơn vị tính dòng ${i + 1}`} value={d.unit} onChange={(e) => doiDong(d.khoa, (x) => suaDong(x, { unit: e.target.value }))} /> },
    { key: 'sl', header: 'Số lượng', width: 100, align: 'right', render: (d, i) => <NumberInput luoi thapPhan choAm readOnly={xem} aria-label={`Số lượng dòng ${i + 1}`} value={d.quantity} onChange={(v) => doiDong(d.khoa, (x) => suaDong(x, { quantity: v }))} /> },
    { key: 'gia', header: 'Đơn giá', width: 130, align: 'right', render: (d, i) => <NumberInput luoi thapPhan choAm readOnly={xem} aria-label={`Đơn giá dòng ${i + 1}`} value={d.unit_price} onChange={(v) => doiDong(d.khoa, (x) => suaDong(x, { unit_price: v }))} /> },
    { key: 'tien', header: 'Thành tiền', width: 145, align: 'right', total: fmtTien(t.hang), render: (d, i) => (
      <OSuaDe lech={lechTien(d)} tuTinh={tienTuTinh(d)} xem={xem} onVe={() => doiDong(d.khoa, veTienTuTinh)}>
        <NumberInput luoi choAm readOnly={xem} aria-label={`Thành tiền dòng ${i + 1}`} loi={sai(d.khoa, 'tien')} value={d.amount} onChange={(v) => doiDong(d.khoa, (x) => suaDong(x, { amount: v }))} />
      </OSuaDe>) },
    { key: 'muc', header: '% thuế GTGT', width: 128, align: 'right', render: (d, i) => <OThue readOnly={xem} goiY={goiY} aria-label={`Phần trăm thuế dòng ${i + 1}`} loi={sai(d.khoa, 'muc')} value={{ vat_exempt: d.vat_exempt, vat_rate: d.vat_rate }} onChange={(m) => doiDong(d.khoa, (x) => suaDong(x, m))} /> },
    { key: 'thue', header: 'Tiền thuế', width: 130, align: 'right', total: fmtTien(t.thue), render: (d, i) => (
      <OSuaDe lech={lechThue(d)} tuTinh={thueTuTinh(d)} xem={xem} onVe={() => doiDong(d.khoa, veThueTuTinh)}>
        <NumberInput luoi choAm readOnly={xem} className={d.vat_exempt ? '!text-mo' : undefined} aria-label={`Tiền thuế dòng ${i + 1}`} loi={sai(d.khoa, 'thue')} value={d.vat_amount} onChange={(v) => doiDong(d.khoa, (x) => suaDong(x, { vat_amount: v }))} />
      </OSuaDe>) },
    { key: 'tk', header: ban ? 'TK doanh thu' : 'TK hàng/chi phí', width: 122, an: !hienTK, render: (d, i) => <AccountPicker luoi readOnly={xem} aria-label={`Tài khoản dòng ${i + 1}`} loi={sai(d.khoa, 'tk')} value={d.account_code} onChange={(v) => doiDong(d.khoa, (x) => suaDong(x, { account_code: v }))} /> },
    { key: 'tkThue', header: 'TK thuế', width: 104, an: !hienTK, render: (d, i) => <AccountPicker luoi readOnly={xem} aria-label={`Tài khoản thuế dòng ${i + 1}`} batDau={ban ? ['333'] : ['133']} loi={sai(d.khoa, 'tkThue')} value={d.vat_account} onChange={(v) => doiDong(d.khoa, (x) => suaDong(x, { vat_account: v }))} /> },
  ]

  const conLai = goc && goc.payment_method === 'credit' ? goc.total - goc.paid : 0
  const quaHan = goc ? ngayQuaHan({ remaining: conLai, due_date: goc.due_date }, homNay()) : 0
  const thuTien = (loai: 'cash' | 'bank') => nav(duongDan.phieuMoi(ban ? (loai === 'cash' ? 'PT' : 'NTTK') : loai === 'cash' ? 'PC' : 'UNC',
    { lyDo: ban ? 'collect_invoice' : 'pay_invoice', doiTuong: goc!.partner_id!, hoaDon: goc!.id }))

  return (
    <FullScreen title={`${TEN_PHIEU[loaiPhieu]} ${f.doc_no}`} daSua={daSua && !xem} choDi={choDi} veDau={veDau} themDong={xem ? undefined : enterThemDong}
      onSave={xem ? undefined : () => void cat('o-lai')} onSaveNew={xem ? undefined : () => void cat('them')} onSaveClose={xem ? undefined : () => void cat('dong')}
      phim={xem ? { 'ctrl+1': themMoi, 'ctrl+e': daKhoa ? undefined : onSua, 'ctrl+d': daKhoa ? undefined : () => void xoaHD(), 'ctrl+shift+c': nhanBan } : goc ? { 'ctrl+u': () => void hoan() } : undefined}
      footer={<ThanhCat hienTK={hienTK} onHienTK={setHienTK} xem={xem} dangChay={dangCat} onHuy={dong} onHoan={goc ? () => void hoan() : undefined} onCat={() => void cat('o-lai')} onCatThem={() => void cat('them')} onCatDong={() => void cat('dong')} onSua={daKhoa ? undefined : onSua} onThemMoi={themMoi}
        them={xem && goc && <>
          {conLai > 0 && <Menu width={190} items={[{ label: ban ? 'Thu tiền mặt' : 'Trả tiền mặt', onClick: () => thuTien('cash') }, { label: ban ? 'Thu qua ngân hàng' : 'Trả qua ngân hàng', onClick: () => thuTien('bank') }]}
            trigger={({ ref, onClick, open }) => <Button ref={ref} kieu="nhat" icon={<HandCoins size={15} />} aria-expanded={open} onClick={onClick}>{ban ? 'Thu tiền' : 'Trả tiền'}</Button>} />}
          <Button icon={<Copy size={14} />} title="Ctrl + Shift + C" onClick={nhanBan}>Nhân bản</Button>
          {!daKhoa && <Button icon={<Trash2 size={14} />} className="!text-am" title="Ctrl + D" dangChay={xoa.isPending} onClick={xoaHD}>Xóa</Button>}
        </>} />}>
      <div ref={than} className="mx-auto max-w-[1500px] space-y-3 p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div role="radiogroup" aria-label="Trạng thái thanh toán" className="flex flex-wrap overflow-hidden rounded border border-[#c5cdd6] bg-white">
            {([['credit', 'Chưa thanh toán'], ['cash', ban ? 'Thu ngay tiền mặt' : 'Trả ngay tiền mặt'], ['bank', ban ? 'Thu ngay chuyển khoản' : 'Trả ngay chuyển khoản']] as [HinhThucTT, string][]).map(([v, ten]) => (
              <button key={v} type="button" role="radio" aria-checked={f.payment_method === v} disabled={xem || khoaTT} onClick={() => f.payment_method !== v && dat({ payment_method: v, payment_account: null })}
                className={clsx('h-8 border-r border-[#dfe4ea] px-3 font-medium last:border-r-0', f.payment_method === v ? 'bg-brand-600 text-white' : 'hover:bg-[#f4f6f8] disabled:text-mo disabled:hover:bg-white')}>{ten}</button>))}
          </div>
          {xem && goc && <BadgeTT goc={goc} conLai={conLai} quaHan={quaHan} ban={ban} />}
        </div>

        {daKhoa && <CanhBao mau="lam">Sổ đã khóa đến hết ngày {fmtNgay(s.lock_date)} nên hóa đơn này chỉ xem được. Muốn sửa, vào Thiết lập → Khóa sổ để mở khóa trước.</CanhBao>}
        {khoaTT && <CanhBao mau="lam">Hóa đơn đã được thanh toán {fmtTien(daTra)} đồng nên không đổi được {chuThe(kind)} và hình thức thanh toán. Muốn đổi, hãy xóa phiếu thanh toán hoặc bỏ đối trừ trước.</CanhBao>}
        {trung && !xem && <CanhBao action={<Button kieu="chu" className="!h-5" onClick={() => window.open(duongDan.hoaDon(trung.id), '_blank')}>Mở xem</Button>}>Có thể nhập trùng: đã có hóa đơn {moTaTrung(trung)}.</CanhBao>}
        {vuotNguong && <CanhBao>Hóa đơn từ {fmtTien(s.cash_vat_threshold)} đồng trở lên mà trả bằng tiền mặt có thể <b>không được khấu trừ thuế GTGT đầu vào</b>, vì quy định yêu cầu chứng từ thanh toán không dùng tiền mặt. Bạn vẫn cất được hóa đơn này.</CanhBao>}

        <KhungTren tong={t.tong} duoiTong={
          xem && goc ? ghiNo && <div className="mt-1 text-xs text-mo">{ban ? 'Đã thu' : 'Đã trả'} <Tien v={goc.paid} /> · Còn lại <b><Tien v={conLai} /></b></div>
            : tru > 0 && <div className="mt-1 text-xs text-mo">Trừ ứng trước <Tien v={tru} /> · Còn {ban ? 'phải thu' : 'phải trả'} <b><Tien v={t.tong - daTra - tru} /></b></div>}
          trai={
            <div className="grid gap-x-4 gap-y-3 sm:grid-cols-12">
              <Field className="sm:col-span-4" label={ban ? 'Khách hàng' : 'Nhà cung cấp'} required={ghiNo} error={thu && loi.thieuDT ? `Chưa chọn ${chuThe(kind)}` : undefined}>
                <PartnerPicker loai={ban ? 'customer' : 'supplier'} value={f.partner_id} onChange={chonDoiTuong} readOnly={xem || khoaTT} loi={thu && loi.thieuDT} autoFocus={!goc && !doiTuong} />
              </Field>
              <Field className="sm:col-span-8" label={ban ? 'Tên khách hàng' : 'Tên nhà cung cấp'}><Input readOnly={xem} value={f.partner_name} onChange={(e) => dat({ partner_name: e.target.value })} /></Field>
              <Field className="sm:col-span-4" label="Mã số thuế"><Input readOnly={xem} value={f.tax_code} onChange={(e) => dat({ tax_code: e.target.value })} /></Field>
              <Field className="sm:col-span-8" label="Địa chỉ"><Input readOnly={xem} value={f.address} onChange={(e) => dat({ address: e.target.value })} /></Field>
              <Field className="sm:col-span-4" label="Ký hiệu hóa đơn"><Input readOnly={xem} value={f.series} onChange={(e) => dat({ series: e.target.value })} /></Field>
              <Field className="sm:col-span-4" label="Số hóa đơn"><Input readOnly={xem} inputMode="numeric" value={f.invoice_no} onChange={(e) => dat({ invoice_no: e.target.value })} /></Field>
              {ghiNo && <Field className="sm:col-span-4" label="Hạn thanh toán" hint={!xem && han && f.invoice_date && han < f.invoice_date ? <span className="text-amber-700">Hạn đang sớm hơn ngày hóa đơn</span> : undefined}>
                <DateInput readOnly={xem} value={han} onChange={(v) => { if (v !== han) dat({ due_date: v, hanTuDong: false }) }} />
              </Field>}
              <Field className={hienTK ? 'sm:col-span-8' : 'sm:col-span-12'} label="Diễn giải"><Input readOnly={xem} value={moTa} onChange={(e) => dat({ description: e.target.value, moTaTuDong: false })} /></Field>
              {hienTK && <Field className="sm:col-span-4" label={`TK ${ban ? 'Nợ' : 'Có'} (${ghiNo ? 'công nợ' : 'tiền'})`}><AccountPicker readOnly={xem} batDau={[ghiNo ? (ban ? '131' : '331') : f.payment_method === 'cash' ? '111' : '112']} value={tkTT} onChange={(v) => dat({ payment_account: v || null })} /></Field>}
            </div>}
          phai={<>
            <Field label="Ngày hạch toán" required error={thu && !f.posting_date ? 'Chưa nhập ngày' : undefined}><DateInput readOnly={xem} loi={thu && !f.posting_date} value={f.posting_date} onChange={doiNgayHT} /></Field>
            <Field label="Ngày hóa đơn" required error={thu && !f.invoice_date ? 'Chưa nhập ngày' : undefined}><DateInput readOnly={xem} loi={thu && !f.invoice_date} value={f.invoice_date} onChange={(v) => dat({ invoice_date: v })} /></Field>
            <Field label="Số chứng từ"><Input readOnly={xem} placeholder="Tự cấp khi cất" value={f.doc_no} onChange={(e) => dat({ doc_no: e.target.value, auto_no: e.target.value.trim() === '' })} /></Field>
          </>} />

        {ungTruoc > 0 && truToiDa > 0 && (
          <section className="khoi flex flex-wrap items-center gap-x-4 gap-y-2 border-brand-200 bg-brand-50 px-4 py-2.5">
            <Checkbox checked={truUng} onChange={(v) => { setDaSua(true); setTruUng(v); setTienTru(null) }}>
              <span>{ban ? 'Khách đang ứng trước' : 'Đã ứng trước cho nhà cung cấp'} <b><Tien v={ungTruoc} /></b> đồng. Trừ vào hóa đơn này</span>
            </Checkbox>
            {truUng && <span className="flex items-center gap-2"><NumberInput aria-label="Số tiền ứng trước trừ vào hóa đơn" className="!w-36" value={tru} onChange={(v) => { setDaSua(true); setTienTru(v ?? 0) }} /><span className="text-mo">đồng (tối đa <Tien v={truToiDa} />)</span></span>}
          </section>)}

        <section className="khoi p-4">
          <BangNhap rows={rows} cot={cot} readOnly={xem} onThem={themDong}
            onXoa={(k) => { setDaSua(true); setRows((ds) => { const c = ds.filter((d) => d.khoa !== k); return c.length ? c : [dongMoi(ds, ganDay, tkMacDinh)] }) }}
            onXoaHet={async () => {
              if (rows.every(dongTrong) || !(await hoiLai({ title: 'Xóa hết các dòng hàng?', message: 'Các dòng vừa nhập sẽ bị bỏ khỏi hóa đơn này.', ok: 'Xóa hết', nguyHiem: true }))) return
              setDaSua(true); setRows((ds) => [dongMoi(ds, ganDay, tkMacDinh)])
            }} />
          <dl className="mt-3 ml-auto grid w-full max-w-sm grid-cols-[1fr_auto] gap-x-8 gap-y-1.5">
            <dt className="text-mo">Cộng tiền hàng</dt><dd className="text-right"><Tien v={t.hang} /></dd>
            <dt className="text-mo">Cộng tiền thuế GTGT</dt><dd className="text-right"><Tien v={t.thue} /></dd>
            <dt className="border-t border-vien pt-1.5 font-semibold">Tổng tiền thanh toán</dt><dd className="border-t border-vien pt-1.5 text-right"><Tien v={t.tong} dam /></dd>
          </dl>
        </section>

        {xem && goc && ghiNo && <LichSuTT goc={goc} conLai={conLai} ban={ban} />}
      </div>
    </FullScreen>)
}

const moTaTrung = (x: TrungHoaDon) => `${x.doc_no} ngày ${fmtNgay(x.invoice_date)}${x.partner_name ? `, ${x.partner_name}` : ''}, ${fmtTien(x.total)} đồng`

/** Ô tiền sửa đè được: hiện nút nhỏ khi số đang dùng khác số phần mềm tính. */
function OSuaDe({ lech, tuTinh, xem, onVe, children }: { lech: boolean; tuTinh: number | null; xem: boolean; onVe: () => void; children: React.ReactNode }) {
  const chu = `Đã sửa tay. Số tự tính là ${fmtTien(tuTinh)}.`
  return (
    <span className="relative block">{children}
      {lech && (xem ? <span title={chu} className="absolute top-3 left-2 size-2 rounded-full bg-amber-500"><span className="sr-only">{chu}</span></span>
        : <button type="button" tabIndex={-1} title={`${chu} Bấm để dùng lại số tự tính.`} aria-label={`${chu} Bấm để dùng lại số tự tính.`} onClick={onVe} className="absolute top-1.5 left-1 flex size-5 items-center justify-center rounded bg-amber-100 text-amber-800 hover:bg-amber-200"><RotateCcw size={12} /></button>)}
    </span>)
}

function BadgeTT({ goc, conLai, quaHan, ban }: { goc: Invoice; conLai: number; quaHan: number; ban: boolean }) {
  if (conLai <= 0) return <Badge mau="xanh">{ban ? 'Đã thu đủ tiền' : 'Đã trả đủ tiền'}</Badge>
  return <>{goc.paid > 0 && <Badge mau="vang">Thanh toán một phần</Badge>}{quaHan > 0 ? <Badge mau="do">Quá hạn {quaHan} ngày</Badge> : goc.paid === 0 && <Badge mau="xam">Chưa thanh toán</Badge>}</>
}

function LichSuTT({ goc, conLai, ban }: { goc: Invoice; conLai: number; ban: boolean }) {
  const nav = useNavigate()
  return (
    <section className="khoi p-4">
      <h2 className="mb-2 font-semibold">Lịch sử thanh toán</h2>
      {goc.payments.length === 0 ? <div className="text-mo">Chưa có khoản {ban ? 'thu' : 'trả'} nào cho hóa đơn này.</div> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[520px]">
          <thead><tr className="bg-[#f1f4f7] text-left text-xs text-[#465361]"><th className="px-2.5 py-2">Ngày</th><th className="px-2.5 py-2">Số chứng từ</th><th className="px-2.5 py-2">Nội dung</th><th className="px-2.5 py-2 text-right">Số tiền</th></tr></thead>
          <tbody>{goc.payments.map((p) => (
            <tr key={p.id} className="border-b border-[#edf0f3]">
              <td className="so px-2.5 py-2">{p.source_type === 'opening' ? '' : fmtNgay(p.posting_date)}</td>
              <td className="px-2.5 py-2">{p.source_type === 'voucher' ? <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => nav(duongDan.phieu(p.source_id))}>{p.doc_no}</button> : 'Ứng trước đầu kỳ'}</td>
              <td className="px-2.5 py-2">{p.reason === 'customer_advance' || p.reason === 'supplier_advance' || p.reason === 'opening' ? 'Đối trừ tiền ứng trước' : TEN_LY_DO[p.reason]}</td>
              <td className="px-2.5 py-2 text-right"><Tien v={p.amount} /></td>
            </tr>))}</tbody>
          <tfoot><tr className="font-semibold"><td colSpan={3} className="px-2.5 pt-2">{ban ? 'Đã thu' : 'Đã trả'}</td><td className="px-2.5 pt-2 text-right"><Tien v={goc.paid} /></td></tr>
            <tr className="font-semibold"><td colSpan={3} className="px-2.5 pt-1">Còn lại</td><td className="px-2.5 pt-1 text-right"><Tien v={conLai} mau={conLai > 0 ? 'chi' : undefined} /></td></tr></tfoot>
        </table></div>)}
    </section>)
}
