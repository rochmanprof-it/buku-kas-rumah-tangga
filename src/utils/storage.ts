import {
  KasTransaction,
  AsetTabungan,
  DebtRecord,
  DebtPayment,
  isCashSavings,
  isPettyCashTopUp,
  isPettyCashReturn,
} from '../types/finance';
import { getDefaultTransactions, getDefaultAset, getDefaultDebts } from '../data/defaultData';
import {
  ensureSupabaseReady,
  getSupabase,
  isSupabaseConfigured,
} from './supabase';

const LOCAL_TX_KEY = 'bukukas_transactions_cache_v1';
const LOCAL_ASET_KEY = 'bukukas_aset_cache_v1';
const LOCAL_DEBTS_KEY = 'bukukas_debts_cache_v1';

function readLocalCache<T>(key: string): T[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : null;
  } catch {
    return null;
  }
}

function writeLocalCache<T>(key: string, data: T[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // Abaikan jika kuota localStorage penuh
  }
}

export interface SyncLoadResult {
  transactions: KasTransaction[];
  asetList: AsetTabungan[];
  debts: DebtRecord[];
  synced: boolean;
  reason: 'ok' | 'not_configured' | 'error';
  errorMessage?: string;
}

export interface SaveSyncResult {
  ok: boolean;
  error?: string;
}

function mapTransactionRow(t: any): KasTransaction {
  return {
    id: t.id,
    tanggal: t.tanggal,
    jenis: t.jenis,
    kategori: t.kategori || '',
    nominal: Number(t.nominal) || 0,
    metodeKas: t.metode_kas || 'Kas Tunai',
    keterangan: t.keterangan || '',
    masukKeAsetId: t.masuk_ke_aset_id || undefined,
    masukKeAsetNama: t.masuk_ke_aset_nama || undefined,
    createdAt: Number(t.created_at) || Date.now(),
  };
}

function mapAsetRow(a: any): AsetTabungan {
  return {
    id: a.id,
    nama: a.nama,
    kategori: a.kategori,
    nominal: Number(a.nominal) || 0,
    institusi: a.institusi || '',
    keterangan: a.keterangan || '',
    updatedAt: Number(a.updated_at) || Number(a.created_at) || Date.now(),
  };
}

function mapDebtRow(d: any): DebtRecord {
  const paymentsList = Array.isArray(d.piutang_utang_payments)
    ? [...d.piutang_utang_payments].sort(
        (a: any, b: any) =>
          (Number(a.created_at) || 0) - (Number(b.created_at) || 0)
      )
    : [];

  const totalBayar = paymentsList.reduce(
    (acc: number, p: any) => acc + (Number(p.nominal) || 0),
    0
  );
  const totalNominal = Number(d.nominal) || 0;
  const sisa = Math.max(0, totalNominal - totalBayar);

  const riwayatPembayaran: DebtPayment[] = paymentsList.map((p: any) => ({
    id: p.id,
    tanggal: p.tanggal,
    nominal: Number(p.nominal) || 0,
    metodeKas: p.metode_kas || 'Bank Transfer',
    keterangan: p.keterangan || undefined,
    kasTransactionId: p.transaction_id || undefined,
  }));

  return {
    id: d.id,
    tipe: d.jenis,
    pihak: d.nama_pihak,
    totalNominal,
    sisaNominal: sisa,
    tanggalMulai: d.tanggal,
    jatuhTempo: d.jatuh_tempo || undefined,
    status: sisa <= 0 ? 'lunas' : d.status || 'belum_lunas',
    keterangan: d.keterangan || '',
    riwayatPembayaran,
    createdAt: Number(d.created_at) || Date.now(),
    updatedAt: Number(d.updated_at) || Date.now(),
  };
}

