import { useQuery } from '@tanstack/react-query'
import { CheckCircle2, Download, FileUp, FolderOpen, ShieldCheck, XCircle } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button, CanhBao, DangTai, Field, Input, Modal, TrangThaiLoi, toast } from '@/components/ui'
import { api, useGhi } from '@/lib/api'
import { taiBlob } from '@/lib/excel'
import { MUI_GIO, boDau, fmtNgayGio, fmtTien } from '@/lib/format'
import { goiMay, mayTinh, type TrangThaiMay } from '@/lib/supabase'
import type { BackupFile } from '@/lib/types'
import { Khoi } from './chung'

const KHOA_NHO = 'sao-luu-gan-nhat'

/** so-gon-saoluu-20260305-0915.json, theo giờ Việt Nam */
function tenFile(dau = 'so-gon-saoluu'): string {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: MUI_GIO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()).map((x) => [x.type, x.value]))
  return `${dau}-${p.year}${p.month}${p.day}-${p.hour}${p.minute}.json`
}
async function taiSaoLuu(dau?: string) {
  const f = await api.exportBackup()
  taiBlob(new Blob([JSON.stringify(f)], { type: 'application/json' }), tenFile(dau))
  localStorage.setItem(KHOA_NHO, new Date().toISOString())
}

/** Đọc và kiểm tra sơ bộ. Database còn kiểm tra kỹ lại lần nữa khi phục hồi. */
async function docFile(file: File): Promise<BackupFile> {
  let f: BackupFile
  try { f = JSON.parse(await file.text()) as BackupFile } catch { throw new Error('Không đọc được file này. Hãy chọn đúng file sao lưu có đuôi .json.') }
  if (f?.app !== 'so-gon' || typeof f.data !== 'object' || f.data === null) throw new Error('File này không phải file sao lưu của Sổ Gọn.')
  if (f.version !== 1) throw new Error('File sao lưu thuộc phiên bản khác, chưa hỗ trợ.')
  return f
}
const dem = (f: BackupFile, k: string) => (Array.isArray(f.data[k]) ? f.data[k].length : 0)

export function SaoLuu() {
  const oFile = useRef<HTMLInputElement>(null)
  const [ganNhat, setGanNhat] = useState(() => localStorage.getItem(KHOA_NHO))
  const [dangTai, setDangTai] = useState(false)
  const [file, setFile] = useState<{ ten: string; f: BackupFile } | null>(null)
  const soNgay = ganNhat ? Math.floor((Date.now() - new Date(ganNhat).getTime()) / 86_400_000) : null

  const tai = async () => {
    setDangTai(true)
    try { await taiSaoLuu(); setGanNhat(localStorage.getItem(KHOA_NHO)); toast.ok('Đã lưu file sao lưu vào thư mục Tải xuống (Downloads).') } catch (e) { toast.loi(e) } finally { setDangTai(false) }
  }
  const chonFile = async (x: File | undefined) => {
    if (!x) return
    try { setFile({ ten: x.name, f: await docFile(x) }) } catch (e) { toast.loi((e as Error).message) }
  }
  return (
    <>
      <Khoi title="Sao lưu" moTa="Tải toàn bộ dữ liệu về một file duy nhất: thiết lập, danh mục, chứng từ, hóa đơn, công nợ và nhật ký.">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Button kieu="chinh" icon={<Download size={15} />} dangChay={dangTai} onClick={tai}>Tải file sao lưu</Button>
            {!mayTinh && <span className={soNgay === null || soNgay >= 7 ? 'text-amber-700' : 'text-mo'}>{ganNhat ? `Lần tải gần nhất trên máy này: ${fmtNgayGio(ganNhat)}${soNgay! >= 7 ? ` (${soNgay} ngày trước, nên tải lại)` : ''}` : 'Chưa tải bản sao lưu nào trên máy này.'}</span>}
          </div>
          {mayTinh ? <TuDong /> : <CanhBao mau="lam">Nên chép file sao lưu sang USB hoặc Google Drive, vì hỏng máy là mất cả bản để trên máy. Bản cài trên máy tính còn tự sao lưu mỗi ngày vào thư mục <b>sao-luu</b>, phục hồi được bằng chính nút bên dưới.</CanhBao>}
        </div>
      </Khoi>

      <Khoi title="Phục hồi" moTa="Thay toàn bộ dữ liệu đang có bằng dữ liệu trong file sao lưu. Dùng khi chuyển sang máy mới hoặc cần quay về thời điểm cũ.">
        <input ref={oFile} type="file" accept=".json,application/json" className="hidden" aria-label="Chọn file sao lưu" onChange={(e) => { void chonFile(e.target.files?.[0]); e.target.value = '' }} />
        <Button icon={<FileUp size={15} />} onClick={() => oFile.current?.click()}>Chọn file sao lưu…</Button>
      </Khoi>

      <KiemTra />
      {file && <PhucHoi {...file} onClose={() => setFile(null)} onXong={() => setGanNhat(localStorage.getItem(KHOA_NHO))} />}
    </>)
}

