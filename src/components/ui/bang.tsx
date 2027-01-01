import { clsx } from 'clsx'
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Eye, MoreHorizontal } from 'lucide-react'
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ghiThuTu } from '@/lib/chuyenChungTu'
import { Checkbox, DangTai, IconButton, Menu, Select, TrangThaiLoi, TrangThaiTrong, type MucMenu } from './index'

export interface Cot<T> {
  key: string
  header: ReactNode
  render: (r: T) => ReactNode
  width?: number            // px; cột không có width sẽ co giãn
  toiThieu?: number         // px; độ rộng nhỏ nhất của cột co giãn, mặc định 170
  align?: 'left' | 'right' | 'center'
  sort?: (r: T) => string | number | null   // có thì bấm tiêu đề để sắp xếp
  total?: ReactNode         // ô ở dòng Tổng cuối bảng
  catChu?: boolean          // cắt chữ dài bằng dấu …  (mặc định true)
}

// Màn rộng: nút thao tác nổi lên trên dòng khi rê chuột, không chiếm cột. Màn hẹp / cảm ứng: luôn hiện thành một cột.
const manRong = window.matchMedia('(min-width: 1024px) and (hover: hover)')
const useManRong = () => useSyncExternalStore((f) => { manRong.addEventListener('change', f); return () => manRong.removeEventListener('change', f) }, () => manRong.matches)

/**
 * Bảng danh sách: tiêu đề và dòng Tổng luôn dính trên/dưới, chọn dòng, rê chuột hiện Xem và menu ba chấm,
 * phân trang, đủ trạng thái đang tải / trống / lỗi. Bảng tự chiếm hết chiều cao còn lại của khung cha (flex-1).
 */
