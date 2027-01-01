import { describe, expect, it } from 'vitest'
import {
  dongMoi, dongTrong, goiDong, goiYThue, lechThue, lechTien, napDong, ngayQuaHan, suaDong, tongHD, trangThaiTT, veThueTuTinh, veTienTuTinh,
} from '@/features/invoice/tinhDong'
import type { InvoiceLine } from '@/lib/types'

const TK = { hang: '5111', thue: '33311' }
const moi = () => dongMoi([], [], TK)
const day = () => suaDong(suaDong(suaDong(moi(), { vat_rate: 10 }), { quantity: 10 }), { unit_price: 1_000_000 })

describe('Tính dòng hóa đơn', () => {
  it('tự tính thành tiền và tiền thuế', () => {
    expect(day()).toMatchObject({ amount: 10_000_000, vat_amount: 1_000_000, deTien: false, deThue: false })
  })
  it('sửa đè thành tiền: giữ nguyên số đã gõ, tiền thuế tính theo số mới', () => {
    const d = suaDong(day(), { amount: 9_999_999 })
    expect(d).toMatchObject({ amount: 9_999_999, vat_amount: 1_000_000, deTien: true })
    expect(lechTien(d)).toBe(true)
    // đổi tên hàng, ĐVT, tài khoản không làm mất số sửa đè
    expect(suaDong(d, { item_name: 'Bút', unit: 'cây', account_code: '5113' })).toMatchObject({ amount: 9_999_999, deTien: true })
    // đổi % thuế không làm mất thành tiền sửa đè
    expect(suaDong(d, { vat_rate: 8 })).toMatchObject({ amount: 9_999_999, vat_amount: 800_000 })
  })
  it('sửa đè tiền thuế: giữ cho tới khi đổi % thuế hoặc thành tiền', () => {
    const d = suaDong(day(), { vat_amount: 999_998 })
    expect(d).toMatchObject({ vat_amount: 999_998, deThue: true })
    expect(lechThue(d)).toBe(true)
    expect(suaDong(d, { item_name: 'X' }).vat_amount).toBe(999_998)
    expect(suaDong(d, { vat_rate: 8 })).toMatchObject({ vat_amount: 800_000, deThue: false })
    expect(suaDong(d, { amount: 5_000_000 })).toMatchObject({ vat_amount: 500_000, deThue: false })
  })
  it('đổi số lượng hoặc đơn giá thì tính lại cả hai', () => {
    const d = suaDong(suaDong(day(), { amount: 1 }), { vat_amount: 2 })
    expect(suaDong(d, { quantity: 2 })).toMatchObject({ amount: 2_000_000, vat_amount: 200_000, deTien: false, deThue: false })
  })
  it('chỉ gõ thành tiền, không có số lượng đơn giá', () => {
    let d = suaDong(suaDong(moi(), { vat_rate: 10 }), { amount: 105 })
    expect(d).toMatchObject({ amount: 105, vat_amount: 11 })
    expect(lechTien(d)).toBe(false) // không có số tự tính để so
    d = suaDong(d, { quantity: 3 })
    expect(d.amount).toBe(105)
    expect(suaDong(d, { unit_price: 100 }).amount).toBe(300)
  })
  it('đưa về số tự tính', () => {
    const d = suaDong(suaDong(day(), { amount: 9_000_000 }), { vat_amount: 1 })
    const a = veTienTuTinh(d)
    expect(a).toMatchObject({ amount: 10_000_000, vat_amount: 1_000_000, deTien: false })
    expect(veThueTuTinh(d)).toMatchObject({ amount: 9_000_000, vat_amount: 900_000, deThue: false })
  })
  it('không chịu thuế: tiền thuế bằng 0, bỏ % thuế; chọn lại % thì tính lại', () => {
    const d = suaDong(suaDong(day(), { vat_amount: 5 }), { vat_exempt: true })
    expect(d).toMatchObject({ vat_exempt: true, vat_rate: null, vat_amount: 0, deThue: false })
    expect(suaDong(d, { quantity: 1 })).toMatchObject({ amount: 1_000_000, vat_amount: 0 })
    expect(suaDong(d, { vat_exempt: false, vat_rate: 5 })).toMatchObject({ vat_rate: 5, vat_amount: 500_000 })
    expect(suaDong(d, { vat_exempt: false, vat_rate: null })).toMatchObject({ vat_rate: null, vat_amount: null })
    expect(goiDong(d)).toMatchObject({ vat_rate: null, vat_amount: 0 })
  })
  it('dòng chiết khấu âm', () => {
    const d = suaDong(suaDong(moi(), { vat_rate: 10 }), { amount: -200_000 })
    expect(d.vat_amount).toBe(-20_000)
    expect(tongHD([day(), d])).toEqual({ hang: 9_800_000, thue: 980_000, tong: 10_780_000 })
  })
  it('nạp hóa đơn cũ giữ nguyên số đã lưu, kể cả số lệch với số tự tính', () => {
    const l: InvoiceLine = { item_name: 'Xăng', unit: 'lít', quantity: 10.5, unit_price: 18909.09, amount: 198_545, vat_exempt: false, vat_rate: 10, vat_amount: 19_854, account_code: '6422', vat_account: '1331' }
    const d = napDong(l)
    expect(goiDong(d)).toEqual(l)
    expect([lechTien(d), lechThue(d)]).toEqual([false, true])
    expect(suaDong(d, { item_name: 'Xăng RON95' }).vat_amount).toBe(19_854)
    const tay = napDong({ ...l, quantity: null, unit_price: null, amount: 50_000, vat_exempt: true, vat_rate: null, vat_amount: 0 })
    expect(goiDong(tay)).toMatchObject({ amount: 50_000, vat_exempt: true, vat_amount: 0 })
    expect(suaDong(tay, { quantity: 2 }).amount).toBe(50_000)
  })
})

