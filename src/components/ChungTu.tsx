import { clsx } from 'clsx'
import { Pencil, Plus, Trash2, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { fmtTien } from '@/lib/format'
import { Button, IconButton, NutTach, Switch, tenToHop } from './ui'

/** Khối thông tin trên của chứng từ: trái = đối tượng, phải = ngày và số chứng từ, góc phải = tổng tiền cỡ lớn. */
export function KhungTren({ trai, phai, tong, duoiTong, nhanTong = 'Tổng tiền thanh toán' }: { trai: ReactNode; phai: ReactNode; tong: number; duoiTong?: ReactNode; nhanTong?: string }) {
  return (
    <section className="khoi grid gap-x-6 gap-y-4 p-4 lg:grid-cols-[minmax(0,1fr)_200px_minmax(190px,auto)]">
      <div className="order-2 min-w-0 lg:order-1">{trai}</div>
      <div className="order-3 grid grid-cols-2 gap-3 lg:order-2 lg:grid-cols-1 lg:content-start lg:border-l lg:border-vien lg:pl-6">{phai}</div>
      <div className="order-1 text-right lg:order-3">
        <div className="text-xs text-mo">{nhanTong}</div>
        <div className={clsx('so text-[30px] leading-9 font-bold', tong < 0 ? 'text-am' : 'text-chu')}>{fmtTien(tong)}</div>
        {duoiTong}
      </div>
    </section>)
}

export interface CotNhap<T> { key: string; header: ReactNode; width?: number; align?: 'left' | 'right' | 'center'; render: (r: T, i: number) => ReactNode; total?: ReactNode; an?: boolean }

/**
 * Bảng nhập trực tiếp trên dòng. Ô nhập bên trong dùng thuộc tính "luoi" (Input, NumberInput, ComboBox...) để hòa vào bảng.
 * Enter ở ô cuối cùng tự thêm dòng nhờ thuộc tính data-luoi (xem enterSangO và themDong của FullScreen). Ctrl+Delete xóa dòng đang đứng.
 */
export function BangNhap<T extends { khoa: string }>({ rows, cot, onThem, onXoa, onXoaHet, readOnly, duoi }: {
  rows: T[]; cot: CotNhap<T>[]; onThem?: () => void; onXoa?: (khoa: string) => void; onXoaHet?: () => void; readOnly?: boolean; duoi?: ReactNode
}) {
  const ds = cot.filter((c) => !c.an), sua = !readOnly
  const canh = (a?: string) => (a === 'right' ? 'text-right' : a === 'center' ? 'text-center' : 'text-left')
  const o = 'border-r border-b border-[#e6eaee]'
  const xoaMoi = useRef(onXoa); xoaMoi.current = onXoa
  const phimXoa = (e: React.KeyboardEvent<HTMLElement>) => {
    if (!sua || tenToHop(e.nativeEvent) !== 'ctrl+delete' || e.repeat) return
    const tr = (e.target as HTMLElement).closest('tr'), than = tr?.parentElement, cot = (e.target as HTMLElement).closest('td')?.cellIndex ?? 1
    const i = than ? Array.prototype.indexOf.call(than.children, tr) as number : -1
    if (!than || !rows[i]) return
    e.preventDefault()
    ;(e.target as HTMLElement).blur() // ghi nhận ô đang gõ trước khi xóa
    setTimeout(() => {
      flushSync(() => xoaMoi.current?.(rows[i].khoa))
      ;(than.children[Math.min(i, than.children.length - 1)] as HTMLTableRowElement | undefined)?.cells[cot]?.querySelector('input')?.focus()
    }, 0)
  }
  return (
    <div>
      <div className="overflow-x-auto" data-luoi="" onKeyDown={phimXoa}>
        <table className="w-full table-fixed border-separate border-spacing-0 border-t border-l border-[#e6eaee]" style={{ minWidth: ds.reduce((s, c) => s + (c.width ?? 220), 40 + (sua ? 40 : 0)) }}>
          <colgroup><col style={{ width: 40 }} />{ds.map((c) => <col key={c.key} style={c.width ? { width: c.width } : undefined} />)}{sua && <col style={{ width: 40 }} />}</colgroup>
          <thead><tr className="text-xs text-[#465361]"><th className={clsx(o, 'bg-[#f1f4f7] py-2')}>#</th>{ds.map((c) => <th key={c.key} className={clsx(o, 'bg-[#f1f4f7] px-2 py-2 font-semibold', canh(c.align))}>{c.header}</th>)}{sua && <th className={clsx(o, 'bg-[#f1f4f7]')}><span className="sr-only">Xóa</span></th>}</tr></thead>
          <tbody>{rows.map((r, i) => (
            <tr key={r.khoa} className="group">
              <td className={clsx(o, 'text-center text-mo')}>{i + 1}</td>
              {ds.map((c) => <td key={c.key} className={clsx(o, 'p-0', canh(c.align))}>{c.render(r, i)}</td>)}
              {sua && <td className={clsx(o, 'text-center')}><IconButton nhan={`Xóa dòng ${i + 1} (Ctrl + Delete)`} tabIndex={-1} className="!size-7 hover:!text-am" onClick={() => onXoa?.(r.khoa)}><Trash2 size={15} /></IconButton></td>}
            </tr>))}</tbody>
          <tfoot><tr className="font-semibold"><td className={clsx(o, 'bg-[#f7f9fa]')} />{ds.map((c, i) => <td key={c.key} className={clsx(o, 'so h-9 bg-[#f7f9fa] px-2', canh(c.align))}>{c.total ?? (i === 0 ? 'Tổng' : null)}</td>)}{sua && <td className={clsx(o, 'bg-[#f7f9fa]')} />}</tr></tfoot>
        </table>
      </div>
      {(sua || duoi) && <div className="mt-2.5 flex flex-wrap items-center gap-2">{sua && onThem && <Button title="Ctrl + Insert" icon={<Plus size={15} />} onClick={onThem}>Thêm dòng</Button>}{sua && onXoaHet && <Button icon={<X size={15} />} onClick={onXoaHet}>Xóa hết dòng</Button>}{duoi}</div>}
    </div>)
}

/** Công tắc "Hiển thị tài khoản" nhớ lựa chọn cho mọi màn nhập. */
export function useHienTaiKhoan() {
  const [v, set] = useState(() => localStorage.getItem('hien-tai-khoan') === '1')
  return [v, (x: boolean) => { localStorage.setItem('hien-tai-khoan', x ? '1' : '0'); set(x) }] as const
}

/** Thanh dưới cố định của màn nhập chứng từ. */
export function ThanhCat({ hienTK, onHienTK, xem, dangChay, onHuy, onHoan, onCat, onCatThem, onCatDong, onSua, onThemMoi, them }: {
  hienTK: boolean; onHienTK: (v: boolean) => void; xem: boolean; dangChay: boolean
  onHuy: () => void; onHoan?: () => void; onCat: () => void; onCatThem: () => void; onCatDong: () => void; onSua?: () => void; onThemMoi: () => void; them?: ReactNode
}) {
  return (
    <>
      <Switch checked={hienTK} onChange={onHienTK}>Hiển thị tài khoản</Switch>
      <div className="ml-auto flex flex-wrap justify-end gap-2">
        {them}
        {xem ? <>
          <Button title="Esc" onClick={onHuy}>Đóng</Button>
          {onSua && <Button title="Ctrl + E" icon={<Pencil size={14} />} onClick={onSua}>Sửa</Button>}
          <Button kieu="chinh" title="Ctrl + 1" icon={<Plus size={15} />} onClick={onThemMoi}>Thêm</Button>
        </> : <>
          <Button title="Thoát ra, không cất (Esc)" onClick={onHuy}>Hủy</Button>
          {onHoan && <Button title="Bỏ phần đang sửa, xem lại bản đã cất (Ctrl + U)" onClick={onHoan}>Hoãn</Button>}
          <Button kieu="nhat" dangChay={dangChay} title="Cất, vẫn ở lại chứng từ (Ctrl + S)" onClick={onCat}>Cất</Button>
          <NutTach disabled={dangChay} title="Ctrl + Shift + S" onClick={onCatThem} nhanMui="Cách cất khác" width={220} items={[
            { label: 'Cất và Thêm', phim: 'Ctrl+Shift+S', onClick: onCatThem }, { label: 'Cất và Đóng', phim: 'Ctrl+Q', onClick: onCatDong },
          ]}>Cất và Thêm</NutTach>
        </>}
      </div>
    </>)
}
