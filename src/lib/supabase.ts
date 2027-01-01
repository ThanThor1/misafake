import { createClient } from '@supabase/supabase-js'

// Thứ tự ưu tiên: cấu hình lúc chạy (phần mềm máy tính, Docker) -> biến VITE_ lúc build (Supabase Cloud / npm run dev)
const url = window.__CAU_HINH__?.url || import.meta.env.VITE_SUPABASE_URL || window.location.origin
const anonKey = window.__CAU_HINH__?.anonKey || import.meta.env.VITE_SUPABASE_ANON_KEY || ''

export const coCauHinh = Boolean(anonKey)
/** Đang chạy trong phần mềm cài trên máy: database nằm ngay trong máy, không qua mạng. */
export const mayTinh = Boolean(window.__CAU_HINH__?.mayTinh)

export const supabase = createClient(url, anonKey || 'chua-cau-hinh', {
  auth: { storageKey: 'so-gon-dang-nhap' },
})

export interface TinhTrangMay { ma: 'dang-mo' | 'san-sang' | 'hong'; loi?: string; banMoiHon?: boolean; saoLuu?: { ten: string; luc: string; chungTu: number }[] }
export interface TrangThaiMay { coTaiKhoan: boolean; email: string; thuMucSaoLuu: string; saoLuuCuoi: { luc: string; ten?: string; thuMuc?: string; loi?: string } | null }
export async function goiMay<T = unknown>(viec: string, du?: unknown): Promise<T> {
  const r = await fetch('/may/' + viec, du === undefined ? undefined : { method: 'POST', body: JSON.stringify(du) })
  const x = r.status === 204 ? null : await r.json()
  if (!r.ok) throw new Error(x?.msg ?? x?.message ?? 'Có lỗi xảy ra')
  return x as T
}
