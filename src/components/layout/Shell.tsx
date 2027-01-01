import { clsx } from 'clsx'
import {
  ArrowDownToLine, ArrowUpFromLine, Building2, ChevronDown, FileInput, FileOutput, HandCoins, KeyRound, Keyboard, Landmark, LayoutDashboard, LogOut, Menu as IconMenu, PanelLeftClose, PanelLeftOpen,
  Plus, Receipt, Search, Settings as IconSettings, ShoppingCart, UserPlus, Users, Wallet, X,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api, useSettings } from '@/lib/api'
import { fmtNgay, fmtTien } from '@/lib/format'
import { duongDan, TEN_PHIEU } from '@/lib/nghiepvu'
import { supabase } from '@/lib/supabase'
import type { LoaiPhieu, SearchHit } from '@/lib/types'
import { DangTai, IconButton, Menu, Popover, hoiLai, moBangPhim, toast } from '../ui'
import { PartnerModal } from '../PartnerModal'

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#fff" fillOpacity=".16" /><path d="M9 7.5h11.5A2.5 2.5 0 0 1 23 10v14.5H11.5A2.5 2.5 0 0 1 9 22z" fill="#fff" />
      <path d="M12.5 12h7M12.5 15.5h7" stroke="#0b7f57" strokeWidth="1.8" strokeLinecap="round" /><path d="m12.5 20 2 2 4.5-4" stroke="#f5a524" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>)
}

const MUC = [
  { to: '/', ten: 'Tổng quan', icon: LayoutDashboard }, { to: '/tien-mat', ten: 'Tiền mặt', icon: Wallet }, { to: '/tien-gui', ten: 'Tiền gửi', icon: Landmark },
  { to: '/mua-hang', ten: 'Mua hàng', icon: ShoppingCart }, { to: '/ban-hang', ten: 'Bán hàng', icon: Receipt }, { to: '/cong-no', ten: 'Công nợ', icon: HandCoins },
  { to: '/danh-muc', ten: 'Danh mục', icon: Users }, { to: '/thiet-lap', ten: 'Thiết lập', icon: IconSettings },
]

function TimKiem() {
  const nav = useNavigate()
  const khung = useRef<HTMLDivElement>(null)
  const [q, setQ] = useState('')
  const [kq, setKq] = useState<SearchHit[] | null>(null)
  const [mo, setMo] = useState(false)
  const [vt, setVt] = useState(0)
  const [loi, setLoi] = useState(false)
  useEffect(() => {
    if (q.trim().length < 2) { setKq(null); return }
    let con = true
    const t = setTimeout(() => api.search(q).then((r) => { if (con) { setKq(r); setVt(0); setLoi(false) } }).catch(() => { if (con) { setKq([]); setLoi(true) } }), 220)
    return () => { con = false; clearTimeout(t) }
  }, [q])
  const di = (h: SearchHit) => {
    setMo(false); setQ('')
    nav(h.kind === 'invoice' ? duongDan.hoaDon(h.id) : h.kind === 'voucher' ? duongDan.phieu(h.id) : duongDan.congNo(h.doc_type === 'supplier' ? 'payable' : 'receivable', h.id))
  }
  return (
    <div ref={khung} className="relative min-w-0 flex-1 sm:max-w-md">
      <Search size={15} className="pointer-events-none absolute top-2 left-2.5 text-white/75" />
      <input aria-label="Tìm chứng từ, hóa đơn, đối tượng" placeholder="Tìm số chứng từ, số hóa đơn, khách hàng…" value={q} onFocus={() => setMo(true)} onChange={(e) => { setQ(e.target.value); setMo(true) }}
        onKeyDown={(e) => { if (!kq?.length) return; if (e.key === 'ArrowDown') { e.preventDefault(); setVt((i) => Math.min(kq.length - 1, i + 1)) } if (e.key === 'ArrowUp') { e.preventDefault(); setVt((i) => Math.max(0, i - 1)) } if (e.key === 'Enter') di(kq[vt]) }}
        className="h-8 w-full rounded bg-white/15 pr-2 pl-8 text-white placeholder:text-white/70 focus:bg-white focus:text-chu focus:placeholder:text-mo" />
      {mo && kq && (
        <Popover anchor={khung} width="anchor" onClose={() => setMo(false)} className="py-1">
          {kq.length === 0 && <div className="px-3 py-3 text-mo">{loi ? 'Không tìm được lúc này, hãy thử lại.' : `Không có kết quả cho "${q}".`}</div>}
          {kq.map((h, i) => (
            <button key={h.kind + h.id} type="button" onMouseEnter={() => setVt(i)} onClick={() => di(h)} className={clsx('flex w-full items-center gap-3 px-3 py-1.5 text-left', i === vt && 'bg-brand-50')}>
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{h.title || h.doc_no}</span><span className="block truncate text-xs text-mo">{h.kind === 'partner' ? `${h.doc_type === 'customer' ? 'Khách hàng' : 'Nhà cung cấp'} · ${h.doc_no}${h.sub ? ' · MST ' + h.sub : ''}` : `${TEN_PHIEU[h.doc_type as LoaiPhieu]} ${h.doc_no} · ${fmtNgay(h.ngay)}${h.sub ? ' · ' + h.sub : ''}`}</span></span>
              {h.amount !== null && <span className="so font-medium">{fmtTien(h.amount)}</span>}
            </button>))}
        </Popover>)}
    </div>)
}

