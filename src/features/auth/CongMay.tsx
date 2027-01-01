import { FolderOpen, RotateCcw } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Button, CanhBao, DangTai } from '@/components/ui'
import { fmtNgayGio, fmtTien } from '@/lib/format'
import { thongBaoLoi } from '@/lib/loi'
import { goiMay, mayTinh, type TinhTrangMay } from '@/lib/supabase'

/** Bản máy tính: đợi sổ mở xong mới vào; sổ hỏng thì cho khôi phục từ bản sao lưu ngay tại đây. */
export function CongMay({ children }: { children: ReactNode }) {
  const [tt, setTt] = useState<TinhTrangMay>({ ma: mayTinh ? 'dang-mo' : 'san-sang' })
  const [loi, setLoi] = useState('')
  useEffect(() => {
    if (!mayTinh) return
    const giu = new EventSource('/may/giu') // cho phần mềm biết cửa sổ còn mở
    return () => giu.close()
  }, [])
  useEffect(() => {
    if (tt.ma !== 'dang-mo') return
    let bo = false
    const hoi = () => goiMay<TinhTrangMay>('tinh-trang').then((x) => { if (bo) return; setLoi(''); if (x.ma === 'dang-mo') hen = setTimeout(hoi, 250); else setTt(x) }).catch((e) => { if (!bo) { setLoi(thongBaoLoi(e)); hen = setTimeout(hoi, 1500) } })
    let hen = setTimeout(hoi, 0)
    return () => { bo = true; clearTimeout(hen) }
  }, [tt])
  if (tt.ma === 'san-sang') return children
  if (tt.ma === 'dang-mo') return <div className="flex h-full flex-col items-center justify-center"><DangTai text="Đang mở sổ…" />{loi && <div className="text-am">{loi}</div>}</div>
  const x = tt.saoLuu?.[0]
  const khoiPhuc = async () => { try { await goiMay('khoi-phuc', { ten: x!.ten }); setTt({ ma: 'dang-mo' }) } catch (e) { setLoi(thongBaoLoi(e)) } }
  return (
    <div className="flex min-h-full items-center justify-center p-4">
      <div role="alert" className="khoi w-full max-w-[520px] space-y-4 p-7">
        <h1 className="text-lg font-bold">{tt.banMoiHon ? 'Cần cài bản Sổ Gọn mới hơn' : 'Không mở được sổ kế toán'}</h1>
        {tt.banMoiHon ? <p>{tt.loi}</p> : x
          ? <CanhBao mau="lam">Bản sao lưu gần nhất: <b>{fmtNgayGio(x.luc)}</b>, có {fmtTien(x.chungTu)} chứng từ và hóa đơn. Khôi phục sẽ dựng lại sổ từ bản này. Sổ đang lỗi được cất riêng, không bị xóa.</CanhBao>
          : <CanhBao>Không tìm thấy bản sao lưu nào. Hãy giữ nguyên thư mục dữ liệu và nhờ người cài đặt kiểm tra.</CanhBao>}
        {loi && <div className="text-am">{loi}</div>}
        <div className="flex gap-2">
          {x && !tt.banMoiHon && <Button kieu="chinh" icon={<RotateCcw size={15} />} onClick={khoiPhuc}>Khôi phục từ bản sao lưu</Button>}
          <Button icon={<FolderOpen size={15} />} onClick={() => void goiMay('mo-thu-muc', { loai: 'du-lieu' }).catch((e) => setLoi(thongBaoLoi(e)))}>Mở thư mục dữ liệu</Button>
        </div>
        {!tt.banMoiHon && <p className="text-xs break-words text-mo">Chi tiết: {tt.loi}</p>}
      </div>
    </div>)
}