/** Bản máy tính: phần mềm tự sao lưu, người dùng chỉ cần biết file nằm đâu và chép ra ngoài. */
function TuDong() {
  const { data: m } = useQuery({ queryKey: ['trang-thai-may'], queryFn: () => goiMay<TrangThaiMay>('trang-thai'), refetchInterval: 30_000 })
  const c = m?.saoLuuCuoi
  return (
    <CanhBao mau={c?.loi ? 'do' : 'lam'} action={<Button icon={<FolderOpen size={15} />} onClick={() => void goiMay('mo-thu-muc', {}).catch(toast.loi)}>Mở thư mục</Button>}>
      {c?.loi ? <>Tự sao lưu bị lỗi lúc {fmtNgayGio(c.luc)}: {c.loi}. Hãy bấm nút ở trên để tự lưu một bản.</> : <>Phần mềm <b>tự sao lưu</b> sau khi bạn nhập liệu và mỗi khi đóng, giữ 60 ngày gần nhất{c ? <>. Lần gần nhất: {fmtNgayGio(c.luc)}</> : null}.</>}
      <br />Thư mục: <span className="break-all">{c?.thuMuc ?? m?.thuMucSaoLuu}</span>
      <br />Nên thỉnh thoảng chép thư mục này sang USB hoặc Google Drive, vì hỏng máy là mất cả bản để trên máy.
    </CanhBao>)
}

