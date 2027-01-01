import { Copy, Percent, Trash2, Wand2 } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AccountPicker, PartnerPicker } from '@/components/chon'
import { BangNhap, KhungTren, ThanhCat, useHienTaiKhoan, type CotNhap } from '@/components/ChungTu'
import { FullScreen, useDong } from '@/components/layout/FullScreen'
import { Button, CanhBao, DangTai, Field, Input, Select, TrangThaiLoi, TrangThaiTrong, hoiLai, toast } from '@/components/ui'
import { DateInput, NumberInput } from '@/components/ui/nhap'
import { api, useGhi, useOpenItems, usePartners, useSettings, useVoucher } from '@/lib/api'
import { boDua, chenDau, duaTruoc, nhanDua } from '@/lib/chuyenChungTu'
import { fmtNgay, fmtTien } from '@/lib/format'
import { benCuaLyDo, duongDan, hachToanPhieu, kenhCua, laThu, LY_DO_THEO_PHIEU, TEN_LY_DO, TEN_PHIEU, theoHoaDon } from '@/lib/nghiepvu'
import { cong, phanBo } from '@/lib/tien'
import type { LoaiKhoanNo, LoaiPhieu, LyDo, OpenItem, Voucher, VoucherInput } from '@/lib/types'
import { BangConNo, BangDaTra } from './BangHoaDon'
import { dauSo, dienDoiTuong, dongMoi, goiYMoTa, kiemTraPhieu, khoaNo, laChuyenTien, taoFormMoi, taoFormTuPhieu, type DongPhieu, type FormPhieu } from './trangThai'
import { hoiXoaPhieu } from './xoaPhieu'

const veTrang = (l: LoaiPhieu) => (kenhCua(l) === 'cash' ? '/tien-mat' : '/tien-gui')

/** Màn phiếu thu / chi: thêm mới, xem, sửa. Mỗi lần mở đường dẫn mới là một form mới tinh. */
export function VoucherForm() {
  return <MoPhieu key={useLocation().key} />
}

interface TiepTuc { lan: number; loai: LoaiPhieu; lyDo: LyDo; posting: string; doc: string }

function MoPhieu() {
  const { id = 'moi' } = useParams()
  const [q] = useSearchParams()
  const s = useSettings().data!
  const [tiep, setTiep] = useState<TiepTuc | null>(null)
  const [sua, setSua] = useState(q.get('sua') === '1')
  const laMoi = id === 'moi' || !!tiep
  const nguonId = tiep ? null : id === 'moi' ? q.get('sao-chep') : id
  const tai = useVoucher(nguonId)
  // Giữ bản tải đầu tiên: các lần làm mới sau không được ghi đè dữ liệu đang gõ
  const [vuaDua] = useState(() => (id === 'moi' ? undefined : nhanDua<Voucher>(id))) // vừa cất hoặc bấm trước / sau: có sẵn, khỏi chờ tải
  useEffect(boDua, [])
  const giu = useRef<Voucher | null>(vuaDua ?? null)
  if (tai.data && !giu.current) giu.current = tai.data
  const nguon = tiep ? null : giu.current

  if (nguonId && !nguon) {
    return (
      <KhungCho>
        {tai.error ? <TrangThaiLoi error={tai.error} onRetry={() => tai.refetch()} /> : tai.isPending ? <DangTai /> : <TrangThaiTrong title="Không tìm thấy chứng từ này" hint="Có thể chứng từ đã bị xóa." />}
      </KhungCho>)
  }
  const qLoai = q.get('loai') as LoaiPhieu
  const loai: LoaiPhieu = tiep?.loai ?? nguon?.doc_type ?? (qLoai in LY_DO_THEO_PHIEU ? qLoai : 'PT')
  const qLyDo = q.get('ly-do') as LyDo
  const lyDo = tiep?.lyDo ?? (LY_DO_THEO_PHIEU[loai].includes(qLyDo) ? qLyDo : LY_DO_THEO_PHIEU[loai][0])
  const daKhoa = !laMoi && !!s.lock_date && nguon!.posting_date <= s.lock_date
  const cheDo = laMoi ? 'moi' : sua && !daKhoa ? 'sua' : 'xem'
  const doiTuong = tiep || nguon ? null : q.get('doi-tuong')
  return (
    <Phieu key={cheDo + (tiep?.lan ?? 0)} cheDo={cheDo} loai={loai} nguon={laMoi ? null : nguon} daKhoa={daKhoa}
      khoiTao={() => (nguon ? taoFormTuPhieu(nguon, laMoi) : taoFormMoi(loai, lyDo, s, { doiTuong, posting: tiep?.posting, doc: tiep?.doc }))}
      doiTuong={doiTuong} hoaDon={tiep || nguon ? null : q.get('hoa-don')}
      onSua={() => setSua(true)} onHoan={() => setSua(false)} onTiep={(x) => setTiep({ ...x, lan: (tiep?.lan ?? 0) + 1 })} />)
}

