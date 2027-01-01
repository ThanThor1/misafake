import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, Outlet, RouterProvider, createBrowserRouter, useRouteError } from 'react-router-dom'
import { Shell } from './components/layout/Shell'
import { Button, DangTai, LopNoi, TrangThaiLoi } from './components/ui'
import { DangNhap } from './features/auth/DangNhap'
import { CashPage } from './features/cash/CashPage'
import { DashboardPage } from './features/dashboard/DashboardPage'
import { DebtDetailPage } from './features/debt/DebtDetailPage'
import { DebtPage } from './features/debt/DebtPage'
import { InvoiceForm } from './features/invoice/InvoiceForm'
import { InvoiceListPage } from './features/invoice/InvoiceListPage'
import { PartnersPage } from './features/partners/PartnersPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { VoucherForm } from './features/voucher/VoucherForm'
import { api, useSettings } from './lib/api'
import { supabase } from './lib/supabase'

/** Màn toàn màn hình cần có sẵn thiết lập trước khi hiện form */
function CanThietLap() {
  const { data, error, refetch } = useSettings()
  if (error) return <TrangThaiLoi error={error} onRetry={refetch} />
  return data ? <Outlet /> : <DangTai />
}
function LoiTrang() {
  const e = useRouteError()
  console.error(e)
  return <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"><div className="text-lg font-semibold">Màn hình này gặp lỗi</div><div className="text-mo">Dữ liệu đã cất không bị ảnh hưởng. Hãy tải lại trang để tiếp tục.</div><Button kieu="chinh" onClick={() => window.location.assign('/')}>Về Tổng quan</Button></div>
}

const taoRouter = (email: string) => createBrowserRouter([{
  errorElement: <LoiTrang />,
  children: [
    { element: <Shell email={email} />, children: [
      { index: true, element: <DashboardPage /> },
      { path: 'tien-mat', element: <CashPage key="cash" kenh="cash" /> },
      { path: 'tien-gui', element: <CashPage key="bank" kenh="bank" /> },
      { path: 'mua-hang', element: <InvoiceListPage key="purchase" kind="purchase" /> },
      { path: 'ban-hang', element: <InvoiceListPage key="sale" kind="sale" /> },
      { path: 'cong-no', element: <Navigate to="/cong-no/phai-thu" replace /> },
      { path: 'cong-no/:ben', element: <DebtPage /> },
      { path: 'cong-no/:ben/:doiTuong', element: <DebtDetailPage /> },
      { path: 'danh-muc', element: <PartnersPage /> },
      { path: 'thiet-lap', element: <SettingsPage /> },
      { path: 'thiet-lap/:tab', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ] },
    { element: <CanThietLap />, children: [
      { path: 'phieu/:id', element: <VoucherForm /> },
      { path: 'hoa-don/:id', element: <InvoiceForm /> },
    ] },
  ],
}])

export function App() {
  const qc = useQueryClient()
  const [phien, setPhien] = useState<Session | null | undefined>(undefined)
  const [quyen, setQuyen] = useState<boolean | null>(null)
  const [loi, setLoi] = useState<unknown>(null)
  const nguoi = useRef<string | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setPhien(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setPhien(s))
    return () => data.subscription.unsubscribe()
  }, [])
  const uid = phien?.user.id ?? null
  const kiemTra = () => { setLoi(null); api.claimMembership().then(setQuyen).catch(setLoi) }
  useEffect(() => {
    if (nguoi.current !== uid) { qc.clear(); nguoi.current = uid }
    setQuyen(null); setLoi(null)
    if (uid) kiemTra()
  }, [uid]) // eslint-disable-line

  const router = useMemo(() => (uid && quyen ? taoRouter(phien?.user.email ?? '') : null), [uid, quyen]) // eslint-disable-line

  let man
  if (phien === undefined) man = <DangTai className="h-full" />
  else if (!phien) man = <DangNhap />
  else if (loi) man = <TrangThaiLoi className="h-full" error={loi} onRetry={kiemTra} />
  else if (quyen === null) man = <DangTai className="h-full" />
  else if (!quyen) man = <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center"><div className="text-base font-semibold">Tài khoản {phien.user.email} chưa được cấp quyền</div><div className="text-mo">Sổ kế toán này thuộc về một tài khoản khác. Hãy đăng nhập bằng tài khoản đó.</div><Button onClick={() => supabase.auth.signOut({ scope: 'local' })}>Đăng nhập tài khoản khác</Button></div>
  else man = <RouterProvider router={router!} />
  return <>{man}<LopNoi /></>
}
