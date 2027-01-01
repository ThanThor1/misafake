import { ArrowDownToLine, ArrowUpFromLine, ChevronDown, Landmark, Wallet } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button, Menu, type MucMenu } from '@/components/ui'
import { duongDan } from '@/lib/nghiepvu'
import type { Ben } from '@/lib/types'
import { CHU } from './chung'

/** Hai mục "tiền mặt" / "tiền gửi" dẫn thẳng sang phiếu thu hoặc chi, đã chọn sẵn đối tượng và hóa đơn. */
export function useMucThuTra(ben: Ben) {
  const nav = useNavigate(), c = CHU[ben]
  return (doiTuong?: string, hoaDon?: string): MucMenu[] => [
    { label: `${c.hanhDong} mặt`, icon: <Wallet size={15} />, onClick: () => nav(duongDan.phieuMoi(c.tienMat, { lyDo: c.lyDo, doiTuong, hoaDon })) },
    { label: ben === 'receivable' ? 'Thu tiền gửi (chuyển khoản)' : 'Trả bằng chuyển khoản', icon: <Landmark size={15} />, onClick: () => nav(duongDan.phieuMoi(c.tienGui, { lyDo: c.lyDo, doiTuong, hoaDon })) },
  ]
}

export function NutThuTra({ ben, doiTuong, hoaDon, nho }: { ben: Ben; doiTuong?: string; hoaDon?: string; nho?: boolean }) {
  const muc = useMucThuTra(ben)
  return (
    <Menu width={230} items={muc(doiTuong, hoaDon)} trigger={({ ref, onClick, open }) => (
      <Button ref={ref} kieu={nho ? 'nhat' : 'chinh'} aria-expanded={open} onClick={onClick} className={nho ? '!h-7 !px-2' : undefined}
        icon={nho ? undefined : ben === 'receivable' ? <ArrowDownToLine size={15} /> : <ArrowUpFromLine size={15} />}>{CHU[ben].hanhDong}<ChevronDown size={13} /></Button>)} />)
}
