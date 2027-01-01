import { useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useBlocker } from 'react-router-dom'
import { Button, enterSangO, hoiLai, toast, useLop } from '@/components/ui'
import { api, useGhi } from '@/lib/api'
import type { Settings } from '@/lib/types'

/** Khối trắng có tiêu đề và phần mô tả, dùng cho mọi mục trong Thiết lập. */
export function Khoi({ title, moTa, phai, children, chan, className }: { title: string; moTa?: ReactNode; phai?: ReactNode; children: ReactNode; chan?: ReactNode; className?: string }) {
  return (
    <section className={clsx('khoi shrink-0', className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-vien px-4 py-3">
        <div className="min-w-0"><h2 className="text-base font-semibold">{title}</h2>{moTa && <p className="max-w-3xl text-mo">{moTa}</p>}</div>
        {phai}
      </div>
      <div className="p-4" onKeyDown={(e) => enterSangO(e)}>{children}</div>
      {chan && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-vien px-4 py-3">{chan}</div>}
    </section>)
}

/** Hỏi lại khi rời mục mà còn thay đổi chưa cất. */
export function useChanRoi(daSua: boolean) {
  const chan = useBlocker(useCallback(({ currentLocation, nextLocation }) => daSua && currentLocation.pathname !== nextLocation.pathname, [daSua]))
  useEffect(() => {
    if (chan.state !== 'blocked') return
    let con = true
    void hoiLai({ title: 'Thoát mà không cất?', message: 'Bạn có thay đổi chưa cất. Nếu rời mục này, các thay đổi sẽ bị mất.', ok: 'Thoát, không cất', huy: 'Ở lại', nguyHiem: true })
      .then((ok) => { if (con) { if (ok) chan.proceed?.(); else chan.reset?.() } })
    return () => { con = false }
  }, [chan.state]) // eslint-disable-line
  useEffect(() => {
    if (!daSua) return
    const f = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', f)
    return () => window.removeEventListener('beforeunload', f)
  }, [daSua])
}

/**
 * Form của bảng thiết lập: chỉ giữ và chỉ gửi những trường người dùng thực sự đổi.
 * kiemTra trả về câu báo lỗi, hoặc null nếu hợp lệ. Ctrl+S để cất.
 */
export function useFormThietLap(s: Settings, kiemTra?: (f: Settings) => string | null) {
  const qc = useQueryClient()
  const [sua, setSua] = useState<Partial<Settings>>({})
  const ghi = useGhi(api.saveSettings)
  const f: Settings = { ...s, ...sua }
  const thayDoi = Object.fromEntries((Object.keys(sua) as (keyof Settings)[]).filter((k) => f[k] !== s[k]).map((k) => [k, f[k]])) as Partial<Settings>
  const daSua = Object.keys(thayDoi).length > 0
  useChanRoi(daSua)

  const luu = async () => {
    if (ghi.isPending || !daSua) return
    const loi = kiemTra?.(f)
    if (loi) { toast.loi(loi); return }
    try {
      await ghi.mutateAsync(thayDoi)
      await qc.refetchQueries({ queryKey: ['settings'] })
      setSua({})
      toast.ok('Đã cất thiết lập.')
    } catch (e) { toast.loi(e) }
  }
  useLop(true, { onSave: luu })
  const nut = (
    <>
      {daSua && <span className="mr-auto text-amber-700">Có thay đổi chưa cất</span>}
      <Button disabled={!daSua || ghi.isPending} onClick={() => setSua({})}>Hoàn tác</Button>
      <Button kieu="chinh" title="Ctrl + S" disabled={!daSua} dangChay={ghi.isPending} onClick={luu}>Cất</Button>
    </>)
  return { f, dat: (p: Partial<Settings>) => setSua((x) => ({ ...x, ...p })), daSua, luu, nut }
}