// ================= LOAD ALL FROM SUPABASE =================
export async function loadAllDataFromStorage(): Promise<SyncLoadResult> {
  const ready = await ensureSupabaseReady();
  if (!ready) {
    return {
      transactions: readLocalCache<KasTransaction>(LOCAL_TX_KEY) ?? getDefaultTransactions(),
      asetList: readLocalCache<AsetTabungan>(LOCAL_ASET_KEY) ?? getDefaultAset(),
      debts: readLocalCache<DebtRecord>(LOCAL_DEBTS_KEY) ?? getDefaultDebts(),
      synced: false,
      reason: 'not_configured',
      errorMessage:
        'Konfigurasi Supabase (VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY) tidak ditemukan di environment deployment.',
    };
  }

  try {
    const client = getSupabase();
    const [txRes, asetRes, debtRes] = await Promise.all([
      client
        .from('kas_transactions')
        .select('*')
        .order('created_at', { ascending: false }),
      client
        .from('aset_tabungan')
        .select('*')
        .order('created_at', { ascending: false }),
      client
        .from('piutang_utang')
        .select('*, piutang_utang_payments (*)')
        .order('created_at', { ascending: false }),
    ]);

    const firstError = txRes.error || asetRes.error || debtRes.error;
    if (firstError) {
      console.error('Supabase load error:', firstError);
      return {
        transactions: readLocalCache<KasTransaction>(LOCAL_TX_KEY) ?? getDefaultTransactions(),
        asetList: readLocalCache<AsetTabungan>(LOCAL_ASET_KEY) ?? getDefaultAset(),
        debts: readLocalCache<DebtRecord>(LOCAL_DEBTS_KEY) ?? getDefaultDebts(),
        synced: false,
        reason: 'error',
        errorMessage: firstError.message || 'Gagal membaca data dari database Supabase.',
      };
    }

    const transactions = (txRes.data || []).map(mapTransactionRow);
    const asetList = (asetRes.data || []).map(mapAsetRow);
    const debts = (debtRes.data || []).map(mapDebtRow);

    writeLocalCache(LOCAL_TX_KEY, transactions);
    writeLocalCache(LOCAL_ASET_KEY, asetList);
    writeLocalCache(LOCAL_DEBTS_KEY, debts);

    return {
      transactions,
      asetList,
      debts,
      synced: true,
      reason: 'ok',
    };
  } catch (err: any) {
    console.error('Supabase connection exception:', err);
    return {
      transactions: readLocalCache<KasTransaction>(LOCAL_TX_KEY) ?? getDefaultTransactions(),
      asetList: readLocalCache<AsetTabungan>(LOCAL_ASET_KEY) ?? getDefaultAset(),
      debts: readLocalCache<DebtRecord>(LOCAL_DEBTS_KEY) ?? getDefaultDebts(),
      synced: false,
      reason: 'error',
      errorMessage: err?.message || 'Tidak dapat terhubung ke server Supabase.',
    };
  }
}

// ================= TRANSAKSI =================
export async function loadTransactions(): Promise<KasTransaction[]> {
  const ready = await ensureSupabaseReady();
  if (!ready) {
    return readLocalCache<KasTransaction>(LOCAL_TX_KEY) ?? getDefaultTransactions();
  }
  try {
    const { data, error } = await getSupabase()
      .from('kas_transactions')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Failed to load transactions:', error);
      return readLocalCache<KasTransaction>(LOCAL_TX_KEY) ?? getDefaultTransactions();
    }

    if (!data || data.length === 0) return [];
    const mapped = data.map(mapTransactionRow);
    writeLocalCache(LOCAL_TX_KEY, mapped);
    return mapped;
  } catch (err) {
    console.error('Failed to load transactions:', err);
    return readLocalCache<KasTransaction>(LOCAL_TX_KEY) ?? getDefaultTransactions();
  }
}

export async function saveTransactions(
  transactions: KasTransaction[]
): Promise<SaveSyncResult> {
  writeLocalCache(LOCAL_TX_KEY, transactions);

  const ready = await ensureSupabaseReady();
  if (!ready || !isSupabaseConfigured()) {
    return { ok: false, error: 'Supabase belum dikonfigurasi' };
  }

  try {
    if (transactions.length === 0) return { ok: true };

    const payload = transactions.map((t) => ({
      id: t.id,
      tanggal: t.tanggal,
      jenis: t.jenis,
      kategori: t.kategori || '',
      nominal: t.nominal,
      metode_kas: t.metodeKas || 'Kas Tunai',
      keterangan: t.keterangan || null,
      masuk_ke_aset_id: t.masukKeAsetId || null,
      masuk_ke_aset_nama: t.masukKeAsetNama || null,
      created_at: t.createdAt || Date.now(),
    }));

    const { error } = await getSupabase()
      .from('kas_transactions')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      console.error('Failed to save transactions:', error);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    console.error('Failed to save transactions:', err);
    return { ok: false, error: err?.message || 'Gagal menyimpan transaksi ke Supabase' };
  }
}

export async function deleteTransactionInSupabase(id: string): Promise<SaveSyncResult> {
  const ready = await ensureSupabaseReady();
  if (!ready || !isSupabaseConfigured()) {
    return { ok: false, error: 'Supabase belum dikonfigurasi' };
  }
  try {
    const { error } = await getSupabase()
      .from('kas_transactions')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Gagal menghapus transaksi di Supabase:', error);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    console.error('Error deleting transaction:', err);
    return { ok: false, error: err?.message || 'Gagal menghapus transaksi' };
  }
}

