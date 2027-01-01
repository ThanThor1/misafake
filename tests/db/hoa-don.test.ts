import { beforeEach, describe, expect, it } from 'vitest'
import { Db, taoDb } from './helper'

let db: Db, A: string, B: string
beforeEach(async () => {
  db = await taoDb()
  A = await db.doiTuong('KH00001', 'Khách A', 'kh')
  B = await db.doiTuong('NCC00001', 'Nhà cung cấp B', 'ncc', '0101234567')
})
const D = '2026-03-10'
const hd = (id: string, amount: number) => ({ allocations: [{ target_type: 'invoice', target_id: id, amount }] })

describe('Hóa đơn', () => {
  it('giữ đúng tiền hàng, tiền thuế người dùng sửa đè', async () => {
    const h = await db.hoaDon('purchase', B, D, [], { lines: [
      { item_name: 'Xăng', unit: 'lít', quantity: 10.5, unit_price: 18909.09, amount: 198_545, vat_rate: 10, vat_amount: 19_855, account_code: '6422', vat_account: '1331' },
      { item_name: 'Phí', amount: 50_000, vat_exempt: true, vat_rate: null, vat_amount: 0, account_code: '6422', vat_account: '1331' }] })
    const i = await db.rpc('get_invoice', { p_id: h.id })
    expect(i).toMatchObject({ subtotal: 248_545, vat_total: 19_855, total: 268_400 })
    const but = await db.admin(`select account_code, debit::int d, credit::int c from journal_lines where invoice_id = $1 order by line_no`, [h.id])
    expect(but).toEqual([{ account_code: '331', d: 0, c: 268_400 }, { account_code: '6422', d: 248_545, c: 0 }, { account_code: '1331', d: 19_855, c: 0 }])
  })
  it('thanh toán ngay ghi thẳng vào sổ quỹ, không tạo công nợ', async () => {
    await db.hoaDon('sale', A, D, [[2, 1_000_000, 8]], { payment_method: 'cash', payment_account: '1111' })
    expect(await db.quy()).toBe(2_160_000)
    expect(await db.congNo('receivable', A)).toBeUndefined()
  })
  it('dòng chiết khấu âm vẫn cân Nợ Có', async () => {
    const h = await db.hoaDon('sale', A, D, [], { lines: [
      { item_name: 'Hàng', amount: 1_000_000, vat_rate: 10, vat_amount: 100_000, account_code: '5111', vat_account: '33311' },
      { item_name: 'Chiết khấu', amount: -200_000, vat_rate: 10, vat_amount: -20_000, account_code: '5118', vat_account: '33311' }] })
    expect((await db.rpc('get_invoice', { p_id: h.id })).total).toBe(880_000)
    expect((await db.rpc('check_books')).unbalanced).toBe(0)
  })
  it('không xóa được hóa đơn đã có thanh toán, không giảm tổng dưới số đã trả', async () => {
    const h = await db.hoaDon('sale', A, D, [[1, 1_000_000, 10]])
    await db.phieu('PT', 'collect_invoice', D, '1111', '131', 600_000, { partner_id: A, ...hd(h.id, 600_000) })
    await expect(db.rpc('delete_invoice', { p_id: h.id })).rejects.toThrow(/đã có thanh toán \(PT00001\)/)
    await expect(db.hoaDon('sale', A, D, [[1, 100_000, 10]], { id: h.id, doc_no: h.doc_no })).rejects.toThrow(/đã được thanh toán/)
    await expect(db.hoaDon('sale', A, D, [[1, 1_000_000, 10]], { id: h.id, doc_no: h.doc_no, payment_method: 'cash', payment_account: '1111' })).rejects.toThrow(/không đổi được/)
  })
  it('phát hiện hóa đơn trùng MST + ký hiệu + số', async () => {
    await db.hoaDon('purchase', B, D, [[1, 100_000, 8]], { tax_code: '0101234567', series: '1C26TAA', invoice_no: '00000123' })
    const q = (mst: string, so: string) => db.rpc('find_duplicate_invoice', { p_kind: 'purchase', p_tax_code: mst, p_series: '1C26TAA', p_invoice_no: so })
    expect(await q('0101234567', '123')).toMatchObject({ doc_no: 'MH00001' })
    expect(await q('0109999999', '123')).toBeNull()
    expect(await q('0101234567', '124')).toBeNull()
  })
  it('gợi ý mức thuế dùng gần nhất, hóa đơn cũ giữ nguyên mức đã lưu', async () => {
    const cu = await db.hoaDon('sale', A, D, [[1, 100_000, 10]])
    await db.hoaDon('sale', A, D, [[1, 100_000, 8]])
    expect((await db.rpc('recent_vat', { p_kind: 'sale' })).map((x: any) => x.vat_rate)).toEqual([8, 10])
    expect((await db.rpc('get_invoice', { p_id: cu.id })).lines[0].vat_rate).toBe(10)
  })
})

describe('Số chứng từ', () => {
  it('tự tăng, sửa được, không trùng', async () => {
    const a = await db.phieu('PT', 'other_in', D, '1111', '711', 1000)
    const b = await db.phieu('PT', 'other_in', D, '1111', '711', 1000, { auto_no: false, doc_no: 'PT00010' })
    expect([a.doc_no, b.doc_no, await db.rpc('next_doc_no', { p_type: 'PT' })]).toEqual(['PT00001', 'PT00010', 'PT00011'])
    await expect(db.phieu('PT', 'other_in', D, '1111', '711', 1000, { auto_no: false, doc_no: 'pt00001' })).rejects.toThrow(/đã tồn tại/)
  })
})
