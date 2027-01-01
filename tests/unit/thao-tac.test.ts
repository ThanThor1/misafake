import { describe, expect, it, vi } from 'vitest'

vi.mock('@/lib/api', () => ({ api: { getVoucher: async (id: string) => (id === 'loi' ? Promise.reject(new Error('mất mạng')) : { id, loai: 'phiếu' }), getInvoice: async (id: string) => ({ id, loai: 'hóa đơn' }) } }))
import { tenToHop } from '@/components/ui/lop'
import { readFileSync } from 'node:fs'
import { locKhop } from '@/lib/format'
import { boDua, chenDau, ghiThuTu, nhanDua, taiTruoc, truocSau } from '@/lib/chuyenChungTu'

const bam = (code: string, key: string, giu: Partial<KeyboardEvent> = {}) => tenToHop({ code, key, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...giu } as KeyboardEvent)

describe('Tên tổ hợp phím', () => {
  it('đọc theo vị trí phím, không phụ thuộc Caps Lock hay bộ gõ', () => {
    expect(bam('KeyS', 's', { ctrlKey: true })).toBe('ctrl+s')
    expect(bam('KeyS', 'S', { ctrlKey: true })).toBe('ctrl+s')
    expect(bam('KeyS', 'S', { ctrlKey: true, shiftKey: true })).toBe('ctrl+shift+s')
    expect(bam('KeyD', 'đ', { ctrlKey: true })).toBe('ctrl+d')
    expect(bam('KeyB', 'b', { altKey: true })).toBe('alt+b')
  })
  it('số ở hàng trên và ở bàn phím số là một', () => {
    expect(bam('Digit1', '1', { ctrlKey: true })).toBe('ctrl+1')
    expect(bam('Numpad1', '1', { ctrlKey: true })).toBe('ctrl+1')
  })
  it('phím chức năng và dấu hỏi', () => {
    expect(bam('F9', 'F9')).toBe('f9')
    expect(bam('Insert', 'Insert', { ctrlKey: true })).toBe('ctrl+insert')
    expect(bam('Slash', '?', { ctrlKey: true, shiftKey: true })).toBe('ctrl+shift+/')
  })
})

describe('Chứng từ trước, sau', () => {
  it('theo đúng thứ tự danh sách vừa xem', () => {
    ghiThuTu('/tien-mat', () => ['/phieu/c', '/hoa-don/b', '/phieu/a'])
    expect(truocSau('/phieu/c')).toEqual({ truoc: undefined, sau: '/hoa-don/b' })
    expect(truocSau('/hoa-don/b')).toEqual({ truoc: '/phieu/c', sau: '/phieu/a' })
    expect(truocSau('/phieu/a')).toEqual({ truoc: '/hoa-don/b', sau: undefined })
    expect(truocSau('/phieu/khac')).toBeNull()
  })
  it('chứng từ vừa cất vào đầu đúng danh sách của nó, không vào danh sách khác, không lặp', () => {
    ghiThuTu('/tien-mat', () => ['/phieu/a'])
    chenDau('/ban-hang', '/hoa-don/x')
    expect(truocSau('/hoa-don/x')).toBeNull()
    chenDau('/tien-mat', '/phieu/b'); chenDau('/tien-mat', '/phieu/a')
    expect(truocSau('/phieu/b')).toEqual({ truoc: undefined, sau: '/phieu/a' })
    expect(truocSau('/phieu/a')).toEqual({ truoc: '/phieu/b', sau: undefined })
  })
  it('dữ liệu tải sẵn chỉ đưa cho đúng chứng từ, nhận xong là bỏ; tải lỗi thì để màn kế tự tải', async () => {
    await taiTruoc('/hoa-don/h1')
    expect(nhanDua('khac')).toBeUndefined()
    expect(nhanDua('h1')).toEqual({ id: 'h1', loai: 'hóa đơn' })
    boDua()
    expect(nhanDua('h1')).toBeUndefined()
    await expect(taiTruoc('/phieu/loi')).resolves.toBeUndefined()
    expect(nhanDua('loi')).toBeUndefined()
  })
})

describe('Ô chọn: gõ rồi Enter lấy dòng đầu tiên', () => {
  const sql = readFileSync('supabase/migrations/20260101000100_bang_du_lieu.sql', 'utf8')
  const tk = [...sql.matchAll(/^ {2}\('(\d{3,5})',\s+'([^']+)'/gm)].map((m) => ({ ma: m[1], ten: m[2] })).sort((a, b) => (a.ma < b.ma ? -1 : 1))
  const tim = (q: string) => locKhop(q, tk, (x) => x.ma, (x) => `${x.ma} ${x.ten}`)
  it('gõ đủ số hiệu thì ra đúng tài khoản đó, với mọi tài khoản trong danh mục', () => {
    expect(tk.length).toBeGreaterThan(50)
    expect(tk.filter((x) => tim(x.ma)[0].ma !== x.ma)).toEqual([])
  })
  it('gõ một phần số hiệu hoặc tên không dấu vẫn tìm được, tài khoản bắt đầu bằng số đó đứng trước', () => {
    expect(tim('33').slice(0, 2).map((x) => x.ma)).toEqual(['331', '333'])
    expect(tim('338')[0].ma).toBe('338'); expect(tim('338')[1].ma).toBe('3382')
    expect(tim('hang hoa').map((x) => x.ma)).toContain('156')
    expect(tim('khong co')).toEqual([])
  })
})