function PhucHoi({ ten, f, onClose, onXong }: { ten: string; f: BackupFile; onClose: () => void; onXong: () => void }) {
  const [chu, setChu] = useState('')
  const [buoc, setBuoc] = useState<'' | 'sao-luu' | 'phuc-hoi'>('')
  const ghi = useGhi(api.importBackup)
  const dung = boDau(chu.trim().replace(/\s+/g, ' ')) === 'phuc hoi'
  const chay = async () => {
    if (!dung || buoc) return
    try {
      setBuoc('sao-luu')
      // Bản máy tính tự cất một bản vào thư mục sao lưu ngay trước khi phục hồi
      if (!mayTinh) { await taiSaoLuu('so-gon-truoc-phuc-hoi'); onXong() }
      setBuoc('phuc-hoi')
      const r = await ghi.mutateAsync(f)
      toast.ok(`Đã phục hồi ${r.vouchers} phiếu thu chi, ${r.invoices} hóa đơn, ${r.partners} đối tượng.`)
      onClose()
    } catch (e) { toast.loi(e); setBuoc('') }
  }
  const dong = () => { if (!buoc) onClose() }
  return (
    <Modal title="Phục hồi từ file sao lưu" width={520} onClose={dong} footer={<>
      {buoc && <span className="mr-auto self-center text-mo">{buoc === 'sao-luu' ? 'Đang lưu bản hiện tại…' : 'Đang phục hồi, đừng tắt máy…'}</span>}
      <Button disabled={!!buoc} onClick={dong}>Hủy</Button><Button kieu="nguy-hiem" disabled={!dung} dangChay={!!buoc} onClick={chay}>Phục hồi</Button></>}>
      <div className="space-y-4">
        <dl className="grid grid-cols-[130px_minmax(0,1fr)] gap-y-1.5 rounded-md bg-[#f6f8f9] p-3">
          {([['File', ten], ['Công ty', f.company_name], ['Sao lưu lúc', fmtNgayGio(f.exported_at)], ['Phiếu thu chi', fmtTien(dem(f, 'vouchers'))], ['Hóa đơn', fmtTien(dem(f, 'invoices'))], ['Đối tượng', fmtTien(dem(f, 'partners'))]] as const).map(([a, b]) => (
            <div key={a} className="contents"><dt className="text-mo">{a}</dt><dd className="font-medium break-words">{b}</dd></div>))}
        </dl>
        <CanhBao mau="do">Toàn bộ dữ liệu đang có sẽ bị thay thế. Phần mềm sẽ tự {mayTinh ? 'cất' : 'tải về'} một bản sao lưu dữ liệu hiện tại trước khi phục hồi.</CanhBao>
        <Field label="Gõ PHUC HOI để xác nhận"><Input data-tu-dong value={chu} disabled={!!buoc} onChange={(e) => setChu(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') void chay() }} /></Field>
      </div>
    </Modal>)
}

function KiemTra() {
  const [bat, setBat] = useState(false)
  const { data: k, error, isFetching, refetch } = useQuery({ queryKey: ['check-books'], queryFn: api.checkBooks, enabled: bat })
  const canBang = !!k && k.total_debit === k.total_credit && k.unbalanced === 0
  const khop = !!k && k.debt_mismatch === 0
  return (
    <Khoi title="Kiểm tra số liệu" moTa="Cộng lại toàn bộ sổ để chắc chắn tổng Nợ bằng tổng Có và công nợ khớp với từng hóa đơn." phai={<Button icon={<ShieldCheck size={15} />} dangChay={isFetching} onClick={() => { if (bat) void refetch(); else setBat(true) }}>{bat ? 'Kiểm tra lại' : 'Kiểm tra ngay'}</Button>}>
      {!bat ? <div className="text-mo">Nên kiểm tra trước khi khóa sổ và sau khi phục hồi dữ liệu.</div> : error && !k ? <TrangThaiLoi className="!py-4" error={error} onRetry={refetch} /> : !k ? <DangTai className="!py-4" text="Đang cộng sổ…" /> : (
        <div className="space-y-4">
          <div className={`flex items-start gap-2.5 rounded-md p-3 ${canBang && khop ? 'bg-brand-50 text-brand-800' : 'bg-red-50 text-red-900'}`}>
            {canBang && khop ? <CheckCircle2 size={19} className="shrink-0" /> : <XCircle size={19} className="shrink-0" />}
            <div className="font-medium">{canBang && khop ? 'Số liệu khớp. Không phát hiện sai lệch nào.' : !canBang ? 'Có chứng từ lệch Nợ và Có. Hãy tải file sao lưu và nhờ người cài đặt phần mềm kiểm tra.' : `Có ${k.debt_mismatch} đối tượng có công nợ không khớp với chi tiết hóa đơn. Hãy tải file sao lưu và nhờ người cài đặt phần mềm kiểm tra.`}</div>
          </div>
          <dl className="grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {([['Tổng phát sinh Nợ', k.total_debit], ['Tổng phát sinh Có', k.total_credit], ['Số chứng từ lệch', k.unbalanced], ['Phiếu thu chi', k.voucher_count], ['Hóa đơn', k.invoice_count], ['Đối tượng lệch công nợ', k.debt_mismatch]] as const).map(([a, b]) => (
              <div key={a} className="flex justify-between gap-3 border-b border-[#edf0f3] pb-1.5"><dt className="text-mo">{a}</dt><dd className="so font-semibold">{fmtTien(b)}</dd></div>))}
          </dl>
        </div>)}
    </Khoi>)
}