function KhungCho({ children }: { children: ReactNode }) {
  const dong = useDong('/tien-mat')
  return <div className="flex h-full flex-col items-center justify-center gap-2">{children}<Button onClick={dong}>Quay lại</Button></div>
}

/** Cất xong thì ở lại chứng từ, mở phiếu mới, hay đóng về danh sách. */
type CachCat = 'o-lai' | 'them' | 'dong'

function Phieu({ cheDo, loai, nguon, daKhoa, khoiTao, doiTuong, hoaDon, onSua, onHoan, onTiep }: {
  cheDo: 'moi' | 'sua' | 'xem'; loai: LoaiPhieu; nguon: Voucher | null; daKhoa: boolean; khoiTao: () => FormPhieu
  doiTuong: string | null; hoaDon: string | null; onSua: () => void; onHoan: () => void; onTiep: (x: Omit<TiepTuc, 'lan'>) => void
}) {
  const nav = useNavigate(), loc = useLocation()
  const s = useSettings().data!
  const { data: doiTuongDs, error: loiDoiTuong } = usePartners()
  const [f, setF] = useState<FormPhieu>(khoiTao)
  const [daSua, setDaSua] = useState(false)
  const [thu, setThu] = useState(false) // đã bấm Cất ít nhất một lần -> tô đỏ ô sai
  const [hienTK, setHienTK] = useHienTaiKhoan()
  const choDi = useRef(false), dangLuu = useRef(false), dangGoTien = useRef(false)
  const dong = useDong(veTrang(loai))
  const ghi = useGhi(api.saveVoucher), xoa = useGhi(api.deleteVoucher)

  const xem = cheDo === 'xem', thuTien = laThu(loai)
  const ben = benCuaLyDo(f.lyDo), hd = theoHoaDon(f.lyDo), chuyen = laChuyenTien(f.lyDo)
  const no = useOpenItems(!xem && hd ? ben : null, f.partnerId, nguon?.id)
  const items = no.data?.items ?? []

  const dat = (p: Partial<FormPhieu>) => { setDaSua(true); setF((x) => ({ ...x, ...p })) }

  // ----- Điền sẵn khi mở phiếu mới (không tính là người dùng đã sửa) -----
  useEffect(() => {
    if (cheDo !== 'moi') return
    let con = true
    api.nextDocNo(loai).then((so) => { if (con) setF((x) => (x.autoNo ? { ...x, docNo: so } : x)) }).catch(() => { /* để trống, lúc cất sẽ tự cấp số */ })
    return () => { con = false }
  }, [cheDo, loai])
  const choDoiTuong = useRef(doiTuong), choHoaDon = useRef(hoaDon)
  useEffect(() => {
    if (!hoaDon || doiTuong) return
    let con = true
    api.getInvoice(hoaDon).then((i) => { if (con && i?.partner_id) { choDoiTuong.current = i.partner_id; setF((x) => (x.partnerId ? x : { ...x, partnerId: i.partner_id })) } }).catch(() => { /* người dùng tự chọn */ })
    return () => { con = false }
  }, [hoaDon, doiTuong])
  useEffect(() => {
    const p = choDoiTuong.current && doiTuongDs?.find((x) => x.id === choDoiTuong.current)
    if (!p) return
    choDoiTuong.current = null
    setF((x) => ({ ...x, ...dienDoiTuong(x, p) }))
  }, [doiTuongDs, f.partnerId])
  useEffect(() => {
    if (!choHoaDon.current || !no.data) return
    const it = no.data.items.find((x) => x.item_id === choHoaDon.current)
    choHoaDon.current = null
    if (it) setF((x) => ({ ...x, chia: { [khoaNo(it.item_type, it.item_id)]: it.remaining } }))
  }, [no.data])

  // ----- Số liệu suy ra -----
  const tongChia = cong(Object.values(f.chia))
  const tong = hd ? Math.max(f.soTienGo ?? 0, tongChia) : cong(f.lines.map((l) => l.amount))
  const du = hd ? tong - tongChia : 0
  const daTich = items.filter((i) => khoaNo(i.item_type, i.item_id) in f.chia)
  const goiY = goiYMoTa(f.lyDo, chuyen ? '' : f.partnerName, daTich.map((i) => i.invoice_no || i.doc_no))
  const moTa = f.moTa ?? goiY
  const dongCoDL = f.lines.filter((l) => l.amount || l.description.trim())
  const dongDung = dongCoDL.length ? dongCoDL : f.lines.slice(0, 1) // bỏ qua dòng trống thừa
  const loi = xem ? {} : kiemTraPhieu(f, s, { sua: cheDo === 'sua', tongChia, dongDung })
  const e = (k: string) => (thu ? loi[k] : undefined)

  // Trả tiền mặt cho hóa đơn mua từ ngưỡng trở lên: nhắc điều kiện khấu trừ thuế, không chặn
  const nguong = s.cash_vat_threshold
  const quaNguong = loai === 'PC' && nguong > 0
    ? f.lyDo === 'pay_invoice'
      ? (xem ? nguon!.allocations.filter((a) => a.target_type === 'invoice' && a.total >= nguong).map((a) => a.doc_no) : daTich.filter((i) => i.item_type === 'invoice' && i.total >= nguong).map((i) => i.doc_no))
      : !chuyen && tong >= nguong && f.lines.some((l) => l.no.startsWith('133')) ? ['khoản chi này'] : []
    : []

  // ----- Thao tác -----
  const doiLyDo = (lyDo: LyDo) => {
    if (lyDo === f.lyDo) return
    const { no: n, co } = hachToanPhieu(loai, lyDo, s)
    const tienDong = cong(f.lines.map((l) => l.amount))
    dat({
      lyDo, hdNo: n, hdCo: co, chia: {}, moTa: f.moTa === goiY ? null : f.moTa,
      // Từ thu/trả theo hóa đơn chuyển sang lý do khác: mang theo tổng tiền đang có
      lines: hd && tong > 0 && tienDong !== tong ? [dongMoi(n, co, { amount: tong })] : f.lines.map((l) => ({ ...l, no: n, co })),
      soTienGo: theoHoaDon(lyDo) ? (hd ? f.soTienGo : tienDong || null) : null,
    })
  }
  const suaDong = (khoa: string, p: Partial<DongPhieu>) => dat({ lines: f.lines.map((l) => (l.khoa === khoa ? { ...l, ...p } : l)) })
  const macDinh = () => hachToanPhieu(loai, f.lyDo, s)
  const themDong = () => { const m = macDinh(); dat({ lines: [...f.lines, dongMoi(m.no, m.co)] }) }
  const xoaDong = (khoa: string) => { const con = f.lines.filter((l) => l.khoa !== khoa), m = macDinh(); dat({ lines: con.length ? con : [dongMoi(m.no, m.co)] }) }

  const tich = (it: OpenItem, on: boolean) => {
    const k = khoaNo(it.item_type, it.item_id), chia = { ...f.chia }
    if (on) chia[k] = du > 0 ? Math.min(it.remaining, du) : it.remaining
    else delete chia[k]
    dat({ chia, soTienGo: f.soTienGo === null ? null : Math.max(f.soTienGo, cong(Object.values(chia))) })
  }
  const tichHet = (on: boolean) => {
    const chia = on ? Object.fromEntries(items.map((i) => [khoaNo(i.item_type, i.item_id), i.remaining])) : {}
    const t = cong(Object.values(chia))
    dat({ chia, soTienGo: on && f.soTienGo !== null && f.soTienGo > t ? f.soTienGo : null })
  }
  /** Rời ô số tiền của một hóa đơn: chặn ở số còn nợ, phần gõ dư chuyển thành ứng trước. Trả về false nếu vừa phải chỉnh lại. */
  const chotChia = () => {
    const chia: Record<string, number> = {}, vuot: string[] = []
    for (const [k, v] of Object.entries(f.chia)) {
      if (!v) continue
      const it = items.find((i) => khoaNo(i.item_type, i.item_id) === k)
      chia[k] = it ? Math.min(v, it.remaining) : v
      if (it && v > it.remaining) vuot.push(`${it.doc_no} chỉ còn nợ ${fmtTien(it.remaining)}`)
    }
    if (!vuot.length && Object.keys(chia).length === Object.keys(f.chia).length) return true
    setF((x) => ({ ...x, chia, soTienGo: vuot.length ? Math.max(x.soTienGo ?? 0, tongChia) : x.soTienGo }))
    if (vuot.length) toast.canhBao(`${vuot.join('; ')}. Phần dư được chuyển thành tiền ứng trước.`)
    return !vuot.length
  }
  /** Rời ô "Số tiền khách trả": chia lại vào các hóa đơn đã tích, chưa tích hóa đơn nào thì chia theo hạn thanh toán. */
  const chotSoTien = () => {
    if (!dangGoTien.current) return
    dangGoTien.current = false
    const v = f.soTienGo
    if (!v) { setF((x) => ({ ...x, soTienGo: null })); return }
    if (v === tongChia || !items.length) return
    let chia: Record<string, number>
    if (!daTich.length) chia = chiaVao(items, v)
    else if (v < tongChia) {
      const m = phanBo(v, daTich.map((i) => f.chia[khoaNo(i.item_type, i.item_id)] ?? 0)).chia
      chia = Object.fromEntries(daTich.map((i, n) => [khoaNo(i.item_type, i.item_id), m[n]] as const).filter(([, x]) => x > 0))
    } else {
      let them = v - tongChia
      chia = Object.fromEntries(daTich.map((i) => {
        const k = khoaNo(i.item_type, i.item_id), cu = f.chia[k] ?? 0, x = Math.min(them, Math.max(0, i.remaining - cu))
        them -= x
        return [k, cu + x]
      }))
    }
    setF((x) => ({ ...x, chia }))
  }
  const tuPhanBo = () => {
    if (!tong) { toast.tin(`Nhập số tiền ${thuTien ? 'khách trả' : 'trả'} trước, phần mềm sẽ tự chia vào các hóa đơn đến hạn trước.`); return }
    dat({ chia: chiaVao(items, tong), soTienGo: tong })
  }

  const luu = async (cach: CachCat) => {
    if (xem || dangLuu.current) return
    setThu(true)
    const ds = Object.entries(loi)
    if (ds.length) {
      if (ds.some(([k]) => k === 'taiKhoan' || k.startsWith('no:') || k.startsWith('co:'))) setHienTK(true)
      toast.loi(ds[0][1] + (ds.length > 1 ? `. Còn ${ds.length - 1} chỗ khác cần sửa (ô tô đỏ).` : '.'))
      return
    }
    if (hd && !no.data) { toast.loi('Đang tải danh sách hóa đơn còn nợ. Đợi một chút rồi cất lại.'); return }
    if (hd && !chotChia()) return
    const p: VoucherInput = {
      id: nguon?.id, doc_type: loai, doc_no: f.docNo.trim(), auto_no: f.autoNo, posting_date: f.posting, doc_date: f.doc, reason: f.lyDo,
      partner_id: chuyen ? null : f.partnerId, partner_name: chuyen ? '' : f.partnerName.trim(), person_name: f.personName.trim(), address: f.address.trim(), description: moTa.trim(),
      lines: hd ? [{ description: '', debit_account: f.hdNo, credit_account: f.hdCo, amount: tong }]
        : dongDung.map((l) => ({ description: l.description.trim(), debit_account: l.no, credit_account: l.co, amount: l.amount! })),
      allocations: hd ? Object.entries(f.chia).filter(([, v]) => v).map(([k, v]) => { const [t, tid] = k.split(':'); return { target_type: t as LoaiKhoanNo, target_id: tid, amount: v! } }) : [],
    }
    dangLuu.current = true
    try {
      const r = await ghi.mutateAsync(p)
      toast.ok(`Đã cất ${r.doc_no}.${r.advance ? ` Ghi ${fmtTien(r.advance)} đồng thành tiền ứng trước.` : ''}`)
      r.warnings.forEach((w) => toast.canhBao(w))
      choDi.current = true // giữ dangLuu = true để không cất trùng trong lúc chuyển màn
      if (cach === 'them') onTiep({ loai, lyDo: f.lyDo, posting: f.posting, doc: f.doc })
      else if (cach === 'dong') dong()
      else {
        const moi = await api.getVoucher(r.id).catch(() => null) // lỗi mạng thì màn xem tự tải lại
        if (moi) duaTruoc(r.id, moi)
        chenDau(veTrang(loai), duongDan.phieu(r.id))
        nav(duongDan.phieu(r.id), { replace: true })
      }
    } catch (err) { dangLuu.current = false; toast.loi(err) }
  }
  const xoaPhieu = async () => {
    if (dangLuu.current || !(await hoiXoaPhieu(nguon!))) return
    dangLuu.current = true
    try {
      const r = await xoa.mutateAsync(nguon!.id)
      toast.ok(`Đã xóa ${nguon!.doc_no}.`)
      r.warnings.forEach((w) => toast.canhBao(w))
      choDi.current = true
      dong()
    } catch (err) { dangLuu.current = false; toast.loi(err) }
  }

  const hoan = async () => {
    if (dangLuu.current) return
    if (daSua && !(await hoiLai({ title: 'Hoãn việc sửa?', message: 'Phần vừa sửa sẽ bị bỏ, phiếu trở lại như lần cất gần nhất.', ok: 'Hoãn, bỏ phần sửa', huy: 'Sửa tiếp', nguyHiem: true }))) return
    onHoan()
  }
  const thay = { replace: loc.key !== 'default' }
  const nhanBan = () => nav(duongDan.phieuMoi(loai, { saoChep: nguon!.id }), thay)
  const themMoi = () => nav(duongDan.phieuMoi(loai, { lyDo: f.lyDo }), thay)

  // ----- Giao diện -----
  const chonLyDo = (cls: string) => xem
    ? <span className={cls + ' truncate text-sm font-normal text-mo'}>{TEN_LY_DO[f.lyDo]}</span>
    : <Select<LyDo> aria-label="Lý do" className={cls + ' text-sm font-normal'} value={f.lyDo} onChange={doiLyDo} options={LY_DO_THEO_PHIEU[loai].map((r) => ({ value: r, label: TEN_LY_DO[r] }))} />
  const nhanNguoi = thuTien ? 'Người nộp' : 'Người nhận'
  const nhanDT = ben === 'receivable' ? 'Khách hàng' : ben === 'payable' ? 'Nhà cung cấp' : 'Đối tượng'
  const tenBen = ben === 'receivable' ? 'Khách hàng' : 'Nhà cung cấp'

  const cotDong: CotNhap<DongPhieu>[] = [
    { key: 'mota', header: 'Diễn giải', render: (l) => <Input luoi aria-label="Diễn giải dòng" readOnly={xem} value={xem ? l.description || moTa : l.description} placeholder={moTa} onChange={(ev) => suaDong(l.khoa, { description: ev.target.value })} /> },
    { key: 'no', header: 'TK Nợ', width: 110, an: !hienTK, render: (l) => <AccountPicker luoi aria-label="TK Nợ" readOnly={xem} loi={!!e(`no:${l.khoa}`)} batDau={dauSo(loai, f.lyDo, 'no')} value={l.no} onChange={(v) => suaDong(l.khoa, { no: v })} /> },
    { key: 'co', header: 'TK Có', width: 110, an: !hienTK, render: (l) => <AccountPicker luoi aria-label="TK Có" readOnly={xem} loi={!!e(`co:${l.khoa}`)} batDau={dauSo(loai, f.lyDo, 'co')} value={l.co} onChange={(v) => suaDong(l.khoa, { co: v })} /> },
    { key: 'tien', header: 'Số tiền', width: 170, align: 'right', total: fmtTien(tong), render: (l) => <NumberInput luoi aria-label="Số tiền" readOnly={xem} loi={!!e(`tien:${l.khoa}`)} value={l.amount} onChange={(v) => suaDong(l.khoa, { amount: v })} /> },
  ]

  return (
    <FullScreen laMoi={cheDo === 'moi'} veDau={veTrang(loai)} daSua={daSua && !xem} choDi={choDi} onSave={xem ? undefined : () => luu('o-lai')} onSaveNew={xem ? undefined : () => luu('them')} onSaveClose={xem ? undefined : () => luu('dong')}
      phim={xem ? { 'ctrl+1': themMoi, 'ctrl+e': daKhoa ? undefined : onSua, 'ctrl+d': daKhoa ? undefined : xoaPhieu, 'ctrl+shift+c': nhanBan } : cheDo === 'sua' ? { 'ctrl+u': hoan } : undefined}
      themDong={!xem && !hd ? themDong : undefined}
      title={<span className="flex items-center gap-3 py-1"><span className="truncate">{TEN_PHIEU[loai]} {f.docNo}</span>{chonLyDo('w-64 max-sm:hidden')}</span>}
      footer={<ThanhCat hienTK={hienTK} onHienTK={setHienTK} xem={xem} dangChay={ghi.isPending} onHuy={dong} onHoan={cheDo === 'sua' ? hoan : undefined} onCat={() => luu('o-lai')} onCatThem={() => luu('them')} onCatDong={() => luu('dong')} onSua={daKhoa ? undefined : onSua} onThemMoi={themMoi}
        them={xem && <>
          {!daKhoa && <Button icon={<Trash2 size={14} />} className="!text-am" title="Ctrl + D" dangChay={xoa.isPending} onClick={xoaPhieu}>Xóa</Button>}
          <Button icon={<Copy size={14} />} title="Ctrl + Shift + C" onClick={nhanBan}>Nhân bản</Button>
        </>} />}>
      <div className="mx-auto max-w-[1500px] space-y-3 p-3 sm:p-4">
        <div className="sm:hidden">{chonLyDo('block w-full')}</div>
        {daKhoa && <CanhBao mau="lam">Sổ đã khóa đến hết ngày {fmtNgay(s.lock_date)} nên chứng từ này chỉ xem được. Muốn sửa, vào Thiết lập → Khóa sổ để mở khóa trước.</CanhBao>}

        <KhungTren tong={tong} nhanTong={thuTien ? 'Tổng tiền thu' : 'Tổng tiền chi'} duoiTong={du > 0 && <div className="so mt-0.5 text-xs text-amber-700">gồm ứng trước {fmtTien(du)}</div>}
          trai={
            <div className="grid gap-x-4 gap-y-3 sm:grid-cols-12">
              {!chuyen && <>
                <Field label={nhanDT} required={!!ben} error={e('partner') ?? (loiDoiTuong && !doiTuongDs && !xem ? 'Chưa tải được danh sách đối tượng, hãy tải lại trang' : undefined)} className="sm:col-span-3">
                  {xem || !doiTuongDs ? <Input readOnly value={nguon?.partner_code ?? ''} />
                    : <PartnerPicker key={ben ?? 'chung'} themLoai={thuTien ? 'customer' : 'supplier'} value={f.partnerId} loai={ben === 'receivable' ? 'customer' : ben === 'payable' ? 'supplier' : undefined} loi={!!e('partner')} autoFocus={cheDo === 'moi' && !doiTuong && !hoaDon}
                        onChange={(p) => dat({ ...dienDoiTuong(f, p), ...(f.moTa === goiY ? { moTa: null } : {}) })} />}
                </Field>
                <Field label={`Tên ${nhanDT.toLowerCase()}`} className="sm:col-span-5"><Input readOnly={xem} value={f.partnerName} onChange={(ev) => dat({ partnerName: ev.target.value })} /></Field>
              </>}
              <Field label={nhanNguoi} className={chuyen ? 'sm:col-span-5' : 'sm:col-span-4'}><Input readOnly={xem} value={f.personName} onChange={(ev) => dat({ personName: ev.target.value })} /></Field>
              <Field label="Địa chỉ" className={chuyen ? 'sm:col-span-7' : 'sm:col-span-12'}><Input readOnly={xem} value={f.address} onChange={(ev) => dat({ address: ev.target.value })} /></Field>
              <Field label="Diễn giải" className="sm:col-span-12"><Input readOnly={xem} value={moTa} onChange={(ev) => dat({ moTa: ev.target.value })} /></Field>
            </div>}
          phai={<>
            <Field label="Ngày hạch toán" required error={loi.posting && (thu || f.posting) ? loi.posting : undefined}><DateInput readOnly={xem} loi={!!loi.posting && (thu || !!f.posting)} value={f.posting} onChange={(v) => dat({ posting: v, ...(f.doc === f.posting ? { doc: v } : {}) })} /></Field>
            <Field label="Ngày chứng từ" required error={e('doc')}><DateInput readOnly={xem} loi={!!e('doc')} value={f.doc} onChange={(v) => dat({ doc: v })} /></Field>
            <Field label="Số chứng từ" required error={e('docNo')}><Input readOnly={xem} loi={!!e('docNo')} value={f.docNo} placeholder="Tự cấp số" onChange={(ev) => dat({ docNo: ev.target.value, autoNo: cheDo === 'moi' && !ev.target.value.trim() })} /></Field>
          </>} />

        {quaNguong.length > 0 && <CanhBao>Bạn đang trả tiền mặt cho {quaNguong.join(', ')}, giá trị từ {fmtTien(nguong)} đồng trở lên. Trả bằng tiền mặt có thể không đủ điều kiện khấu trừ thuế GTGT đầu vào, nên cân nhắc trả qua ngân hàng (ủy nhiệm chi). Phiếu vẫn cất được bình thường.</CanhBao>}
        {chuyen && <CanhBao mau="lam">Chỉ cần một chứng từ này: phần mềm tự ghi vào cả sổ quỹ tiền mặt và sổ tiền gửi. Đừng nhập thêm phiếu ở bên còn lại.</CanhBao>}
        {cheDo === 'sua' && !hd && nguon!.allocations.length > 0 && <CanhBao mau="lam">Phiếu này đã đối trừ {fmtTien(cong(nguon!.allocations.map((a) => a.amount)))} đồng vào {nguon!.allocations.map((a) => a.doc_no).join(', ')}. Số tiền của phiếu không được nhỏ hơn số đã đối trừ.</CanhBao>}

        {hd && (
          <section className="khoi space-y-3 p-4">
            {xem ? (
              <><h2 className="font-semibold">Hóa đơn được thanh toán</h2><BangDaTra ds={nguon!.allocations} thu={thuTien} />{du > 0 && <PhanDu du={du} />}</>
            ) : !f.partnerId ? <TrangThaiTrong title={`Chọn ${tenBen.toLowerCase()} để hiện các hóa đơn còn nợ`} hint="Gõ mã, tên hoặc mã số thuế ở ô phía trên." />
              : no.error && !no.data ? <TrangThaiLoi error={no.error} onRetry={() => no.refetch()} />
              : !no.data ? <DangTai text="Đang tải hóa đơn còn nợ…" />
              : items.length === 0 ? (
                <TrangThaiTrong title={`${f.partnerName || tenBen} không còn hóa đơn nào chưa thanh toán`} hint={thuTien ? 'Nếu khách trả trước cho hóa đơn sau này, hãy ghi thành tiền ứng trước.' : 'Nếu bạn trả trước cho hóa đơn sau này, hãy ghi thành tiền ứng trước.'}
                  action={<Button kieu="nhat" onClick={() => doiLyDo(thuTien ? 'customer_advance' : 'supplier_advance')}>Chuyển sang: {TEN_LY_DO[thuTien ? 'customer_advance' : 'supplier_advance']}</Button>} />)
              : (
                <>
                  <div className="flex flex-wrap items-end gap-3">
                    <Field label={thuTien ? 'Số tiền khách trả' : 'Số tiền trả'} className="w-48">
                      <NumberInput value={tong || null} placeholder="0" className="!h-9 text-base font-semibold" onChange={(v) => { dangGoTien.current = true; dat({ soTienGo: v }) }} onBlur={chotSoTien} />
                    </Field>
                    <Button className="!h-9" icon={<Wand2 size={15} />} title="Chia số tiền vào các hóa đơn, hóa đơn đến hạn trước được trả trước" onClick={tuPhanBo}>Tự phân bổ</Button>
                    <span className="pb-2 text-mo">Tổng còn nợ: <b className="so text-chu">{fmtTien(cong(items.map((i) => i.remaining)))}</b></span>
                  </div>
                  {no.data.advance > 0 && <CanhBao mau="lam" action={<Button kieu="chu" className="!h-5" onClick={() => nav(duongDan.congNo(ben!, f.partnerId!))}>Mở Công nợ</Button>}>{tenBen} này đang có {fmtTien(no.data.advance)} đồng tiền ứng trước chưa trừ. Bạn có thể đối trừ vào hóa đơn ở màn Công nợ.</CanhBao>}
                  <BangConNo items={items} chia={f.chia} thu={thuTien} loi={!!e('hoaDon')} onTich={tich} onTichHet={tichHet} onChot={chotChia}
                    onSoTien={(it, v) => dat({ chia: { ...f.chia, [khoaNo(it.item_type, it.item_id)]: v } })} />
                  {e('hoaDon') && <div className="text-am">{e('hoaDon')}. Nếu chưa có hóa đơn, đổi lý do sang "{TEN_LY_DO[thuTien ? 'customer_advance' : 'supplier_advance']}".</div>}
                  {du > 0 && <PhanDu du={du} onBo={tongChia > 0 ? () => dat({ soTienGo: null }) : undefined} />}
                </>)}
            {hienTK && (xem || f.partnerId) && (
              <div className="flex flex-wrap items-start gap-3 border-t border-vien pt-3">
                <Field label="TK Nợ" className="w-32" error={thu && !f.hdNo ? 'Chưa chọn' : undefined}><AccountPicker aria-label="TK Nợ" readOnly={xem} loi={thu && !f.hdNo} batDau={dauSo(loai, f.lyDo, 'no')} value={f.hdNo} onChange={(v) => dat({ hdNo: v })} /></Field>
                <Field label="TK Có" className="w-32" error={thu && !f.hdCo ? 'Chưa chọn' : undefined}><AccountPicker aria-label="TK Có" readOnly={xem} loi={thu && !f.hdCo} batDau={dauSo(loai, f.lyDo, 'co')} value={f.hdCo} onChange={(v) => dat({ hdCo: v })} /></Field>
                <Field label="Số tiền" className="w-40"><Input readOnly tabIndex={-1} className="so text-right" value={fmtTien(tong)} /></Field>
              </div>)}
          </section>)}

        {!hd && (
          <section className="khoi space-y-3 p-4">
            <div className="flex flex-wrap items-baseline gap-x-3"><h2 className="font-semibold">Chi tiết</h2>
              {!xem && f.lyDo === 'expense' && <span className="text-xs text-mo">Có hóa đơn GTGT thì tách hai dòng: tiền hàng và tiền thuế (TK {s.acc_vat_in}).</span>}</div>
            <BangNhap rows={f.lines} cot={cotDong} readOnly={xem} onThem={themDong} onXoa={xoaDong} onXoaHet={f.lines.length > 1 ? () => { const m = macDinh(); dat({ lines: [dongMoi(m.no, m.co)] }) } : undefined}
              duoi={!xem && f.lyDo === 'expense' && <Button icon={<Percent size={14} />} onClick={() => { setHienTK(true); dat({ lines: [...f.lines, dongMoi(s.acc_vat_in, macDinh().co, { description: 'Thuế GTGT được khấu trừ' })] }) }}>Thêm dòng thuế GTGT</Button>} />
          </section>)}

        {xem && !hd && nguon!.allocations.length > 0 && <section className="khoi space-y-3 p-4"><h2 className="font-semibold">Đã đối trừ vào</h2><BangDaTra ds={nguon!.allocations} thu={thuTien} /></section>}
      </div>
    </FullScreen>)
}

/** Chia số tiền vào danh sách khoản nợ theo đúng thứ tự (đến hạn trước đứng trước). */
function chiaVao(items: OpenItem[], v: number): Record<string, number> {
  const { chia } = phanBo(v, items.map((i) => i.remaining))
  return Object.fromEntries(items.map((i, n) => [khoaNo(i.item_type, i.item_id), chia[n]] as const).filter(([, x]) => x > 0))
}

function PhanDu({ du, onBo }: { du: number; onBo?: () => void }) {
  return <CanhBao action={onBo && <Button kieu="chu" className="!h-5" onClick={onBo}>Bỏ phần dư</Button>}>Dư <b className="so">{fmtTien(du)}</b> đồng → ghi thành tiền ứng trước, sẽ trừ vào hóa đơn sau.</CanhBao>
}
