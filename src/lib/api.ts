import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'
import type {
  Account, AuditLog, BackupFile, Ben, CashBook, CheckBooks, Dashboard, DebtDetail, DebtRow, Invoice, InvoiceInput, InvoiceRow, Kenh, LoaiHoaDon,
  LoaiKhoanNo, LoaiPhieu, MucThue, OpenItems, OpeningBalance, Partner, PartnerRow, SaveResult, SearchHit, Settings, TrungHoaDon, Voucher, VoucherInput,
} from './types'

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  return data as T
}

export const api = {
  claimMembership: () => rpc<boolean>('claim_membership'),
  nextDocNo: (loai: LoaiPhieu | 'BH' | 'MH') => rpc<string>('next_doc_no', { p_type: loai }),
  nextPartnerCode: (kind: 'customer' | 'supplier') => rpc<string>('next_partner_code', { p_kind: kind }),

  getVoucher: (id: string) => rpc<Voucher | null>('get_voucher', { p_id: id }),
  saveVoucher: (p: VoucherInput) => rpc<SaveResult>('save_voucher', { p }),
  deleteVoucher: (id: string) => rpc<{ warnings: string[] }>('delete_voucher', { p_id: id }),

  getInvoice: (id: string) => rpc<Invoice | null>('get_invoice', { p_id: id }),
  saveInvoice: (p: InvoiceInput) => rpc<SaveResult>('save_invoice', { p }),
  deleteInvoice: (id: string) => rpc<{ warnings: string[] }>('delete_invoice', { p_id: id }),
  findDuplicate: (kind: LoaiHoaDon, taxCode: string, series: string, invoiceNo: string, exclude?: string) =>
    rpc<TrungHoaDon | null>('find_duplicate_invoice', { p_kind: kind, p_tax_code: taxCode, p_series: series, p_invoice_no: invoiceNo, p_exclude: exclude ?? null }),

  openItems: (ben: Ben, partner: string, voucher?: string) => rpc<OpenItems>('open_items', { p_side: ben, p_partner: partner, p_voucher: voucher ?? null }),
  applyAdvances: (p: { side: Ben; partner_id: string; targets: { target_type: LoaiKhoanNo; target_id: string; amount: number }[] }) => rpc('apply_advances', { p }),
  removeAllocation: (id: string) => rpc('remove_allocation', { p_id: id }),

  saveOpening: (rows: { account_code: string; partner_id: string | null; debit: number; credit: number; due_date?: string | null }[]) =>
    rpc('save_opening_balances', { p: rows }),
  search: (q: string) => rpc<SearchHit[]>('search_all', { p_q: q }),
  checkBooks: () => rpc<CheckBooks>('check_books'),
  exportBackup: () => rpc<BackupFile>('export_backup'),
  importBackup: (f: BackupFile) => rpc<{ vouchers: number; invoices: number; partners: number }>('import_backup', { p: f }),

  async savePartner(p: Partial<Partner> & { code: string; name: string }): Promise<Partner> {
    const { id, code, name, is_customer = false, is_supplier = false, tax_code = '', address = '', phone = '', email = '', contact_person = '', note = '', is_active = true } = p
    const row = { code, name, is_customer, is_supplier, tax_code, address, phone, email, contact_person, note, is_active }
    const q = id ? supabase.from('partners').update(row).eq('id', id) : supabase.from('partners').insert(row)
    const { data, error } = await q.select().single()
    if (error) throw error
    return data as Partner
  },
  async deletePartner(id: string) {
    const { error } = await supabase.from('partners').delete().eq('id', id)
    if (error) throw error
  },
  async saveAccount(a: Account, moi: boolean) {
    const row = { name: a.name, parent_code: a.parent_code || null, is_active: a.is_active }
    const { error } = moi ? await supabase.from('accounts').insert({ code: a.code, ...row }) : await supabase.from('accounts').update(row).eq('code', a.code)
    if (error) throw error
  },
  async deleteAccount(code: string) {
    const { error } = await supabase.from('accounts').delete().eq('code', code)
    if (error) throw error
  },
  async saveSettings(s: Partial<Settings>) {
    const { error } = await supabase.from('company_settings').update(s).eq('id', 1)
    if (error) throw error
  },
}

// ----- Đọc dữ liệu (react-query). Mọi số dư do database tính từ chứng từ. -----
const LAU = 5 * 60_000

