import { AlarmClock, HandCoins, Landmark, RefreshCw, ShoppingCart, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Trang } from '@/components/layout/Shell'
import { Button, DangTai, Select, StatCard, TrangThaiLoi } from '@/components/ui'
import { useDashboard, useSettings } from '@/lib/api'
import { fmtNgay, fmtTien, homNay } from '@/lib/format'
import { duongDan } from '@/lib/nghiepvu'
import { BatDau } from './BatDau'
import { BieuDoThuChi } from './BieuDoThuChi'
import { HoaDonDenHan } from './HoaDonDenHan'

export function DashboardPage() {
  const nav = useNavigate()
  const namNay = Number(homNay().slice(0, 4))
  const [nam, setNam] = useState(namNay)
  const [bang, setBang] = useState(false)
  const { data: s } = useSettings()
  const { data: d, error, isLoading, isPlaceholderData, isFetching, refetch } = useDashboard(nam)

  const namDau = Math.min(namNay, s ? Number(s.start_date.slice(0, 4)) : namNay)
  const cacNam = Array.from({ length: namNay - namDau + 1 }, (_, i) => String(namNay - i))
  const quaHan = (v?: number) => (v ? 'am' as const : 'thuong' as const)

  return (
    <Trang title="Tổng quan" dayDu={false} phai={<><span className="text-mo">Số liệu đến {fmtNgay(d?.today ?? homNay())}</span><Button icon={<RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} />} onClick={() => refetch()}>Tải lại</Button></>}>
      {error && !d ? <div className="khoi"><TrangThaiLoi error={error} onRetry={refetch} /></div> : (
        <>
          <BatDau />
          <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            <StatCard label="Tồn quỹ tiền mặt" value={d?.cash} loading={isLoading} icon={<Wallet size={18} />} onClick={() => nav('/tien-mat')} sub={d && d.cash < 0 ? 'Đang âm, cần kiểm tra' : undefined} />
            <StatCard label="Tiền gửi ngân hàng" value={d?.bank} loading={isLoading} icon={<Landmark size={18} />} onClick={() => nav('/tien-gui')} sub={d && d.bank < 0 ? 'Đang âm, cần kiểm tra' : undefined} />
            <StatCard label="Phải thu khách hàng" value={d?.receivable} loading={isLoading} icon={<HandCoins size={18} />} onClick={() => nav(duongDan.congNo('receivable'))} sub={d && d.customer_advance > 0 ? `Khách ứng trước ${fmtTien(d.customer_advance)}` : undefined} />
            <StatCard label="Phải trả nhà cung cấp" value={d?.payable} loading={isLoading} icon={<ShoppingCart size={18} />} onClick={() => nav(duongDan.congNo('payable'))} sub={d && d.supplier_advance > 0 ? `Đã ứng trước ${fmtTien(d.supplier_advance)}` : undefined} />
            <StatCard label="Phải thu quá hạn" value={d?.overdue_receivable} mau={quaHan(d?.overdue_receivable)} loading={isLoading} icon={<AlarmClock size={18} />} onClick={() => nav(duongDan.congNo('receivable'))} />
            <StatCard label="Phải trả quá hạn" value={d?.overdue_payable} mau={quaHan(d?.overdue_payable)} loading={isLoading} icon={<AlarmClock size={18} />} onClick={() => nav(duongDan.congNo('payable'))} />
          </div>

          <section className="khoi min-w-0 p-4" aria-labelledby="thu-chi">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <h2 id="thu-chi" className="mr-auto font-semibold">Thu chi theo tháng</h2>
              <Button kieu="chu" aria-pressed={bang} onClick={() => setBang(!bang)}>{bang ? 'Xem biểu đồ' : 'Xem bảng số liệu'}</Button>
              <Select aria-label="Năm" className="w-28" value={String(nam)} onChange={(v) => setNam(Number(v))} options={cacNam.map((n) => ({ value: n, label: `Năm ${n}` }))} />
            </div>
            {d ? <BieuDoThuChi data={d.monthly} nam={nam} dangDoi={isPlaceholderData} bang={bang} /> : <DangTai />}
            <p className="mt-2 text-xs text-mo">Gồm tiền mặt và tiền gửi. Chuyển tiền giữa quỹ và ngân hàng không tính là thu hay chi.</p>
          </section>

          {d && (
            <div className="grid gap-3 xl:grid-cols-2">
              <HoaDonDenHan ben="receivable" items={d.due_items} soNgay={d.due_soon_days} />
              <HoaDonDenHan ben="payable" items={d.due_items} soNgay={d.due_soon_days} />
            </div>)}
        </>)}
    </Trang>)
}
