import { clsx } from 'clsx'
import { BookOpen, Building2, DatabaseBackup, History, KeyRound, ListChecks, Lock, Scale } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { NavLink, Navigate, useParams } from 'react-router-dom'
import { Trang } from '@/components/layout/Shell'
import { DangTai } from '@/components/ui'
import { useSettings } from '@/lib/api'
import type { Settings } from '@/lib/types'
import { CongTy } from './CongTy'
import { KhoaSo } from './KhoaSo'
import { MacDinh } from './MacDinh'
import { NhatKy } from './NhatKy'
import { SaoLuu } from './SaoLuu'
import { SoDuDauKy } from './SoDuDauKy'
import { TaiKhoan } from './TaiKhoan'
import { TaiKhoanDangNhap } from './TaiKhoanDangNhap'

const MUC: { slug: string; ten: string; icon: typeof Lock; man: (s: Settings) => React.ReactNode }[] = [
  { slug: 'cong-ty', ten: 'Thông tin công ty', icon: Building2, man: (s) => <CongTy s={s} /> },
  { slug: 'so-du-dau-ky', ten: 'Số dư đầu kỳ', icon: Scale, man: (s) => <SoDuDauKy s={s} /> },
  { slug: 'tai-khoan', ten: 'Danh mục tài khoản', icon: BookOpen, man: (s) => <TaiKhoan s={s} /> },
  { slug: 'mac-dinh', ten: 'Mặc định chứng từ', icon: ListChecks, man: (s) => <MacDinh s={s} /> },
  { slug: 'khoa-so', ten: 'Khóa sổ', icon: Lock, man: (s) => <KhoaSo s={s} /> },
  { slug: 'sao-luu', ten: 'Sao lưu, phục hồi', icon: DatabaseBackup, man: () => <SaoLuu /> },
  { slug: 'nhat-ky', ten: 'Nhật ký', icon: History, man: () => <NhatKy /> },
  { slug: 'tai-khoan-dang-nhap', ten: 'Tài khoản đăng nhập', icon: KeyRound, man: () => <TaiKhoanDangNhap /> },
]

export function SettingsPage() {
  const { tab } = useParams()
  const { data: s } = useSettings()
  const thanh = useRef<HTMLElement>(null)
  const muc = MUC.find((m) => m.slug === tab)
  // Màn hẹp: kéo mục đang chọn vào giữa thanh cuộn ngang
  useEffect(() => {
    const t = thanh.current, el = t?.querySelector<HTMLElement>('[aria-current=page]')
    if (t && el) t.scrollLeft = el.offsetLeft - t.offsetLeft - (t.clientWidth - el.offsetWidth) / 2
  }, [tab])
  if (!muc) return <Navigate to="/thiet-lap/cong-ty" replace />
  return (
    <Trang title="Thiết lập">
      <div className="flex flex-1 flex-col gap-3 lg:min-h-0 lg:flex-row">
        <nav ref={thanh} aria-label="Các mục thiết lập" className="khoi flex shrink-0 gap-0.5 overflow-x-auto p-1.5 lg:w-52 lg:flex-col lg:self-start">
          {MUC.map((m) => (
            <NavLink key={m.slug} to={`/thiet-lap/${m.slug}`} className={({ isActive }) => clsx('flex h-9 shrink-0 items-center gap-2.5 rounded px-2.5 font-medium whitespace-nowrap', isActive ? 'bg-brand-50 text-brand-700' : 'text-[#3c4855] hover:bg-[#f2f4f6]')}>
              <m.icon size={16} className="shrink-0" />{m.ten}
            </NavLink>))}
        </nav>
        <div key={muc.slug} className="flex min-w-0 flex-1 flex-col gap-3 lg:min-h-0 lg:overflow-y-auto">{s ? muc.man(s) : <DangTai />}</div>
      </div>
    </Trang>)
}