export function DataTable<T>({ rows, cot, rowKey, loading, error, onRetry, chon, onChon, onXem, menu, trong, tong, dauBang, lopDong, phanTrang = true, className, thuTu, chiTiet, dongHienTai }: {
  rows: T[] | undefined; cot: Cot<T>[]; rowKey: (r: T) => string
  loading?: boolean; error?: unknown; onRetry?: () => void
  chon?: Set<string>; onChon?: (s: Set<string>) => void
  onXem?: (r: T) => void; menu?: (r: T) => MucMenu[]
  trong: { title: string; hint?: ReactNode; action?: ReactNode }
  tong?: boolean                // hiện dòng Tổng
  dauBang?: ReactNode           // dòng <tr> chèn đầu bảng, vd "Số dư đầu kỳ" (chỉ hiện ở trang 1)
  lopDong?: (r: T) => string | undefined
  phanTrang?: boolean; className?: string
  thuTu?: { nguon: string; duongDan: (r: T) => string }   // cho nút chứng từ trước / sau trong màn chứng từ
  chiTiet?: (r: T) => ReactNode                           // khung xem nhanh dòng đang chọn, nằm dưới bảng
  dongHienTai?: { current: T | null }                     // trả ra dòng đang chọn để dùng cho phím tắt
}) {
  const [trang, setTrang] = useState(0)
  const [moiTrang, setMoiTrang] = useState(() => Number(localStorage.getItem('so-dong-trang')) || 50)
  const [sx, setSx] = useState<{ key: string; giam: boolean } | null>(null)
  const ds = useMemo(() => {
    const c = sx && cot.find((x) => x.key === sx.key)
    if (!rows || !c?.sort) return rows ?? []
    const f = c.sort
    return [...rows].sort((a, b) => {
      const x = f(a), y = f(b)
      if (x === y) return 0
      if (x === null) return 1
      if (y === null) return -1
      return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'vi', { numeric: true })) * (sx!.giam ? -1 : 1)
    })
  }, [rows, sx]) // eslint-disable-line
  const soTrang = phanTrang ? Math.max(1, Math.ceil(ds.length / moiTrang)) : 1
  useEffect(() => { if (trang > soTrang - 1) setTrang(soTrang - 1) }, [trang, soTrang])
  const hien = phanTrang ? ds.slice(trang * moiTrang, (trang + 1) * moiTrang) : ds
  useEffect(() => { if (thuTu) ghiThuTu(thuTu.nguon, () => ds.map((r) => thuTu.duongDan(r))) })
  // Bấm vào dòng nào thì dòng đó là dòng hiện tại; chưa bấm thì là dòng đầu
  const [khoaHT, setKhoaHT] = useState<string | null>(null)
  const hienTai = chiTiet ? hien.find((r) => rowKey(r) === khoaHT) ?? hien[0] ?? null : null
  useEffect(() => { if (dongHienTai) dongHienTai.current = hienTai })
  const coThaoTac = !!(onXem || menu)
  const noi = useManRong(), rongThaoTac = noi ? 1 : onXem && menu ? 96 : 60
  const canh = (a?: string) => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left')
  const chonHet = chon && hien.length > 0 && hien.every((r) => chon.has(rowKey(r)))
  const soCot = cot.length + (chon ? 1 : 0) + (coThaoTac ? 1 : 0)
  const rongToiThieu = cot.reduce((s, c) => s + (c.width ?? c.toiThieu ?? 170), 0) + (chon ? 38 : 0) + (coThaoTac ? rongThaoTac : 0)

  return (
    <div className={clsx('flex min-h-0 flex-1 flex-col', className)}>
      <div className="min-h-40 flex-1 overflow-auto">
        {error ? <TrangThaiLoi error={error} onRetry={onRetry} /> : loading && !rows ? <DangTai /> : ds.length === 0 && !dauBang ? <TrangThaiTrong {...trong} /> : (
          <table className="w-full table-fixed border-separate border-spacing-0" style={{ minWidth: rongToiThieu }}>
            <colgroup>{chon && <col style={{ width: 38 }} />}{cot.map((c) => <col key={c.key} style={c.width ? { width: c.width } : undefined} />)}{coThaoTac && <col style={{ width: rongThaoTac }} />}</colgroup>
            <thead><tr>
              {chon && <th className="sticky top-0 z-20 border-b border-vien bg-[#f1f4f7] px-2.5"><Checkbox nhan="Chọn tất cả dòng trong trang" checked={!!chonHet} motPhan={hien.some((r) => chon.has(rowKey(r)))} onChange={(v) => { const s = new Set(chon); hien.forEach((r) => (v ? s.add(rowKey(r)) : s.delete(rowKey(r)))); onChon?.(s) }} /></th>}
              {cot.map((c) => (
                <th key={c.key} aria-sort={sx?.key === c.key ? (sx.giam ? 'descending' : 'ascending') : undefined} className={clsx('sticky top-0 z-20 border-b border-vien bg-[#f1f4f7] px-2.5 py-2 text-xs font-semibold text-[#465361]', canh(c.align))}>
                  {c.sort ? <button type="button" className={clsx('inline-flex max-w-full items-center gap-1 font-semibold hover:text-brand-700')} onClick={() => setSx((s) => (s?.key !== c.key ? { key: c.key, giam: false } : s.giam ? null : { key: c.key, giam: true }))}><span className={clsx('min-w-0 leading-tight', canh(c.align))}>{c.header}</span>{sx?.key === c.key && (sx.giam ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}</button> : c.header}
                </th>))}
              {coThaoTac && <th className="sticky top-0 right-0 z-20 border-b border-vien bg-[#f1f4f7]"><span className="sr-only">Thao tác</span></th>}
            </tr></thead>
            <tbody>
              {trang === 0 && dauBang}
              {ds.length === 0 && <tr><td colSpan={soCot}><TrangThaiTrong {...trong} /></td></tr>}
              {hien.map((r) => {
                const k = rowKey(r), dc = chon?.has(k), ht = hienTai === r, nen = dc || ht ? 'bg-brand-50' : 'bg-white group-hover:bg-[#f3f8f6]'
                return (
                  <tr key={k} aria-current={ht || undefined} className={clsx('group', ht && '[&>td:first-child]:shadow-[inset_3px_0_0_var(--color-brand-600)]', lopDong?.(r))} onClick={chiTiet && (() => setKhoaHT(k))} onDoubleClick={() => onXem?.(r)}>
                    {chon && <td className={clsx('border-b border-[#edf0f3] px-2.5', nen)}><Checkbox nhan="Chọn dòng" checked={!!dc} onChange={(v) => { const s = new Set(chon); if (v) s.add(k); else s.delete(k); onChon?.(s) }} /></td>}
                    {cot.map((c) => <td key={c.key} className={clsx('h-9 border-b border-[#edf0f3] px-2.5 py-1', canh(c.align), c.align === 'right' && 'so', c.catChu !== false && 'truncate', nen)}>{c.render(r)}</td>)}
                    {coThaoTac && (
                      <td className={clsx('sticky right-0 z-10 border-b border-[#edf0f3] p-0', !noi && nen)}>
                        <span className={clsx('flex items-center justify-end px-1', noi && 'absolute top-0 right-0 h-full rounded-l bg-[#f3f8f6] pl-2 opacity-0 shadow-[-6px_0_8px_-4px_rgb(0_0_0/0.12)] group-hover:opacity-100 focus-within:opacity-100 has-[[aria-expanded=true]]:opacity-100')}>
                          {onXem && <button type="button" onClick={() => onXem(r)} className="flex h-7 items-center gap-1 rounded px-1.5 font-medium text-brand-700 hover:bg-brand-100"><Eye size={14} />Xem</button>}
                          {menu && <Menu items={menu(r)} trigger={({ ref, onClick, open }) => <IconButton ref={ref} nhan="Thao tác khác" aria-expanded={open} className="!size-7" onClick={onClick}><MoreHorizontal size={16} /></IconButton>} />}
                        </span>
                      </td>)}
                  </tr>)
              })}
            </tbody>
            {tong && ds.length > 0 && (
              <tfoot><tr>
                {chon && <td className="sticky bottom-0 z-10 border-t border-vien bg-[#f1f4f7]" />}
                {cot.map((c, i) => <td key={c.key} className={clsx('so sticky bottom-0 z-10 truncate border-t border-vien bg-[#f1f4f7] px-2.5 py-2 font-semibold', canh(c.align))}>{c.total ?? (i === 0 ? 'Tổng' : null)}</td>)}
                {coThaoTac && <td className="sticky right-0 bottom-0 z-10 border-t border-vien bg-[#f1f4f7]" />}
              </tr></tfoot>)}
          </table>)}
      </div>
      {phanTrang && !error && !!rows && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-vien px-3 py-1.5 text-mo">
          <span>Tổng số: <b className="text-chu">{ds.length}</b> dòng{chon && chon.size > 0 && <> · đang chọn <b className="text-chu">{chon.size}</b></>}</span>
          <span className="flex items-center gap-2">
            <Select aria-label="Số dòng mỗi trang" className="w-[136px]" value={String(moiTrang)} onChange={(v) => { localStorage.setItem('so-dong-trang', v); setMoiTrang(Number(v)); setTrang(0) }} options={['20', '50', '100', '200'].map((v) => ({ value: v, label: `${v} dòng/trang` }))} />
            <span className="so">{ds.length ? trang * moiTrang + 1 : 0}–{Math.min(ds.length, (trang + 1) * moiTrang)}</span>
            <IconButton nhan="Trang trước" disabled={trang === 0} onClick={() => setTrang(trang - 1)}><ChevronLeft size={16} /></IconButton>
            <IconButton nhan="Trang sau" disabled={trang >= soTrang - 1} onClick={() => setTrang(trang + 1)}><ChevronRight size={16} /></IconButton>
          </span>
        </div>)}
      {hienTai && chiTiet?.(hienTai)}
    </div>
  )
}
