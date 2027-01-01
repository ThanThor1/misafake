import { describe, expect, it } from 'vitest'
import { boDau, congNgay, docNgay, docSo, fmtNgay, fmtSo, fmtTien, khop } from '@/lib/format'
import { tinhKy } from '@/lib/ky'
import { docTien, nhanTien, phanBo, tinhThue } from '@/lib/tien'

describe('Tiền', () => {
  it('nhân và tính thuế chính xác, tròn đến đồng', () => {
    expect(nhanTien(10, 1_000_000)).toBe(10_000_000)
    expect(nhanTien(1.15, 100)).toBe(115)
    expect(nhanTien(0.1, 3)).toBe(0)
    expect(nhanTien(1.005, 1000)).toBe(1005)
    expect(nhanTien(0.5, 1)).toBe(1)
    expect(nhanTien(10.5, 18909.09)).toBe(198_545)
    expect(nhanTien(-0.5, 1)).toBe(-1)
    expect(nhanTien(999_999_999, 999_999)).toBe(999_998_999_000_001)
    expect(tinhThue(4_000_000, 10)).toBe(400_000)
    expect(tinhThue(12_345, 8)).toBe(988)
    expect(tinhThue(105, 10)).toBe(11)
    expect(tinhThue(1_000_000, 5.263)).toBe(52_630)
  })
  it('phân bổ tiền vào hóa đơn, phần dư là ứng trước', () => {
    expect(phanBo(6_000_000, [5_000_000, 3_000_000])).toEqual({ chia: [5_000_000, 1_000_000], du: 0 })
    expect(phanBo(9_000_000, [5_000_000, 3_000_000])).toEqual({ chia: [5_000_000, 3_000_000], du: 1_000_000 })
  })
  it('đọc số tiền bằng chữ', () => {
    expect(docTien(0)).toBe('Không đồng')
    expect(docTien(11_000_000)).toBe('Mười một triệu đồng')
    expect(docTien(1_234_567)).toBe('Một triệu hai trăm ba mươi bốn nghìn năm trăm sáu mươi bảy đồng')
    expect(docTien(21_005_015)).toBe('Hai mươi mốt triệu không trăm lẻ năm nghìn không trăm mười lăm đồng')
    expect(docTien(1_000_000_001)).toBe('Một tỷ không trăm lẻ một đồng')
    expect(docTien(5_000_250_000)).toBe('Năm tỷ hai trăm năm mươi nghìn đồng')
    expect(docTien(105)).toBe('Một trăm lẻ năm đồng')
  })
})

describe('Hiển thị và đọc dữ liệu gõ tay', () => {
  it('tiền và số', () => {
    expect(fmtTien(1234567)).toBe('1.234.567')
    expect(fmtTien(-1000)).toBe('-1.000')
    expect(fmtTien(0)).toBe('0')
    expect(fmtSo(1234.5)).toBe('1.234,5')
    expect(fmtSo(10)).toBe('10')
    expect(docSo('1.234.567')).toBe(1234567)
    expect(docSo('1.234,5', true)).toBe(1234.5)
    expect(docSo('18909.09', true)).toBe(18909.09)
    expect(docSo('1.500', true)).toBe(1500)
    expect(docSo('-500')).toBe(-500)
    expect(docSo('abc')).toBeNull()
  })
  it('ngày', () => {
    expect(fmtNgay('2026-03-05')).toBe('05/03/2026')
    expect(docNgay('5/3/2026')).toBe('2026-03-05')
    expect(docNgay('050326')).toBe('2026-03-05')
    expect(docNgay('05032026')).toBe('2026-03-05')
    expect(docNgay('5/3', '2026-07-01')).toBe('2026-03-05')
    expect(docNgay('31/02/2026')).toBeNull()
    expect(congNgay('2026-02-20', 30)).toBe('2026-03-22')
  })
  it('kỳ', () => {
    expect(tinhKy('thang-nay', '2026-02-10')).toMatchObject({ tu: '2026-02-01', den: '2026-02-28' })
    expect(tinhKy('quy-nay', '2026-12-31')).toMatchObject({ tu: '2026-10-01', den: '2026-12-31' })
    expect(tinhKy('thang-truoc', '2026-01-10')).toMatchObject({ tu: '2025-12-01', den: '2025-12-31' })
  })
  it('tìm không dấu', () => {
    expect(boDau('Đường Quảng Ngãi')).toBe('duong quang ngai')
    expect(khop('minh cty', 'KH01', 'Cty TNHH Minh Phát')).toBe(true)
    expect(khop('xyz', 'Minh Phát')).toBe(false)
  })
})