// ================= ASET / TABUNGAN =================
export async function loadAset(): Promise<AsetTabungan[]> {
  const ready = await ensureSupabaseReady();
  if (!ready) {
    return readLocalCache<AsetTabungan>(LOCAL_ASET_KEY) ?? getDefaultAset();
  }
  try {
    const { data, error } = await getSupabase()
      .from('aset_tabungan')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Failed to load aset:', error);
      return readLocalCache<AsetTabungan>(LOCAL_ASET_KEY) ?? getDefaultAset();
    }

    if (!data || data.length === 0) return [];
    const mapped = data.map(mapAsetRow);
    writeLocalCache(LOCAL_ASET_KEY, mapped);
    return mapped;
  } catch (err) {
    console.error('Failed to load aset:', err);
    return readLocalCache<AsetTabungan>(LOCAL_ASET_KEY) ?? getDefaultAset();
  }
}

export async function saveAset(asetList: AsetTabungan[]): Promise<SaveSyncResult> {
  writeLocalCache(LOCAL_ASET_KEY, asetList);

  const ready = await ensureSupabaseReady();
  if (!ready || !isSupabaseConfigured()) {
    return { ok: false, error: 'Supabase belum dikonfigurasi' };
  }

  try {
    if (asetList.length === 0) return { ok: true };

    const payload = asetList.map((a: any) => {
      const createdAt = (a.createdAt ?? a.updatedAt ?? Date.now()) as number;

      return {
        id: a.id,
        nama: a.nama,
        kategori: a.kategori || 'lainnya',
        nominal: a.nominal,
        institusi: a.institusi || null,
        keterangan: a.keterangan || null,
        created_at: createdAt,
        updated_at: a.updatedAt || Date.now(),
      };
    });

    const { error } = await getSupabase()
      .from('aset_tabungan')
      .upsert(payload, { onConflict: 'id' });

    if (error) {
      console.error('Failed to save aset:', error);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    console.error('Failed to save aset:', err);
    return { ok: false, error: err?.message || 'Gagal menyimpan aset ke Supabase' };
  }
}

export async function deleteAsetInSupabase(id: string): Promise<SaveSyncResult> {
  const ready = await ensureSupabaseReady();
  if (!ready || !isSupabaseConfigured()) {
    return { ok: false, error: 'Supabase belum dikonfigurasi' };
  }
  try {
    const { error } = await getSupabase()
      .from('aset_tabungan')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Gagal menghapus aset di Supabase:', error);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    console.error('Gagal menghapus aset:', err);
    return { ok: false, error: err?.message || 'Gagal menghapus aset' };
  }
}

// ================= UTANG / PIUTANG =================
export async function loadDebts(): Promise<DebtRecord[]> {
  const ready = await ensureSupabaseReady();
  if (!ready) {
    return readLocalCache<DebtRecord>(LOCAL_DEBTS_KEY) ?? getDefaultDebts();
  }
  try {
    const { data, error } = await getSupabase()
      .from('piutang_utang')
      .select(`
        *,
        piutang_utang_payments (*)
      `)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Failed to load debts:', error);
      return readLocalCache<DebtRecord>(LOCAL_DEBTS_KEY) ?? getDefaultDebts();
    }

    if (!data || data.length === 0) return [];
    const mapped = data.map(mapDebtRow);
    writeLocalCache(LOCAL_DEBTS_KEY, mapped);
    return mapped;
  } catch (err) {
    console.error('Failed to load debts:', err);
    return readLocalCache<DebtRecord>(LOCAL_DEBTS_KEY) ?? getDefaultDebts();
  }
}