export function Shell({ email }: { email: string }) {
  const nav = useNavigate(), loc = useLocation()
  const { data: s } = useSettings()
  const [gon, setGon] = useState(() => localStorage.getItem('menu-gon') === '1')
  const [moMenu, setMoMenu] = useState(false)
  const [them, setThem] = useState<'customer' | 'supplier' | null>(null)
  useEffect(() => setMoMenu(false), [loc.pathname])
  const thuGon = gon && !moMenu
  const themNhanh = [
    { label: 'Thu tiền mặt', icon: <ArrowDownToLine size={15} />, onClick: () => nav(duongDan.phieuMoi('PT')) },
    { label: 'Chi tiền mặt', icon: <ArrowUpFromLine size={15} />, onClick: () => nav(duongDan.phieuMoi('PC')) },
    { label: 'Thu tiền gửi', icon: <Landmark size={15} />, onClick: () => nav(duongDan.phieuMoi('NTTK')), vach: true },
    { label: 'Chi tiền gửi (ủy nhiệm chi)', icon: <Landmark size={15} />, onClick: () => nav(duongDan.phieuMoi('UNC')) },
    { label: 'Hóa đơn bán ra', icon: <FileOutput size={15} />, onClick: () => nav(duongDan.hoaDonMoi('sale')), vach: true },
    { label: 'Hóa đơn mua vào', icon: <FileInput size={15} />, onClick: () => nav(duongDan.hoaDonMoi('purchase')) },
    { label: 'Khách hàng', icon: <UserPlus size={15} />, onClick: () => setThem('customer'), vach: true },
    { label: 'Nhà cung cấp', icon: <UserPlus size={15} />, onClick: () => setThem('supplier') },
  ]
  const dangXuat = async () => { if (await hoiLai({ title: 'Đăng xuất?', message: 'Bạn sẽ cần nhập lại mật khẩu ở lần dùng sau.', ok: 'Đăng xuất' })) { const { error } = await supabase.auth.signOut({ scope: 'local' }); if (error) toast.loi(error) } }

  return (
    <div className="flex h-full flex-col">
      <header className="z-40 flex h-12 shrink-0 items-center gap-2 bg-brand-600 px-2 text-white sm:gap-3 sm:px-3">
        <button type="button" aria-label="Mở menu" onClick={() => setMoMenu(true)} className="flex size-8 items-center justify-center rounded hover:bg-white/15 lg:hidden"><IconMenu size={19} /></button>
        <NavLink to="/" className="flex items-center gap-2 text-[17px] font-bold tracking-tight"><Logo /><span className="hidden sm:inline">Sổ Gọn</span></NavLink>
        <span className="hidden min-w-0 items-center gap-1.5 border-l border-white/25 pl-3 md:flex"><Building2 size={15} className="shrink-0 opacity-80" /><span className="max-w-64 truncate font-medium" title={s?.company_name}>{s?.company_name ?? '…'}</span></span>
        <div className="flex min-w-0 flex-1 justify-end sm:justify-center"><TimKiem /></div>
        <NavLink to="/thiet-lap" title="Thiết lập" aria-label="Thiết lập" className="hidden size-8 items-center justify-center rounded hover:bg-white/15 sm:flex"><IconSettings size={18} /></NavLink>
        <Menu width={210} items={[
          { label: 'Phím tắt', phim: 'Ctrl + ?', icon: <Keyboard size={15} />, onClick: moBangPhim },
          { label: 'Đổi mật khẩu', icon: <KeyRound size={15} />, onClick: () => nav('/thiet-lap/tai-khoan-dang-nhap') },
          { label: 'Đăng xuất', icon: <LogOut size={15} />, onClick: dangXuat, vach: true },
        ]} trigger={({ ref, onClick, open }) => (
          <button ref={ref} type="button" onClick={onClick} aria-expanded={open} aria-label={`Tài khoản ${email}`} title={email} className="flex h-8 items-center gap-1.5 rounded pr-1 hover:bg-white/15">
            <span className="flex size-7 items-center justify-center rounded-full bg-white text-xs font-bold text-brand-700 uppercase">{email.slice(0, 2)}</span><ChevronDown size={14} />
          </button>)} />
      </header>

      <div className="flex min-h-0 flex-1">
        {moMenu && <div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={() => setMoMenu(false)} />}
        <aside className={clsx('z-50 flex shrink-0 flex-col border-r border-vien bg-white transition-[width,transform] duration-150 max-lg:fixed max-lg:inset-y-0 max-lg:left-0 max-lg:w-60', !moMenu && 'max-lg:-translate-x-full', thuGon ? 'lg:w-14' : 'lg:w-52')}>
          <div className="flex items-center gap-1 p-2.5">
            <Menu align="left" width={230} items={themNhanh} trigger={({ ref, onClick, open }) => (
              <button ref={ref} type="button" aria-expanded={open} title="Thêm nhanh" onClick={onClick} className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md border border-brand-600 font-semibold text-brand-700 hover:bg-brand-50"><Plus size={17} />{!thuGon && 'Thêm nhanh'}</button>)} />
            <IconButton nhan="Đóng menu" className="lg:hidden" onClick={() => setMoMenu(false)}><X size={18} /></IconButton>
          </div>
          <nav aria-label="Menu chính" className="flex-1 space-y-0.5 overflow-y-auto px-2">
            {MUC.map((m) => (
              <NavLink key={m.to} to={m.to} end={m.to === '/'} title={thuGon ? m.ten : undefined} className={({ isActive }) => clsx('flex h-9 items-center gap-3 rounded-md px-2.5 font-medium', thuGon && 'justify-center', isActive ? 'bg-brand-50 text-brand-700' : 'text-[#3c4855] hover:bg-[#f2f4f6]')}>
                <m.icon size={18} strokeWidth={1.9} className="shrink-0" />{!thuGon && m.ten}
              </NavLink>))}
          </nav>
          <button type="button" onClick={() => { localStorage.setItem('menu-gon', gon ? '0' : '1'); setGon(!gon) }} className="m-2 hidden h-8 items-center justify-center gap-2 rounded text-mo hover:bg-[#f2f4f6] lg:flex" title={gon ? 'Mở rộng menu' : 'Thu gọn menu'} aria-label={gon ? 'Mở rộng menu' : 'Thu gọn menu'}>{gon ? <PanelLeftOpen size={17} /> : <><PanelLeftClose size={17} />Thu gọn</>}</button>
        </aside>
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">{s ? <Outlet /> : <TaiThietLap />}</main>
      </div>
      {them && <PartnerModal loai={them} onClose={() => setThem(null)} />}
    </div>)
}

function TaiThietLap() {
  const { error, refetch } = useSettings()
  return error ? <div className="p-6"><div role="alert" className="khoi p-6 text-center">Chưa tải được thiết lập công ty. <button className="font-medium text-brand-700 underline" onClick={() => refetch()}>Thử lại</button></div></div> : <DangTai />
}

/** Khung trang trong vùng nội dung: tiêu đề + (tab hoặc nút bên phải) + nội dung */
export function Trang({ title, tabs, phai, children, dayDu = true }: { title: string; tabs?: React.ReactNode; phai?: React.ReactNode; children: React.ReactNode; dayDu?: boolean }) {
  useEffect(() => { document.title = `${title} - Sổ Gọn` }, [title])
  return (
    <div className={clsx('flex flex-col gap-3 p-3 sm:px-4', dayDu && 'lg:h-full lg:min-h-0')}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-5"><h1 className="py-1 text-lg font-bold">{title}</h1>{tabs}</div>
        {phai && <div className="flex flex-wrap items-center gap-2">{phai}</div>}
      </div>
      {children}
    </div>)
}