describe('Gợi ý % thuế và dòng mới', () => {
  it('chưa từng dùng mức nào thì để trống', () => {
    expect(moi()).toMatchObject({ vat_exempt: false, vat_rate: null, vat_amount: null })
    expect(goiYThue([], [])).toEqual([{ vat_exempt: true, vat_rate: null }])
  })
  it('lấy mức của dòng trên, chưa có thì lấy mức dùng gần nhất', () => {
    const ganDay = [{ vat_exempt: false, vat_rate: 8 }, { vat_exempt: false, vat_rate: 10 }]
    expect(dongMoi([], ganDay, TK).vat_rate).toBe(8)
    expect(dongMoi([suaDong(moi(), { vat_rate: 5, account_code: '5113' })], ganDay, TK)).toMatchObject({ vat_rate: 5, account_code: '5113' })
    expect(dongMoi([suaDong(moi(), { vat_exempt: true })], ganDay, TK)).toMatchObject({ vat_exempt: true, vat_rate: null, vat_amount: 0 })
    expect(goiYThue([suaDong(moi(), { vat_rate: 5 })], ganDay).map((x) => x.vat_rate)).toEqual([8, 10, 5, null])
  })
  it('nhận ra dòng trống', () => {
    expect(dongTrong(moi())).toBe(true)
    expect(dongTrong(dongMoi([], [{ vat_exempt: true, vat_rate: null }], TK))).toBe(true)
    expect(dongTrong(suaDong(moi(), { item_name: 'A' }))).toBe(false)
  })
})

describe('Trạng thái thanh toán', () => {
  it('phân loại và đếm ngày quá hạn', () => {
    expect(trangThaiTT({ paid: 0, remaining: 10 })).toBe('chua')
    expect(trangThaiTT({ paid: 5, remaining: 5 })).toBe('mot-phan')
    expect(trangThaiTT({ paid: 10, remaining: 0 })).toBe('xong')
    expect(ngayQuaHan({ remaining: 5, due_date: '2026-02-27' }, '2026-03-01')).toBe(2)
    expect(ngayQuaHan({ remaining: 5, due_date: '2026-03-01' }, '2026-03-01')).toBe(0)
    expect(ngayQuaHan({ remaining: 0, due_date: '2026-01-01' }, '2026-03-01')).toBe(0)
  })
})