export async function saveDebts(debts: DebtRecord[]): Promise<SaveSyncResult> {
  writeLocalCache(LOCAL_DEBTS_KEY, debts);

  const ready = await ensureSupabaseReady();
  if (!ready || !isSupabaseConfigured()) {
    return { ok: false, error: 'Supabase belum dikonfigurasi' };
  }

  try {
    if (debts.length === 0) return { ok: true };

    const client = getSupabase();
    const payloadDebts = debts.map((d) => ({
      id: d.id,
      jenis: d.tipe,
      nama_pihak: d.pihak,
      nominal: d.totalNominal,
      tanggal: d.tanggalMulai,
      jatuh_tempo: d.jatuhTempo || null,
      status: d.status || 'belum_lunas',
      keterangan: d.keterangan || null,
      created_at: d.createdAt || Date.now(),
      updated_at: d.updatedAt || Date.now(),
    }));

    const { error: debtErr } = await client
      .from('piutang_utang')
      .upsert(payloadDebts, { onConflict: 'id' });

    if (debtErr) {
      console.error('Failed to save debts:', debtErr);
      return { ok: false, error: debtErr.message };
    }

    const payloadPayments: Array<{
      id: string;
      item_id: string;
      tanggal: string;
      nominal: number;
      metode_kas: string | null;
      keterangan: string | null;
      transaction_id: string | null;
      created_at: number;
      updated_at: number;
    }> = [];

    for (const d of debts) {
      const legacyPayments = (d as DebtRecord & { payments?: any[] }).payments;
      const list =
        d.riwayatPembayaran && d.riwayatPembayaran.length > 0
          ? d.riwayatPembayaran
          : legacyPayments || [];

      for (const p of list) {
        payloadPayments.push({
          id: p.id,
          item_id: d.id,
          tanggal: p.tanggal,
          nominal: p.nominal,
          metode_kas: p.metodeKas || null,
          keterangan: p.keterangan || null,
          transaction_id: p.kasTransactionId || p.transactionId || null,
          created_at: p.createdAt || Date.now(),
          updated_at: Date.now(),
        });
      }
    }

    if (payloadPayments.length > 0) {
      const { error: payErr } = await client
        .from('piutang_utang_payments')
        .upsert(payloadPayments, { onConflict: 'id' });

      if (payErr) {
        console.error('Failed to save debt payments:', payErr);
        return { ok: false, error: payErr.message };
      }
    }

    return { ok: true };
  } catch (err: any) {
    console.error('Failed to save debts:', err);
    return { ok: false, error: err?.message || 'Gagal menyimpan utang/piutang ke Supabase' };
  }
}

export async function deleteDebtPaymentByTransactionId(
  kasTransactionId: string
): Promise<void> {
  const ready = await ensureSupabaseReady();
  if (!ready || !isSupabaseConfigured()) return;
  try {
    const { error } = await getSupabase()
      .from('piutang_utang_payments')
      .delete()
      .eq('transaction_id', kasTransactionId);

    if (error) {
      console.error('Gagal menghapus riwayat pembayaran di Supabase:', error);
    }
  } catch (err) {
    console.error('Gagal menghapus riwayat pembayaran:', err);
  }
}

export async function deleteDebtInSupabase(id: string): Promise<SaveSyncResult> {
  const ready = await ensureSupabaseReady();
  if (!ready || !isSupabaseConfigured()) {
    return { ok: false, error: 'Supabase belum dikonfigurasi' };
  }
  try {
    const client = getSupabase();
    await client.from('piutang_utang_payments').delete().eq('item_id', id);

    const { error } = await client
      .from('piutang_utang')
      .delete()
      .eq('id', id);

    if (error) {
      console.error('Gagal menghapus utang/piutang di Supabase:', error);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err: any) {
    console.error('Gagal menghapus utang/piutang:', err);
    return { ok: false, error: err?.message || 'Gagal menghapus utang/piutang' };
  }
}

export async function replaceAllDataInSupabase(
  transactions: KasTransaction[],
  asetList: AsetTabungan[],
  debts: DebtRecord[]
): Promise<SaveSyncResult> {
  writeLocalCache(LOCAL_TX_KEY, transactions);
  writeLocalCache(LOCAL_ASET_KEY, asetList);
  writeLocalCache(LOCAL_DEBTS_KEY, debts);

  const ready = await ensureSupabaseReady();
  if (!ready || !isSupabaseConfigured()) {
    return { ok: false, error: 'Supabase belum dikonfigurasi' };
  }

  try {
    const client = getSupabase();
    await Promise.all([
      client.from('kas_transactions').delete().neq('id', '__never__'),
      client.from('aset_tabungan').delete().neq('id', '__never__'),
      client.from('piutang_utang_payments').delete().neq('id', '__never__'),
      client.from('piutang_utang').delete().neq('id', '__never__'),
    ]);

    const [txRes, asetRes, debtRes] = await Promise.all([
      saveTransactions(transactions),
      saveAset(asetList),
      saveDebts(debts),
    ]);

    const firstError = txRes.error || asetRes.error || debtRes.error;
    return firstError ? { ok: false, error: firstError } : { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Gagal mereset data di Supabase' };
  }
}

// ================= REALTIME SUBSCRIPTION =================
export function subscribeToSupabaseChanges(onRemoteChange: () => void): () => void {
  if (!isSupabaseConfigured()) return () => {};

  const client = getSupabase();
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;

  const scheduleRefresh = () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      onRemoteChange();
    }, 350);
  };

  const channel = client
    .channel('bukukas-realtime-sync')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'kas_transactions' },
      scheduleRefresh
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'aset_tabungan' },
      scheduleRefresh
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'piutang_utang' },
      scheduleRefresh
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'piutang_utang_payments' },
      scheduleRefresh
    )
    .subscribe();

  return () => {
    if (debounceTimer) clearTimeout(debounceTimer);
    client.removeChannel(channel);
  };
}