export const useSettings = () => useQuery({
  queryKey: ['settings'], staleTime: LAU,
  queryFn: async () => {
    const { data, error } = await supabase.from('company_settings').select('*').eq('id', 1).single()
    if (error) throw error
    return data as Settings
  },
})
export const useAccounts = () => useQuery({
  queryKey: ['accounts'], staleTime: LAU,
  queryFn: async () => {
    const { data, error } = await supabase.from('accounts').select('code,name,parent_code,is_active').order('code')
    if (error) throw error
    return data as Account[]
  },
})
export const usePartners = () => useQuery({ queryKey: ['partners'], queryFn: () => rpc<PartnerRow[]>('partner_list'), staleTime: 60_000 })
export const useOpeningBalances = () => useQuery({
  queryKey: ['opening'],
  queryFn: async () => {
    const ds: OpeningBalance[] = []
    for (let tu = 0; ; tu += 1000) {
      const { data, error } = await supabase.from('opening_balances').select('id,account_code,partner_id,debit,credit,due_date').order('id').range(tu, tu + 999)
      if (error) throw error
      ds.push(...(data as OpeningBalance[]))
      if (data.length < 1000) return ds
    }
  },
})
export const useCashBook = (kenh: Kenh, tu: string, den: string, taiKhoan?: string | null) => useQuery({
  queryKey: ['cash-book', kenh, tu, den, taiKhoan ?? null], placeholderData: keepPreviousData,
  queryFn: () => rpc<CashBook>('cash_book', { p_channel: kenh, p_from: tu, p_to: den, p_account: taiKhoan ?? null }),
})
export const useInvoices = (kind: LoaiHoaDon, tu: string, den: string) => useQuery({
  queryKey: ['invoices', kind, tu, den], placeholderData: (cu, q) => (q?.queryKey[1] === kind ? cu : undefined),
  queryFn: () => rpc<InvoiceRow[]>('invoice_list', { p_kind: kind, p_from: tu, p_to: den }),
})
export const useVoucher = (id?: string | null) => useQuery({ queryKey: ['voucher', id], enabled: !!id, staleTime: 0, gcTime: 0, refetchOnWindowFocus: false, queryFn: () => api.getVoucher(id!) })
export const useInvoice = (id?: string | null) => useQuery({ queryKey: ['invoice', id], enabled: !!id, staleTime: 0, gcTime: 0, refetchOnWindowFocus: false, queryFn: () => api.getInvoice(id!) })
/** Xem nhanh dưới danh sách. Khóa riêng để màn sửa chứng từ không bao giờ lấy nhầm bản đã tải ở đây. */
export const useXemNhanh = (loai: 'voucher' | 'invoice' | null, id: string) => useQuery({
  queryKey: ['xem-nhanh', loai, id], enabled: !!loai, staleTime: 0, placeholderData: keepPreviousData,
  queryFn: async () => (loai === 'voucher' ? { loai, d: await api.getVoucher(id) as Voucher | Invoice | null } : { loai: 'invoice' as const, d: await api.getInvoice(id) as Voucher | Invoice | null }),
})
export const useRecentVat = (kind: LoaiHoaDon) => useQuery({ queryKey: ['recent-vat', kind], queryFn: () => rpc<MucThue[]>('recent_vat', { p_kind: kind }) })
export const useOpenItems = (ben: Ben | null, partner?: string | null, voucher?: string) => useQuery({
  queryKey: ['open-items', ben, partner, voucher ?? null], enabled: !!ben && !!partner, refetchOnWindowFocus: false, queryFn: () => api.openItems(ben!, partner!, voucher),
})
export const useDebtSummary = (ben: Ben, tu: string, den: string) => useQuery({
  queryKey: ['debt', ben, tu, den], placeholderData: (cu, q) => (q?.queryKey[1] === ben ? cu : undefined),
  queryFn: () => rpc<DebtRow[]>('debt_summary', { p_side: ben, p_from: tu, p_to: den }),
})
export const useDebtDetail = (ben: Ben, partner: string, tu: string, den: string) => useQuery({
  queryKey: ['debt-detail', ben, partner, tu, den], placeholderData: (cu, q) => (q?.queryKey[2] === partner ? cu : undefined),
  queryFn: () => rpc<DebtDetail>('debt_detail', { p_side: ben, p_partner: partner, p_from: tu, p_to: den }),
})
export const useDashboard = (nam: number) => useQuery({ queryKey: ['dashboard', nam], placeholderData: keepPreviousData, queryFn: () => rpc<Dashboard>('dashboard', { p_year: nam }) })
export const useAuditLogs = (trang: number, moiTrang: number, entity: string) => useQuery({
  queryKey: ['audit', trang, moiTrang, entity], placeholderData: keepPreviousData,
  queryFn: async () => {
    let q = supabase.from('audit_logs').select('*', { count: 'exact' }).order('at', { ascending: false })
    if (entity) q = q.eq('entity', entity)
    const { data, error, count } = await q.range(trang * moiTrang, trang * moiTrang + moiTrang - 1)
    if (error) throw error
    return { rows: data as AuditLog[], total: count ?? 0 }
  },
})

/** Dùng cho mọi thao tác ghi: xong thì làm mới toàn bộ số liệu đang hiển thị. */
export function useGhi<TVao, TRa>(fn: (v: TVao) => Promise<TRa>) {
  const qc = useQueryClient()
  return useMutation({ mutationFn: fn, onSettled: () => { void qc.invalidateQueries() } })
}
