import { clsx } from 'clsx'
import { ChevronLeft, ChevronRight, RefreshCw } from 'lucide-react'
import { useState } from 'react'
import { Badge, Button, IconButton, Modal, Select } from '@/components/ui'
import { DataTable } from '@/components/ui/bang'
import { useAuditLogs } from '@/lib/api'
import { fmtNgayGio, fmtTien } from '@/lib/format'
import type { AuditLog } from '@/lib/types'
import { TEN_LOAI, bangCon, soSanh, type CotCT } from './nhatKyMoTa'

const MOI_TRANG = 50
const THAO_TAC: Record<AuditLog['action'], { ten: string; mau: 'xanh' | 'lam' | 'do' | 'vang' }> = {
  insert: { ten: 'Thêm', mau: 'xanh' }, update: { ten: 'Sửa', mau: 'lam' }, delete: { ten: 'Xóa', mau: 'do' }, restore: { ten: 'Phục hồi', mau: 'vang' },
}

export function NhatKy() {
  const [trang, setTrang] = useState(0)
  const [loai, setLoai] = useState('')
  const [xem, setXem] = useState<AuditLog | null>(null)
  const { data, error, isLoading, isFetching, refetch } = useAuditLogs(trang, MOI_TRANG, loai)
  const tong = data?.total ?? 0, soTrang = Math.max(1, Math.ceil(tong / MOI_TRANG))
  return (
    <section className="khoi flex flex-1 flex-col lg:min-h-0">
      <div className="flex flex-wrap items-center gap-2 border-b border-vien px-3 py-2.5">
        <h2 className="sr-only">Nhật ký thao tác</h2>
        <Select aria-label="Lọc theo loại" className="w-60" value={loai} onChange={(v) => { setLoai(v); setTrang(0) }} options={[{ value: '', label: 'Tất cả thao tác' }, ...Object.entries(TEN_LOAI).map(([value, label]) => ({ value, label }))]} />
        <Button className="ml-auto" icon={<RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />} onClick={() => refetch()}>Tải lại</Button>
      </div>
      <DataTable<AuditLog> rows={data?.rows} rowKey={(x) => x.id} loading={isLoading} error={data ? undefined : error} onRetry={refetch} phanTrang={false} onXem={setXem}
        trong={{ title: 'Chưa có thao tác nào', hint: 'Mọi lần thêm, sửa, xóa dữ liệu sẽ được ghi lại ở đây.' }}
        cot={[
          { key: 'at', header: 'Thời gian', width: 145, render: (x) => <span className="so">{fmtNgayGio(x.at)}</span> },
          { key: 'ai', header: 'Người làm', width: 200, render: (x) => <span title={x.user_email}>{x.user_email || 'Hệ thống'}</span> },
          { key: 'tt', header: 'Thao tác', width: 95, render: (x) => <Badge mau={THAO_TAC[x.action].mau}>{THAO_TAC[x.action].ten}</Badge> },
          { key: 'loai', header: 'Loại', width: 185, render: (x) => TEN_LOAI[x.entity] ?? x.entity },
          { key: 'nd', header: 'Nội dung', render: (x) => <span title={x.label}>{x.label}</span> },
        ]} />
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-vien px-3 py-1.5 text-mo">
        <span>Tổng số: <b className="text-chu">{fmtTien(tong)}</b> thao tác</span>
        <span className="flex items-center gap-2">
          <span className="so">Trang {trang + 1}/{soTrang}</span>
          <IconButton nhan="Trang trước" disabled={trang === 0} onClick={() => setTrang(trang - 1)}><ChevronLeft size={16} /></IconButton>
          <IconButton nhan="Trang sau" disabled={trang >= soTrang - 1} onClick={() => setTrang(trang + 1)}><ChevronRight size={16} /></IconButton>
        </span>
      </div>
      {xem && <ChiTiet x={xem} onClose={() => setXem(null)} />}
    </section>)
}

type Obj = Record<string, unknown>
const O = 'border-b border-[#edf0f3] px-2.5 py-1.5 align-top'
const DAU = 'bg-[#f1f4f7] px-2.5 py-1.5 text-xs font-semibold text-[#465361]'

function ChiTiet({ x, onClose }: { x: AuditLog; onClose: () => void }) {
  const haiBen = !!x.before && !!x.after
  const truong = soSanh(x.before, x.after)
  const con = bangCon(x.entity).map((b) => {
    const doc = (g: Obj | null) => ((g?.[b.khoa] as Obj[] | undefined) ?? []).map((r) => b.cot.map((c) => c.doc(r)))
    const truoc = doc(x.before), sau = doc(x.after)
    return { ...b, truoc, sau, doi: JSON.stringify(truoc) !== JSON.stringify(sau) }
  }).filter((b) => b.doi)
  return (
    <Modal width={860} title={`${THAO_TAC[x.action].ten}: ${x.label || TEN_LOAI[x.entity] || ''}`} onClose={onClose} footer={<Button data-tu-dong onClick={onClose}>Đóng</Button>}>
      <p className="mb-3 text-mo">{TEN_LOAI[x.entity] ?? x.entity} · {fmtNgayGio(x.at)} · {x.user_email || 'Hệ thống'}</p>
      {truong.length === 0 && con.length === 0 && <p>Không có thông tin nào thay đổi.</p>}
      {truong.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0">
            <thead><tr><th className={clsx(DAU, 'w-44 text-left')}>Thông tin</th>{haiBen ? <><th className={clsx(DAU, 'text-left')}>Trước</th><th className={clsx(DAU, 'text-left')}>Sau</th></> : <th className={clsx(DAU, 'text-left')}>Giá trị</th>}</tr></thead>
            <tbody>{truong.map((d) => (
              <tr key={d.ten}><td className={clsx(O, 'text-mo')}>{d.ten}</td>
                {haiBen ? <><td className={clsx(O, 'break-words')}>{d.truoc || <i className="text-mo">(trống)</i>}</td><td className={clsx(O, 'font-medium break-words')}>{d.sau || <i className="font-normal text-mo">(trống)</i>}</td></> : <td className={clsx(O, 'break-words')}>{x.after ? d.sau : d.truoc}</td>}</tr>))}
            </tbody>
          </table>
        </div>)}
      {con.map((b) => (
        <div key={b.khoa} className="mt-4 space-y-2">
          {haiBen ? <><BangCon ten={`${b.ten} - trước`} cot={b.cot} dong={b.truoc} /><BangCon ten={`${b.ten} - sau`} cot={b.cot} dong={b.sau} /></> : <BangCon ten={b.ten} cot={b.cot} dong={x.after ? b.sau : b.truoc} />}
        </div>))}
    </Modal>)
}

function BangCon({ ten, cot, dong }: { ten: string; cot: CotCT[]; dong: string[][] }) {
  return (
    <div>
      <h3 className="mb-1 font-semibold">{ten}</h3>
      {dong.length === 0 ? <p className="text-mo">Không có dòng nào.</p> : (
        <div className="overflow-x-auto"><table className="w-full border-separate border-spacing-0">
          <thead><tr>{cot.map((c) => <th key={c.ten} className={clsx(DAU, 'whitespace-nowrap', c.phai ? 'text-right' : 'text-left')}>{c.ten}</th>)}</tr></thead>
          <tbody>{dong.map((d, i) => <tr key={i}>{d.map((o, j) => <td key={j} className={clsx(O, cot[j].phai && 'so text-right whitespace-nowrap')}>{o}</td>)}</tr>)}</tbody>
        </table></div>)}
    </div>)
}