// ================= EKSPOR CSV =================
export function exportTransactionsCSV(transactions: KasTransaction[]): void {
  const headers = ['No', 'Tanggal', 'Jenis', 'Kategori', 'Nominal (Rp)', 'Metode Kas', 'Keterangan', 'Info Khusus'];
  const rows = transactions.map((t, index) => {
    let info = '';
    if (t.masukKeAsetNama) info = `Masuk ke Tabungan: ${t.masukKeAsetNama}`;
    return [
      index + 1,
      t.tanggal,
      t.jenis === 'pemasukan' ? 'Pemasukan' : 'Pengeluaran',
      `"${(t.kategori || '').replace(/"/g, '""')}"`,
      t.nominal,
      `"${(t.metodeKas || '').replace(/"/g, '""')}"`,
      `"${(t.keterangan || '').replace(/"/g, '""')}"`,
      `"${info.replace(/"/g, '""')}"`
    ];
  });
  const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `buku_kas_rumah_tangga_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function exportPettyCashCSV(transactions: KasTransaction[]): void {
  const headers = ['No', 'Tanggal', 'Tipe Mutasi', 'Kategori', 'Keterangan', 'Sumber / Metode', 'Masuk Petty Cash (Rp)', 'Keluar Petty Cash (Rp)'];
  const rows = transactions.map((t, index) => {
    const isTopUp = isPettyCashTopUp(t);
    const isReturn = isPettyCashReturn(t);
    const tipeLabel = isTopUp
      ? 'Isi Petty Cash (Tarik Tunai)'
      : isReturn
      ? 'Setor ke Rekening Bank'
      : t.jenis === 'pemasukan'
      ? 'Pemasukan Tunai'
      : 'Belanja Tunai (Pengeluaran)';
    const masukNominal = isTopUp || (!isReturn && t.jenis === 'pemasukan') ? t.nominal : 0;
    const keluarNominal = isReturn || (!isTopUp && t.jenis === 'pengeluaran') ? t.nominal : 0;

    return [
      index + 1,
      t.tanggal,
      `"${tipeLabel}"`,
      `"${(t.kategori || '').replace(/"/g, '""')}"`,
      `"${(t.keterangan || '').replace(/"/g, '""')}"`,
      `"${(t.metodeKas || '').replace(/"/g, '""')}"`,
      masukNominal,
      keluarNominal,
    ];
  });
  const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `petty_cash_rumah_tangga_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function exportAsetCSV(asetList: AsetTabungan[]): void {
  const headers = ['No', 'Kelompok', 'Nama Aset / Tabungan', 'Kategori', 'Nominal (Rp)', 'Institusi / Tempat Simpan', 'Keterangan'];
  const rows = asetList.map((a, index) => [
    index + 1,
    isCashSavings(a.kategori) ? 'Tabungan Cash' : 'Aset & Logam Mulia',
    `"${(a.nama || '').replace(/"/g, '""')}"`,
    a.kategori,
    a.nominal,
    `"${(a.institusi || '').replace(/"/g, '""')}"`,
    `"${(a.keterangan || '').replace(/"/g, '""')}"`
  ]);
  const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `daftar_aset_tabungan_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function exportDebtsCSV(debts: DebtRecord[]): void {
  const headers = ['No', 'Tipe', 'Pihak / Nama', 'Total Nominal (Rp)', 'Sisa (Rp)', 'Tanggal Mulai', 'Jatuh Tempo', 'Status', 'Keterangan'];
  const rows = debts.map((d, index) => [
    index + 1,
    d.tipe === 'utang' ? 'Utang (Kita Bayar)' : 'Piutang (Kita Tagih)',
    `"${(d.pihak || '').replace(/"/g, '""')}"`,
    d.totalNominal,
    d.sisaNominal,
    d.tanggalMulai,
    d.jatuhTempo || '-',
    d.status === 'lunas' ? 'LUNAS' : 'BELUM LUNAS',
    `"${(d.keterangan || '').replace(/"/g, '""')}"`
  ]);
  const csvContent = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `daftar_utang_piutang_${new Date().toISOString().slice(0, 10)}.csv`);
  document.body.appendChild(link);
  link.click();
  link.remove();
}