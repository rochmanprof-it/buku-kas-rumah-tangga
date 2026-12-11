/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { 
  Wallet, 
  ArrowUpRight, 
  ArrowDownRight, 
  Plus, 
  Search, 
  Download, 
  Edit2, 
  Trash2, 
  RotateCcw, 
  ReceiptText, 
  Calendar,
  PiggyBank,
  Coins,
  TrendingUp,
  Landmark,
  Building,
  CheckCircle2,
  ArrowRight,
  HandCoins,
  BadgeAlert,
  Clock,
  Check,
  Tag,
  X,
  Banknote,
  ArrowRightLeft,
  ChevronDown,
  RefreshCw,
  ExternalLink,
  Eye,
  EyeOff,
  MoreVertical,
  Home,
  BookOpen,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import {
  KasTransaction,
  AsetTabungan,
  DebtRecord,
  TransactionType,
  DebtType,
  AsetGroupType,
  GoldPriceSnapshot,
  isCashSavings,
  METODE_PETTY_CASH,
  isPettyCashTopUp,
  isPettyCashReturn,
  isPettyCashTransfer,
  isPettyCashLedgerEntry,
  calculateCashMetrics
} from './types/finance';
import {
  loadAllDataFromStorage,
  saveTransactions,
  deleteTransactionInSupabase,
  saveAset,
  deleteAsetInSupabase,
  saveDebts,
  deleteDebtInSupabase,
  deleteDebtPaymentByTransactionId,
  replaceAllDataInSupabase,
  subscribeToSupabaseChanges,
  exportTransactionsCSV,
  exportPettyCashCSV,
  exportAsetCSV,
  exportDebtsCSV
} from './utils/storage';
import { isSupabaseConfigured } from './utils/supabase';
import { getDefaultTransactions, getDefaultAset, getDefaultDebts } from './data/defaultData';
import { formatRupiah, formatDateIndo, formatDateShort, getCurrentMonthKey, getMonthNameIndo } from './utils/formatters';
import {
  loadCachedGoldPrices,
  saveCachedGoldPrices,
  loadGoldMetaMap,
  saveGoldMetaOverride,
  removeGoldMetaOverride,
  getAssetEstimatedSellValue,
  fetchLiveGoldPrices,
  GoldMetaMap,
  AssetSellValuation,
} from './utils/goldValuation';
import { TransactionModal } from './components/TransactionModal';
import { PettyCashTransferModal, PettyCashTransferMode } from './components/PettyCashTransferModal';
import { AsetModal } from './components/AsetModal';
import { DebtModal } from './components/DebtModal';
import { DebtPaymentModal } from './components/DebtPaymentModal';
import { JualAsetModal, JualAsetSubmitPayload } from './components/JualAsetModal';
import { CashflowDonutChart } from './components/CashflowDonutChart';

type ActiveViewTab = 'kas' | 'petty_cash' | 'aset' | 'utang_piutang';

const DOA_REZEKI_LIST = [
  {
    judul: 'Doa Memohon Rezeki Halal & Berkah',
    sumber: 'HR. Ibnu Majah',
    arab: 'اَللّٰهُمَّ إِنِّي أَسْأَلُكَ عِلْمًا نَافِعًا، وَرِزْقًا طَيِّبًا، وَعَمَلًا مُتَقَبَّلًا',
    latin: "Allāhumma innī as'aluka 'ilman nāfi'an, wa rizqan ṭayyiban, wa 'amalan mutaqabbalan.",
    arti: 'Ya Allah, sungguh aku memohon kepada-Mu ilmu yang bermanfaat, rezeki yang baik (halal), dan amal yang diterima.',
    ringkas: 'Ya Allah, karuniakanlah rezeki yang baik, halal, dan penuh berkah.',
  },
  {
    judul: 'Doa Kecukupan Rezeki & Bebas Utang',
    sumber: 'HR. Tirmidzi',
    arab: 'اَللّٰهُمَّ اكْفِنِي بِحَلَالِكَ عَنْ حَرَامِكَ، وَأَغْنِنِي بِفَضْلِكَ عَمَّنْ سِوَاكَ',
    latin: "Allāhummakfinī biḥalālika 'an ḥarāmik, wa aghninī bifaḍlika 'amman siwāk.",
    arti: 'Ya Allah, cukupkanlah aku dengan rezeki halal-Mu sehingga terhindar dari yang haram, dan kayakanlah aku dengan karunia-Mu dari selain-Mu.',
    ringkas: 'Ya Allah, cukupkanlah kami dengan rezeki halal-Mu dan lapangkan urusan kami.',
  },
  {
    judul: 'Doa Memohon Kebaikan & Kelapangan Rezeki',
    sumber: 'QS. Al-Qashash: 24',
    arab: 'رَبِّ إِنِّي لِمَا أَنْزَلْتَ إِلَيَّ مِنْ خَيْرٍ فَقِيرٌ',
    latin: 'Rabbi innī limā anzalta ilayya min khairin faqīr.',
    arti: 'Ya Tuhanku, sesungguhnya aku sangat memerlukan sesuatu kebaikan (rezeki) yang Engkau turunkan kepadaku.',
    ringkas: 'Ya Tuhanku, sesungguhnya aku sangat membutuhkan kebaikan yang Engkau turunkan.',
  },
];

export default function App() {
  const [transactions, setTransactions] = useState<KasTransaction[]>([]);
  const [asetList, setAsetList] = useState<AsetTabungan[]>([]);
  const [debts, setDebts] = useState<DebtRecord[]>([]);
  
  // Navigation View Tab: 'kas' | 'aset' | 'utang_piutang'
  const [activeTab, setActiveTab] = useState<ActiveViewTab>('kas');

  // Filters for Kas
  const [filterType, setFilterType] = useState<'semua' | 'pemasukan' | 'pengeluaran' | 'petty_cash' | 'tabungan' | 'utang' | 'piutang'>('semua');
  const [selectedMonth, setSelectedMonth] = useState<string>('semua');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('semua');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Filters for Petty Cash
  const [pettyCashFilter, setPettyCashFilter] = useState<'semua' | 'belanja' | 'isi' | 'setor'>('semua');
  const [pettyCashMonth, setPettyCashMonth] = useState<string>('semua');
  const [pettyCashSearchQuery, setPettyCashSearchQuery] = useState<string>('');
  const [selectedPettyCashCategory, setSelectedPettyCashCategory] = useState<string | null>(null);

  // Filters for Utang & Piutang
  const [debtFilter, setDebtFilter] = useState<'semua' | 'utang' | 'piutang' | 'belum_lunas' | 'lunas'>('semua');
  const [debtSearchQuery, setDebtSearchQuery] = useState<string>('');

  // Modals for Transactions CRUD
  const [isTxModalOpen, setIsTxModalOpen] = useState(false);
  const [editingTransaction, setEditingTransaction] = useState<KasTransaction | null>(null);
  const [defaultModalType, setDefaultModalType] = useState<TransactionType>('pengeluaran');
  const [defaultModalMetodeKas, setDefaultModalMetodeKas] = useState<string>('Bank Transfer');
  const [prefilledAsetId, setPrefilledAsetId] = useState<string | undefined>(undefined);

  // Modal for Petty Cash Transfer (Isi Petty Cash / Setor ke Bank)
  const [isPettyCashModalOpen, setIsPettyCashModalOpen] = useState(false);
  const [pettyCashTransferMode, setPettyCashTransferMode] = useState<PettyCashTransferMode>('isi');
  const [editingPettyCashTransfer, setEditingPettyCashTransfer] = useState<KasTransaction | null>(null);

  // Filters & State for Aset & Tabungan
  const [asetFilter, setAsetFilter] = useState<'semua' | 'cash' | 'aset'>('semua');
  const [defaultAsetGroup, setDefaultAsetGroup] = useState<AsetGroupType>('cash');

  // Modals for Aset CRUD
  const [isAsetModalOpen, setIsAsetModalOpen] = useState(false);
  const [editingAset, setEditingAset] = useState<AsetTabungan | null>(null);

  // Modal for Jual Aset
  const [isJualModalOpen, setIsJualModalOpen] = useState(false);
  const [assetToSell, setAssetToSell] = useState<AsetTabungan | null>(null);
  const [saleNotification, setSaleNotification] = useState<{
    message: string;
    type: 'untung' | 'rugi' | 'impas';
  } | null>(null);

  // Modals for Utang & Piutang CRUD
  const [isDebtModalOpen, setIsDebtModalOpen] = useState(false);
  const [editingDebt, setEditingDebt] = useState<DebtRecord | null>(null);
  const [defaultDebtType, setDefaultDebtType] = useState<DebtType>('utang');

  // Modal for Catat Pembayaran Utang / Piutang
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [activeDebtForPayment, setActiveDebtForPayment] = useState<DebtRecord | null>(null);

  // Delete Confirmation States
  const [deletingTxId, setDeletingTxId] = useState<string | null>(null);
  const [deletingAsetId, setDeletingAsetId] = useState<string | null>(null);
  const [deletingDebtId, setDeletingDebtId] = useState<string | null>(null);

  // Dropdown & Privacy Controls (ala BYOND BSI / BRImo)
  const [hideBalances, setHideBalances] = useState(false);
  const [isTotalKasDropdownOpen, setIsTotalKasDropdownOpen] = useState(false);
  const totalKasDropdownRef = useRef<HTMLDivElement | null>(null);
  const [isQuickAddMenuOpen, setIsQuickAddMenuOpen] = useState(false);
  const quickAddMenuRef = useRef<HTMLDivElement | null>(null);
  const [isHeroMoreMenuOpen, setIsHeroMoreMenuOpen] = useState(false);
  const heroMoreMenuRef = useRef<HTMLDivElement | null>(null);
  const [isSavingsDropdownOpen, setIsSavingsDropdownOpen] = useState(false);
  const savingsDropdownRef = useRef<HTMLDivElement | null>(null);
  const [isKasActionsMenuOpen, setIsKasActionsMenuOpen] = useState(false);
  const kasActionsMenuRef = useRef<HTMLDivElement | null>(null);
  const historySectionRef = useRef<HTMLDivElement | null>(null);
  const [isDoaModalOpen, setIsDoaModalOpen] = useState(false);
  const [doaIndex, setDoaIndex] = useState(0);

  // Live Gold & Silver Prices (Antam, UBS, Galeri 24, Perak) & Weight/Brand Meta
  const [goldPrices, setGoldPrices] = useState<GoldPriceSnapshot | null>(() => loadCachedGoldPrices());
  const [isLoadingGoldPrices, setIsLoadingGoldPrices] = useState(false);
  const [goldPriceError, setGoldPriceError] = useState<string | null>(null);
  const [isEditingManualGold, setIsEditingManualGold] = useState(false);
  const [manualAntamSell, setManualAntamSell] = useState('');
  const [manualUbsSell, setManualUbsSell] = useState('');
  const [manualG24Sell, setManualG24Sell] = useState('');
  const [manualPerakSell, setManualPerakSell] = useState('');
  const [goldMetaMap, setGoldMetaMap] = useState<GoldMetaMap>(() => loadGoldMetaMap());

  // Status sinkronisasi Supabase & guard agar initial fetch tidak menimpa database
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const [isSyncingSupabase, setIsSyncingSupabase] = useState(false);
  const hasHydratedRef = useRef(false);
  const txDirtyRef = useRef(false);
  const asetDirtyRef = useRef(false);
  const debtDirtyRef = useRef(false);

  // Close all dropdown menus on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (totalKasDropdownRef.current && !totalKasDropdownRef.current.contains(target)) {
        setIsTotalKasDropdownOpen(false);
      }
      if (quickAddMenuRef.current && !quickAddMenuRef.current.contains(target)) {
        setIsQuickAddMenuOpen(false);
      }
      if (heroMoreMenuRef.current && !heroMoreMenuRef.current.contains(target)) {
        setIsHeroMoreMenuOpen(false);
      }
      if (savingsDropdownRef.current && !savingsDropdownRef.current.contains(target)) {
        setIsSavingsDropdownOpen(false);
      }
      if (kasActionsMenuRef.current && !kasActionsMenuRef.current.contains(target)) {
        setIsKasActionsMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Auto-fetch live gold & silver prices on mount when cache is empty, stale, or missing silver quote
  useEffect(() => {
    let active = true;
    const cached = loadCachedGoldPrices();
    const isStale =
      !cached ||
      Date.now() - cached.fetchedAt > 15 * 60 * 1000 ||
      (!cached.perak && !cached.isManualOverride);
    if (!isStale) return;

    setIsLoadingGoldPrices(true);
    setGoldPriceError(null);
    fetchLiveGoldPrices(false)
      .then((snapshot) => {
        if (!active) return;
        setGoldPrices(snapshot);
      })
      .catch((err) => {
        if (!active) return;
        setGoldPriceError(err instanceof Error ? err.message : 'Gagal memuat harga emas & perak hari ini.');
      })
      .finally(() => {
        if (active) setIsLoadingGoldPrices(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleRefreshGoldPrices = async () => {
    setIsLoadingGoldPrices(true);
    setGoldPriceError(null);
    try {
      const snapshot = await fetchLiveGoldPrices(true);
      setGoldPrices(snapshot);
    } catch (err) {
      setGoldPriceError(err instanceof Error ? err.message : 'Gagal memperbarui harga emas & perak.');
    } finally {
      setIsLoadingGoldPrices(false);
    }
  };

  const handleOpenManualGoldEditor = () => {
    setManualAntamSell(goldPrices?.antam?.sellPerGram ? goldPrices.antam.sellPerGram.toString() : '');
    setManualUbsSell(goldPrices?.ubs?.sellPerGram ? goldPrices.ubs.sellPerGram.toString() : '');
    setManualG24Sell(goldPrices?.galeri24?.sellPerGram ? goldPrices.galeri24.sellPerGram.toString() : '');
    setManualPerakSell(goldPrices?.perak?.sellPerGram ? goldPrices.perak.sellPerGram.toString() : '');
    setIsEditingManualGold((prev) => !prev);
  };

  const handleSaveManualGoldPrices = (e: React.FormEvent) => {
    e.preventDefault();
    const antamSell = parseInt(manualAntamSell.replace(/[^0-9]/g, ''), 10) || 0;
    const ubsSell = parseInt(manualUbsSell.replace(/[^0-9]/g, ''), 10) || 0;
    const g24Sell = parseInt(manualG24Sell.replace(/[^0-9]/g, ''), 10) || 0;
    const perakSell = parseInt(manualPerakSell.replace(/[^0-9]/g, ''), 10) || 0;

    if (antamSell <= 0 || ubsSell <= 0 || g24Sell <= 0) {
      setGoldPriceError('Masukkan harga jual (buyback) per gram > 0 untuk Antam, UBS, dan Galeri 24.');
      return;
    }

    const todayStr = new Date().toISOString().split('T')[0];
    const manualSnapshot: GoldPriceSnapshot = {
      antam: {
        brand: 'antam',
        label: 'Antam',
        buyPerGram: goldPrices?.antam?.buyPerGram || antamSell,
        sellPerGram: antamSell,
      },
      ubs: {
        brand: 'ubs',
        label: 'UBS',
        buyPerGram: goldPrices?.ubs?.buyPerGram || ubsSell,
        sellPerGram: ubsSell,
      },
      galeri24: {
        brand: 'galeri24',
        label: 'Galeri 24 (G24)',
        buyPerGram: goldPrices?.galeri24?.buyPerGram || g24Sell,
        sellPerGram: g24Sell,
      },
      perak:
        perakSell > 0
          ? {
              label: 'Perak (Silver)',
              buyPerGram: goldPrices?.perak?.buyPerGram || perakSell,
              sellPerGram: perakSell,
            }
          : goldPrices?.perak,
      priceDate: todayStr,
      fetchedAt: Date.now(),
      sources: [{ title: 'Input Harga Manual Pengguna', uri: '' }],
      isManualOverride: true,
    };

    saveCachedGoldPrices(manualSnapshot);
    setGoldPrices(manualSnapshot);
    setGoldPriceError(null);
    setIsEditingManualGold(false);
  };

  // Sinkronisasi awal & realtime dari Supabase
  const refreshFromSupabase = async (silent = false) => {
    if (txDirtyRef.current || asetDirtyRef.current || debtDirtyRef.current) {
      return;
    }
    if (!silent) {
      setIsSyncingSupabase(true);
    }
    try {
      const result = await loadAllDataFromStorage();
      setTransactions(result.transactions);
      setAsetList(result.asetList);
      setDebts(result.debts);
      hasHydratedRef.current = true;

      if (!result.synced) {
        setSyncWarning(
          result.errorMessage ||
            'Aplikasi belum tersinkron dengan Supabase. Periksa Environment Variables di Vercel.'
        );
      } else {
        setSyncWarning(null);
      }
    } finally {
      if (!silent) {
        setIsSyncingSupabase(false);
      }
    }
  };

  useEffect(() => {
    let active = true;
    let unsubscribeRealtime = () => {};

    async function initSync() {
      await refreshFromSupabase(false);
      if (!active) return;

      unsubscribeRealtime = subscribeToSupabaseChanges(() => {
        if (active) {
          refreshFromSupabase(true);
        }
      });
    }

    initSync();

    const handleWindowFocus = () => {
      if (hasHydratedRef.current) {
        refreshFromSupabase(true);
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible' && hasHydratedRef.current) {
        refreshFromSupabase(true);
      }
    };

    window.addEventListener('focus', handleWindowFocus);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      active = false;
      unsubscribeRealtime();
      window.removeEventListener('focus', handleWindowFocus);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Sync ke Supabase / Local Storage hanya ketika ada perubahan oleh pengguna
  useEffect(() => {
    if (!hasHydratedRef.current || !txDirtyRef.current) return;
    txDirtyRef.current = false;
    saveTransactions(transactions).then((res) => {
      if (!res.ok && isSupabaseConfigured() && res.error) {
        setSyncWarning(`Gagal menyinkronkan transaksi ke Supabase: ${res.error}`);
      }
    });
  }, [transactions]);

  useEffect(() => {
    if (!hasHydratedRef.current || !asetDirtyRef.current) return;
    asetDirtyRef.current = false;
    saveAset(asetList).then((res) => {
      if (!res.ok && isSupabaseConfigured() && res.error) {
        setSyncWarning(`Gagal menyinkronkan aset & tabungan ke Supabase: ${res.error}`);
      }
    });
  }, [asetList]);

  useEffect(() => {
    if (!hasHydratedRef.current || !debtDirtyRef.current) return;
    debtDirtyRef.current = false;
    saveDebts(debts).then((res) => {
      if (!res.ok && isSupabaseConfigured() && res.error) {
        setSyncWarning(`Gagal menyinkronkan utang & piutang ke Supabase: ${res.error}`);
      }
    });
  }, [debts]);

  // Unique list of months
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach(t => {
      if (t.tanggal && t.tanggal.length >= 7) {
        set.add(t.tanggal.slice(0, 7));
      }
    });
    return Array.from(set).sort().reverse();
  }, [transactions]);

  // Calculations dataset (scoped to selected month or all)
  const calculationDataset = selectedMonth === 'semua' 
    ? transactions 
    : transactions.filter(t => t.tanggal.startsWith(selectedMonth));

  // 1. Saldo Kas Rekening (Bank) & Petty Cash (Cash di Tangan)
  const cashMetrics = useMemo(() => calculateCashMetrics(calculationDataset), [calculationDataset]);
  const allTimeCashMetrics = useMemo(() => calculateCashMetrics(transactions), [transactions]);

  const totalPemasukan = cashMetrics.totalPemasukanRiil;
  const totalPengeluaran = cashMetrics.totalPengeluaranRiil;
  const saldoKasBank = cashMetrics.saldoKasBank;
  const saldoPettyCash = cashMetrics.saldoPettyCash;
  const saldoKas = cashMetrics.totalSaldoKas;

  // Petty Cash metrics scoped to Petty Cash tab period filter
  const pettyCashPeriodDataset = useMemo(() => {
    const base = pettyCashMonth === 'semua'
      ? transactions
      : transactions.filter(t => t.tanggal.startsWith(pettyCashMonth));
    return base.filter(isPettyCashLedgerEntry);
  }, [transactions, pettyCashMonth]);

  const pettyCashMetrics = useMemo(() => {
    const raw = pettyCashMonth === 'semua'
      ? transactions
      : transactions.filter(t => t.tanggal.startsWith(pettyCashMonth));
    return calculateCashMetrics(raw);
  }, [transactions, pettyCashMonth]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    transactions.forEach((t) => {
      if (t.kategori && t.kategori.trim()) {
        set.add(t.kategori.trim());
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id-ID'));
  }, [transactions]);

  const pettyCashCategoryBreakdown = useMemo(() => {
    const map = new Map<string, { total: number; items: KasTransaction[] }>();
    let totalSpent = 0;
    for (const t of pettyCashPeriodDataset) {
      if (!isPettyCashTransfer(t) && t.jenis === 'pengeluaran' && t.metodeKas === METODE_PETTY_CASH) {
        const cat = t.kategori || 'Lain-lain';
        const existing = map.get(cat) || { total: 0, items: [] };
        existing.total += t.nominal;
        existing.items.push(t);
        map.set(cat, existing);
        totalSpent += t.nominal;
      }
    }
    return Array.from(map.entries())
      .map(([kategori, data]) => ({
        kategori,
        total: data.total,
        persen: totalSpent > 0 ? (data.total / totalSpent) * 100 : 0,
        items: data.items.sort(
          (a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime() || b.createdAt - a.createdAt
        ),
      }))
      .sort((a, b) => b.total - a.total);
  }, [pettyCashPeriodDataset]);

  const activePettyCashCategoryDetail = useMemo(() => {
    if (!selectedPettyCashCategory) return null;
    return pettyCashCategoryBreakdown.find((item) => item.kategori === selectedPettyCashCategory) || null;
  }, [pettyCashCategoryBreakdown, selectedPettyCashCategory]);

  // Total pengeluaran yang dialirkan masuk ke tabungan
  const totalMasukTabungan = useMemo(() => {
    return calculationDataset
      .filter(t => t.jenis === 'pengeluaran' && t.masukKeAsetId)
      .reduce((sum, t) => sum + t.nominal, 0);
  }, [calculationDataset]);

  // 2. Pemisahan Tabungan Cash vs Aset & Logam Mulia (dengan Estimasi Jual Emas Hari Ini)
  const cashSavingsItems = useMemo(() => {
    return asetList.filter(a => isCashSavings(a.kategori));
  }, [asetList]);

  const physicalAssetsItems = useMemo(() => {
    return asetList.filter(a => !isCashSavings(a.kategori));
  }, [asetList]);

  const assetValuations = useMemo(() => {
    const map: Record<string, AssetSellValuation> = {};
    for (const aset of asetList) {
      map[aset.id] = getAssetEstimatedSellValue(aset, goldPrices, goldMetaMap);
    }
    return map;
  }, [asetList, goldPrices, goldMetaMap]);

  const totalTabunganCash = useMemo(() => {
    return cashSavingsItems.reduce((sum, a) => sum + a.nominal, 0);
  }, [cashSavingsItems]);

  const totalAsetLogamMulia = useMemo(() => {
    return physicalAssetsItems.reduce(
      (sum, a) => sum + (assetValuations[a.id]?.displayNominal ?? a.nominal),
      0
    );
  }, [physicalAssetsItems, assetValuations]);

  const goldValuationSummary = useMemo(() => {
    let totalPurchase = 0;
    let totalSellEstimate = 0;
    let liveGoldCount = 0;

    for (const a of physicalAssetsItems) {
      const val = assetValuations[a.id];
      if (val?.isGoldAsset && val.isLiveGoldEstimate) {
        totalPurchase += val.purchaseNominal;
        totalSellEstimate += val.displayNominal;
        liveGoldCount += 1;
      }
    }

    return {
      hasLiveGold: liveGoldCount > 0,
      unrealizedPnL: totalSellEstimate - totalPurchase,
      unrealizedPct:
        totalPurchase > 0 ? ((totalSellEstimate - totalPurchase) / totalPurchase) * 100 : 0,
    };
  }, [physicalAssetsItems, assetValuations]);

  const totalAset = totalTabunganCash + totalAsetLogamMulia;

  // 3. Total Utang (Kewajiban belum dibayar)
  const totalSisaUtang = useMemo(() => {
    return debts
      .filter(d => d.tipe === 'utang' && d.status === 'belum_lunas')
      .reduce((sum, d) => sum + d.sisaNominal, 0);
  }, [debts]);

  // 4. Total Piutang (Uang kita yang belum kembali)
  const totalSisaPiutang = useMemo(() => {
    return debts
      .filter(d => d.tipe === 'piutang' && d.status === 'belum_lunas')
      .reduce((sum, d) => sum + d.sisaNominal, 0);
  }, [debts]);

  // Total Kekayaan Bersih (Kas + Tabungan + Piutang - Utang)
  const totalKekayaanBersih = saldoKas + totalAset + totalSisaPiutang - totalSisaUtang;

  // Filtered transactions for the Buku Kas table
  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      if (filterType === 'pemasukan' && (t.jenis !== 'pemasukan' || isPettyCashTransfer(t))) return false;
      if (filterType === 'pengeluaran' && (t.jenis !== 'pengeluaran' || isPettyCashTransfer(t))) return false;
      if (filterType === 'petty_cash' && !isPettyCashLedgerEntry(t)) return false;
      if (filterType === 'tabungan' && (!t.masukKeAsetId || t.jenis !== 'pengeluaran')) return false;
      if (filterType === 'utang' && (t.terkaitDebtTipe !== 'utang')) return false;
      if (filterType === 'piutang' && (t.terkaitDebtTipe !== 'piutang')) return false;
      
      if (selectedMonth !== 'semua' && !t.tanggal.startsWith(selectedMonth)) return false;
      if (selectedCategoryFilter !== 'semua' && (t.kategori || 'Lain-lain') !== selectedCategoryFilter) return false;
      
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const ketMatch = (t.keterangan || '').toLowerCase().includes(q);
        const katMatch = (t.kategori || '').toLowerCase().includes(q);
        const metMatch = (t.metodeKas || '').toLowerCase().includes(q);
        const astMatch = (t.masukKeAsetNama || '').toLowerCase().includes(q);
        const debtMatch = (t.terkaitDebtPihak || '').toLowerCase().includes(q);
        const tglMatch = (t.tanggal || '').includes(q);
        if (!ketMatch && !katMatch && !metMatch && !astMatch && !debtMatch && !tglMatch) return false;
      }
      return true;
    }).sort((a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime() || b.createdAt - a.createdAt);
  }, [transactions, filterType, selectedMonth, selectedCategoryFilter, searchQuery]);

  // Filtered transactions for the Petty Cash ledger
  const allPettyCashTransactions = useMemo(() => {
    return transactions.filter(isPettyCashLedgerEntry);
  }, [transactions]);

  const filteredPettyCashTransactions = useMemo(() => {
    return pettyCashPeriodDataset.filter(t => {
      if (pettyCashFilter === 'belanja' && (isPettyCashTransfer(t) || t.jenis !== 'pengeluaran')) return false;
      if (pettyCashFilter === 'isi' && !isPettyCashTopUp(t) && (isPettyCashTransfer(t) || t.jenis !== 'pemasukan')) return false;
      if (pettyCashFilter === 'setor' && !isPettyCashReturn(t)) return false;

      if (pettyCashSearchQuery.trim()) {
        const q = pettyCashSearchQuery.toLowerCase();
        const ketMatch = (t.keterangan || '').toLowerCase().includes(q);
        const katMatch = (t.kategori || '').toLowerCase().includes(q);
        const tglMatch = (t.tanggal || '').includes(q);
        if (!ketMatch && !katMatch && !tglMatch) return false;
      }
      return true;
    }).sort((a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime() || b.createdAt - a.createdAt);
  }, [pettyCashPeriodDataset, pettyCashFilter, pettyCashSearchQuery]);

  // Filtered debts
  const filteredDebts = useMemo(() => {
    return debts.filter(d => {
      if (debtFilter === 'utang' && d.tipe !== 'utang') return false;
      if (debtFilter === 'piutang' && d.tipe !== 'piutang') return false;
      if (debtFilter === 'belum_lunas' && d.status !== 'belum_lunas') return false;
      if (debtFilter === 'lunas' && d.status !== 'lunas') return false;

      if (debtSearchQuery.trim()) {
        const q = debtSearchQuery.toLowerCase();
        const pihakMatch = d.pihak.toLowerCase().includes(q);
        const ketMatch = (d.keterangan || '').toLowerCase().includes(q);
        if (!pihakMatch && !ketMatch) return false;
      }
      return true;
    }).sort((a, b) => {
      if (a.status !== b.status) {
        return a.status === 'belum_lunas' ? -1 : 1;
      }
      return new Date(b.tanggalMulai).getTime() - new Date(a.tanggalMulai).getTime();
    });
  }, [debts, debtFilter, debtSearchQuery]);

  // Transaction CRUD Handlers
  const handleOpenCreateTx = (type: TransactionType, targetAset?: string, metodeKas?: string) => {
    setEditingTransaction(null);
    setDefaultModalType(type);
    setDefaultModalMetodeKas(metodeKas || 'Bank Transfer');
    setPrefilledAsetId(targetAset);
    setIsTxModalOpen(true);
  };

  const handleOpenEditTx = (tx: KasTransaction) => {
    if (isPettyCashTransfer(tx)) {
      setEditingPettyCashTransfer(tx);
      setPettyCashTransferMode(isPettyCashReturn(tx) ? 'setor' : 'isi');
      setIsPettyCashModalOpen(true);
      return;
    }
    setEditingTransaction(tx);
    setDefaultModalType(tx.jenis);
    setDefaultModalMetodeKas(tx.metodeKas || 'Bank Transfer');
    setPrefilledAsetId(tx.masukKeAsetId);
    setIsTxModalOpen(true);
  };

  const handleOpenPettyCashTransfer = (mode: PettyCashTransferMode = 'isi') => {
    setEditingPettyCashTransfer(null);
    setPettyCashTransferMode(mode);
    setIsPettyCashModalOpen(true);
  };

  const handleSaveTransaction = (savedTx: KasTransaction) => {
    const hasAsetChange =
      Boolean(editingTransaction?.masukKeAsetId) ||
      (savedTx.jenis === 'pengeluaran' && Boolean(savedTx.masukKeAsetId));

    // 1. Sinkronisasi saldo Aset/Tabungan jika ada pengeluaran masuk ke tabungan
    if (hasAsetChange) {
      asetDirtyRef.current = true;
      setAsetList(prevAset => {
        let copyAset = [...prevAset];

        if (editingTransaction && editingTransaction.masukKeAsetId) {
          const oldTargetIndex = copyAset.findIndex(a => a.id === editingTransaction.masukKeAsetId);
          if (oldTargetIndex >= 0) {
            copyAset[oldTargetIndex] = {
              ...copyAset[oldTargetIndex],
              nominal: Math.max(copyAset[oldTargetIndex].nominal - editingTransaction.nominal, 0),
              updatedAt: Date.now()
            };
          }
        }

        if (savedTx.jenis === 'pengeluaran' && savedTx.masukKeAsetId) {
          const newTargetIndex = copyAset.findIndex(a => a.id === savedTx.masukKeAsetId);
          if (newTargetIndex >= 0) {
            copyAset[newTargetIndex] = {
              ...copyAset[newTargetIndex],
              nominal: copyAset[newTargetIndex].nominal + savedTx.nominal,
              updatedAt: Date.now()
            };
          }
        }

        return copyAset;
      });
    }

    // 2. Simpan transaksi ke Buku Kas
    txDirtyRef.current = true;
    setTransactions(prev => {
      const index = prev.findIndex(t => t.id === savedTx.id);
      if (index >= 0) {
        const updated = [...prev];
        updated[index] = savedTx;
        return updated;
      } else {
        return [savedTx, ...prev];
      }
    });

    setEditingTransaction(null);
    setPrefilledAsetId(undefined);
  };

  const handleDeleteTransaction = async (id: string) => {
  const txToDelete = transactions.find(t => t.id === id);
  if (!txToDelete) return;

  // 1. Hapus transaksi dari Supabase
  await deleteTransactionInSupabase(id);

  // 2. Kembalikan saldo tabungan jika transaksi masuk ke tabungan
  if (txToDelete.jenis === 'pengeluaran' && txToDelete.masukKeAsetId) {
    asetDirtyRef.current = true;
    setAsetList(prevAset => {
      return prevAset.map(aset => {
        if (aset.id === txToDelete.masukKeAsetId) {
          return {
            ...aset,
            nominal: Math.max(aset.nominal - txToDelete.nominal, 0),
            updatedAt: Date.now()
          };
        }
        return aset;
      });
    });
  }

  // 3. Kembalikan sisa utang/piutang jika transaksi adalah pembayaran
  if (txToDelete.terkaitDebtId) {
    await deleteDebtPaymentByTransactionId(id);
    debtDirtyRef.current = true;
    setDebts(prevDebts => {
      return prevDebts.map(d => {
        if (d.id === txToDelete.terkaitDebtId) {
          const restoredSisa = Math.min(
            d.sisaNominal + txToDelete.nominal,
            d.totalNominal
          );

          return {
            ...d,
            sisaNominal: restoredSisa,
            status: (restoredSisa <= 0 ? 'lunas' : 'belum_lunas') as 'lunas' | 'belum_lunas',
            riwayatPembayaran: (d.riwayatPembayaran || []).filter(
              p => p.kasTransactionId !== txToDelete.id
            ),
            updatedAt: Date.now()
          };
        }
        return d;
      });
    });
  }

  // 4. Hapus dari state React & cache lokal
  txDirtyRef.current = true;
  setTransactions(prev => prev.filter(t => t.id !== id));

  setDeletingTxId(null);
};

  // Aset & Tabungan CRUD Handlers
  const handleOpenCreateAset = (group: AsetGroupType = 'cash') => {
    setEditingAset(null);
    setDefaultAsetGroup(group);
    setIsAsetModalOpen(true);
  };

  const handleOpenEditAset = (aset: AsetTabungan) => {
    setEditingAset(aset);
    setDefaultAsetGroup(isCashSavings(aset.kategori) ? 'cash' : 'aset');
    setIsAsetModalOpen(true);
  };

  const handleSaveAset = (savedAset: AsetTabungan) => {
    if (savedAset.kategori === 'emas' || savedAset.kategori === 'perak') {
      const nextMeta = saveGoldMetaOverride(savedAset.id, {
        merekEmas: savedAset.kategori === 'emas' ? savedAset.merekEmas : undefined,
        beratGram: savedAset.beratGram,
      });
      setGoldMetaMap(nextMeta);
    } else {
      setGoldMetaMap(removeGoldMetaOverride(savedAset.id));
    }

    asetDirtyRef.current = true;
    setAsetList(prev => {
      const index = prev.findIndex(a => a.id === savedAset.id);
      if (index >= 0) {
        const updated = [...prev];
        updated[index] = savedAset;
        return updated;
      } else {
        return [savedAset, ...prev];
      }
    });
  };

  const handleDeleteAset = async (id: string) => {
    // 1. Hapus dari Supabase
    await deleteAsetInSupabase(id);

    // 2. Hapus metadata emas & state React
    setGoldMetaMap(removeGoldMetaOverride(id));
    asetDirtyRef.current = true;
    setAsetList(prev => prev.filter(a => a.id !== id));

    setDeletingAsetId(null);
  };

  // Handler Jual Aset / Logam Mulia
  const handleOpenJualAset = (aset: AsetTabungan) => {
    setAssetToSell(aset);
    setIsJualModalOpen(true);
  };

  const handleExecuteJualAset = async (payload: JualAsetSubmitPayload) => {
    const {
      aset,
      hargaJual,
      selisihUntungRugi,
      persentaseUntungRugi,
      tujuanHasil,
      targetTabunganId,
      targetTabunganNama,
      tanggal,
      metodeKas,
      keteranganTambahan,
      isJualSebagian,
      sisaNilaiBukuAset,
    } = payload;

    const untungRugiText = selisihUntungRugi > 0
      ? `Untung ${formatRupiah(selisihUntungRugi)} (+${persentaseUntungRugi.toFixed(1)}%)`
      : selisihUntungRugi < 0
      ? `Rugi ${formatRupiah(Math.abs(selisihUntungRugi))} (${persentaseUntungRugi.toFixed(1)}%)`
      : 'Impas / Modal Balik';

    const porsiDesc = isJualSebagian ? ' [Jual Sebagian]' : '';
    const destDesc = tujuanHasil === 'tabungan' ? ` → Masuk ke ${targetTabunganNama || 'Tabungan'}` : ' → Masuk ke Kas';
    const detailTambahan = keteranganTambahan ? ` (${keteranganTambahan})` : '';

    const txKeterangan = `Hasil Jual ${aset.nama}${porsiDesc} · ${untungRugiText}${destDesc}${detailTambahan}`;

    // 1. Catat transaksi pemasukan di buku kas
    const newTx: KasTransaction = {
      id: `tx-jual-${Date.now()}`,
      tanggal,
      jenis: 'pemasukan',
      kategori: 'Penjualan Aset / Investasi',
      nominal: hargaJual,
      keterangan: txKeterangan,
      metodeKas,
      masukKeAsetId: tujuanHasil === 'tabungan' ? targetTabunganId : undefined,
      masukKeAsetNama: tujuanHasil === 'tabungan' ? targetTabunganNama : undefined,
      createdAt: Date.now(),
    };

    txDirtyRef.current = true;
    setTransactions(prev => [newTx, ...prev]);

    // 2. Update atau lepas kepemilikan aset yang dijual
    asetDirtyRef.current = true;
    if (isJualSebagian && sisaNilaiBukuAset > 0) {
      const updatedAset: AsetTabungan = {
        ...aset,
        nominal: sisaNilaiBukuAset,
        updatedAt: Date.now(),
      };
      setAsetList(prev => prev.map(a => a.id === aset.id ? updatedAset : a));
    } else {
      await deleteAsetInSupabase(aset.id);
      setGoldMetaMap(removeGoldMetaOverride(aset.id));
      setAsetList(prev => prev.filter(a => a.id !== aset.id));
    }

    // 3. Jika hasil penjualan masuk ke pos tabungan cash tertentu
    if (tujuanHasil === 'tabungan' && targetTabunganId) {
      asetDirtyRef.current = true;
      setAsetList(prev => {
        return prev.map(a => {
          if (a.id === targetTabunganId) {
            return {
              ...a,
              nominal: a.nominal + hargaJual,
              updatedAt: Date.now(),
            };
          }
          return a;
        });
      });
    }

    // 4. Tampilkan pesan feedback notifikasi
    setSaleNotification({
      message: `Aset "${aset.nama}" berhasil dijual seharga ${formatRupiah(hargaJual)}! Realisasi: ${untungRugiText}. Hasil penjualan masuk ke ${tujuanHasil === 'tabungan' ? targetTabunganNama : 'Kas Operasional'}.`,
      type: selisihUntungRugi > 0 ? 'untung' : selisihUntungRugi < 0 ? 'rugi' : 'impas',
    });

    setTimeout(() => {
      setSaleNotification(null);
    }, 7000);
  };

  // Utang & Piutang CRUD Handlers
  const handleOpenCreateDebt = (type: DebtType) => {
    setEditingDebt(null);
    setDefaultDebtType(type);
    setIsDebtModalOpen(true);
  };

  const handleOpenEditDebt = (debt: DebtRecord) => {
    setEditingDebt(debt);
    setDefaultDebtType(debt.tipe);
    setIsDebtModalOpen(true);
  };

  const handleSaveDebt = (savedDebt: DebtRecord) => {
    debtDirtyRef.current = true;
    setDebts(prev => {
      const index = prev.findIndex(d => d.id === savedDebt.id);
      if (index >= 0) {
        const updated = [...prev];
        updated[index] = savedDebt;
        return updated;
      } else {
        return [savedDebt, ...prev];
      }
    });
  };

  const handleDeleteDebt = async (id: string) => {
  // 1. Hapus utang/piutang dan pembayaran terkait dari Supabase
  await deleteDebtInSupabase(id);

  // 2. Hapus dari state React & cache lokal
  debtDirtyRef.current = true;
  setDebts(prev => prev.filter(d => d.id !== id));

  setDeletingDebtId(null);
};

  // CATAT PEMBAYARAN UTANG / PIUTANG (MENGURANGI / MENAMBAH KAS)
  const handleOpenPayment = (debt: DebtRecord) => {
    setActiveDebtForPayment(debt);
    setIsPaymentModalOpen(true);
  };

  const handleExecutePayment = (
    debtId: string, 
    nominal: number, 
    tanggal: string, 
    metodeKas: string, 
    keterangan: string
  ) => {
    const debt = debts.find(d => d.id === debtId);
    if (!debt) return;

    const txId = `tx-debt-${Date.now()}`;
    const paymentId = `pay-${Date.now()}`;

    const newTx: KasTransaction = {
      id: txId,
      tanggal,
      jenis: debt.tipe === 'utang' ? 'pengeluaran' : 'pemasukan',
      kategori: debt.tipe === 'utang' ? 'Pembayaran Utang' : 'Penerimaan Piutang',
      nominal,
      keterangan: keterangan || (debt.tipe === 'utang' ? `Bayar utang ke ${debt.pihak}` : `Terima bayar piutang dari ${debt.pihak}`),
      metodeKas,
      terkaitDebtId: debt.id,
      terkaitDebtTipe: debt.tipe,
      terkaitDebtPihak: debt.pihak,
      createdAt: Date.now()
    };

    txDirtyRef.current = true;
    setTransactions(prev => [newTx, ...prev]);

    const newSisa = Math.max(debt.sisaNominal - nominal, 0);
    const newStatus: 'belum_lunas' | 'lunas' = newSisa <= 0 ? 'lunas' : 'belum_lunas';

    const paymentObj = {
      id: paymentId,
      tanggal,
      nominal,
      metodeKas,
      keterangan,
      kasTransactionId: txId
    };

    debtDirtyRef.current = true;
    setDebts(prev => {
      return prev.map(d => {
        if (d.id === debtId) {
          const newRiwayat = [...(d.riwayatPembayaran || []), paymentObj];
          return {
            ...d,
            sisaNominal: newSisa,
            status: newStatus,
            riwayatPembayaran: newRiwayat,
            updatedAt: Date.now()
          };
        }
        return d;
      });
    });

    setActiveDebtForPayment(null);
  };

  const handleResetData = async () => {
    if (window.confirm('Apakah Anda yakin ingin memuat kembali contoh data awal (Buku Kas, Petty Cash, Aset, dan Utang Piutang)?')) {
      const defTx = getDefaultTransactions();
      const defAset = getDefaultAset();
      const defDebts = getDefaultDebts();

      setTransactions(defTx);
      setAsetList(defAset);
      setDebts(defDebts);
      setSelectedMonth('semua');
      setFilterType('semua');
      setPettyCashFilter('semua');
      setPettyCashMonth('semua');
      setPettyCashSearchQuery('');
      setDebtFilter('semua');
      setSearchQuery('');
      setDebtSearchQuery('');

      const res = await replaceAllDataInSupabase(defTx, defAset, defDebts);
      if (!res.ok && isSupabaseConfigured() && res.error) {
        setSyncWarning(`Gagal mereset data ke Supabase: ${res.error}`);
      }
    }
  };

  const getAsetIcon = (kategori: string) => {
    switch (kategori) {
      case 'emas':
        return <Coins className="w-5 h-5 text-amber-500" />;
      case 'perak':
        return <Coins className="w-5 h-5 text-slate-500" />;
      case 'investasi':
        return <TrendingUp className="w-5 h-5 text-emerald-600" />;
      case 'deposito':
        return <Landmark className="w-5 h-5 text-blue-600" />;
      case 'kas_fisik':
        return <Wallet className="w-5 h-5 text-emerald-600" />;
      case 'properti':
        return <Building className="w-5 h-5 text-purple-600" />;
      default:
        return <PiggyBank className="w-5 h-5 text-indigo-600" />;
    }
  };

  const getAsetKategoriLabel = (kategori: string) => {
    switch (kategori) {
      case 'emas':
        return 'Logam Mulia / Emas';
      case 'perak':
        return 'Perak / Silver';
      case 'investasi':
        return 'Investasi / Pasar Modal';
      case 'deposito':
        return 'Deposito Bank';
      case 'kas_fisik':
        return 'Kas Tunai Simpanan';
      case 'properti':
        return 'Properti & Tanah';
      case 'tabungan':
        return 'Tabungan Bank';
      default:
        return 'Aset Lainnya';
    }
  };

  const displayRp = (amount: number) => (hideBalances ? 'Rp ••••••' : formatRupiah(amount));

  return (
    <div className="min-h-screen bg-[#F2F6F9] text-slate-800 flex flex-col">
      
      {/* Top Bar Header (Clean 3-Zone Top Bar, static on mobile for 15% sticky cap) */}
      <header className="md:sticky md:top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          
          {/* Zone 1: Single-line Friendly Brand */}
          <button
            type="button"
            onClick={() => setActiveTab('kas')}
            className="flex items-center gap-2.5 shrink-0 cursor-pointer text-left"
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#00A39D] to-[#0B5D59] text-white flex items-center justify-center shadow-xs shrink-0">
              <Wallet className="w-5 h-5" />
            </div>
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
              Buku<span className="text-[#008C86]">Kas</span>
            </span>
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold">
            <button
              type="button"
              onClick={() => setActiveTab('kas')}
              className={`py-5 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'kas'
                  ? 'border-[#009B95] text-[#008C86]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('petty_cash')}
              className={`py-5 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'petty_cash'
                  ? 'border-[#009B95] text-[#008C86]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Uang Tunai
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('aset')}
              className={`py-5 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'aset'
                  ? 'border-[#009B95] text-[#008C86]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Tabungan & Emas
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('utang_piutang')}
              className={`py-5 border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeTab === 'utang_piutang'
                  ? 'border-[#009B95] text-[#008C86]'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Utang & Piutang
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action Dropdown (+ Catat Baru) */}
          <div ref={quickAddMenuRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setIsQuickAddMenuOpen((prev) => !prev)}
              className="px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#009B95] hover:bg-[#00837E] rounded-xl shadow-xs transition-colors cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Catat</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  isQuickAddMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {isQuickAddMenuOpen && (
              <div className="absolute right-0 top-full mt-2 w-60 z-40 bg-white border border-slate-200 rounded-2xl shadow-xl p-2 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setIsQuickAddMenuOpen(false);
                    handleOpenCreateTx('pemasukan', undefined, activeTab === 'petty_cash' ? METODE_PETTY_CASH : 'Bank Transfer');
                  }}
                  className="w-full px-3 py-2.5 text-left text-sm font-semibold text-slate-800 hover:bg-teal-50 hover:text-teal-900 rounded-xl flex items-center gap-2.5 cursor-pointer"
                >
                  <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <ArrowUpRight className="w-4 h-4" />
                  </span>
                  <span>Catat Uang Masuk</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsQuickAddMenuOpen(false);
                    handleOpenCreateTx('pengeluaran', undefined, activeTab === 'petty_cash' ? METODE_PETTY_CASH : 'Bank Transfer');
                  }}
                  className="w-full px-3 py-2.5 text-left text-sm font-semibold text-slate-800 hover:bg-rose-50 hover:text-rose-900 rounded-xl flex items-center gap-2.5 cursor-pointer"
                >
                  <span className="w-7 h-7 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                    <ArrowDownRight className="w-4 h-4" />
                  </span>
                  <span>Catat Pengeluaran</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsQuickAddMenuOpen(false);
                    handleOpenPettyCashTransfer('isi');
                  }}
                  className="w-full px-3 py-2.5 text-left text-sm font-semibold text-slate-800 hover:bg-teal-50 hover:text-teal-900 rounded-xl flex items-center gap-2.5 cursor-pointer"
                >
                  <span className="w-7 h-7 rounded-lg bg-teal-100 text-[#008C86] flex items-center justify-center shrink-0">
                    <Banknote className="w-4 h-4" />
                  </span>
                  <span>Isi Uang Tunai</span>
                </button>

                <div className="my-1 border-t border-slate-100" />

                <button
                  type="button"
                  onClick={() => {
                    setIsQuickAddMenuOpen(false);
                    handleOpenCreateAset('cash');
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl flex items-center gap-2.5 cursor-pointer"
                >
                  <PiggyBank className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Tambah Tabungan / Emas</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsQuickAddMenuOpen(false);
                    handleOpenCreateDebt('utang');
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl flex items-center gap-2.5 cursor-pointer"
                >
                  <HandCoins className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>Catat Utang / Piutang</span>
                </button>
              </div>
            )}
          </div>

        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-10 space-y-5">
        
        {/* Banner Peringatan Sinkronisasi */}
        {syncWarning && (
          <div className="p-4 rounded-2xl border border-amber-300 bg-amber-50 text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <BadgeAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="text-sm leading-relaxed">
                <span className="font-bold block text-amber-950">
                  Penyimpanan Cloud Belum Aktif
                </span>
                <span className="text-xs text-amber-900">
                  {syncWarning}
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
              <button
                type="button"
                onClick={() => refreshFromSupabase(false)}
                disabled={isSyncingSupabase}
                className="px-3.5 py-2 text-xs font-semibold bg-amber-900 hover:bg-amber-800 text-white rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSupabase ? 'animate-spin' : ''}`} />
                <span>{isSyncingSupabase ? 'Menyinkronkan...' : 'Coba Lagi'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSyncWarning(null)}
                className="p-1.5 text-amber-700 hover:text-amber-950 rounded-lg cursor-pointer transition-colors"
                aria-label="Tutup peringatan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Banner Notifikasi Penjualan Aset */}
        {saleNotification && (
          <div className={`p-4 rounded-2xl border flex items-center justify-between gap-3 shadow-xs ${
            saleNotification.type === 'untung'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : saleNotification.type === 'rugi'
              ? 'bg-rose-50 border-rose-200 text-rose-950'
              : 'bg-blue-50 border-blue-200 text-blue-950'
          }`}>
            <div className="flex items-center gap-2.5">
              <div className={`p-2 rounded-xl shrink-0 ${
                saleNotification.type === 'untung' ? 'bg-emerald-200/80 text-emerald-900' : 'bg-rose-200/80 text-rose-900'
              }`}>
                <Tag className="w-4 h-4" />
              </div>
              <span className="text-sm font-medium leading-relaxed">
                {saleNotification.message}
              </span>
            </div>
            <button
              onClick={() => setSaleNotification(null)}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* HERO BALANCE & RINGKASAN RINGKAS (Gaya BYOND BSI & BRImo) */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          
          {/* Kartu Hero Saldo Utama (Teal Gradient ala BYOND BSI) */}
          <div className="lg:col-span-7 bg-gradient-to-br from-[#0A4D4A] via-[#0E6A65] to-[#009B95] text-white rounded-3xl p-5 sm:p-6 shadow-sm flex flex-col justify-between gap-5 relative">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs sm:text-sm font-medium text-teal-100">
                    Total Uang Kas Anda
                  </span>
                  <button
                    type="button"
                    onClick={() => setHideBalances((prev) => !prev)}
                    className="p-1 rounded-lg text-teal-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    title={hideBalances ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
                    aria-label={hideBalances ? 'Tampilkan nominal saldo' : 'Sembunyikan nominal saldo'}
                  >
                    {hideBalances ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                <div className="font-display text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight mt-1.5 text-white">
                  {displayRp(saldoKas)}
                </div>

                <p className="text-xs text-teal-100/90 mt-1.5 tabular-nums">
                  Rekening: <strong className="text-white">{displayRp(saldoKasBank)}</strong>
                  <span className="mx-2 text-teal-200/60">·</span>
                  Tunai: <strong className="text-white">{displayRp(saldoPettyCash)}</strong>
                </p>
              </div>

              {/* Dropdown Rincian Saldo */}
              <div ref={totalKasDropdownRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setIsTotalKasDropdownOpen((prev) => !prev)}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 border border-white/20 rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>Rincian</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                      isTotalKasDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {isTotalKasDropdownOpen && (
                  <div className="absolute right-0 top-full mt-2 w-72 z-40 bg-white text-slate-800 border border-slate-200 rounded-2xl shadow-xl p-4 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="text-xs font-bold text-slate-800">
                        Rincian Uang Kas
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsTotalKasDropdownOpen(false)}
                        className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                          <Landmark className="w-3.5 h-3.5 text-[#008C86]" />
                          <span>Di Rekening Bank</span>
                        </div>
                        <div className={`text-sm font-bold tabular-nums mt-0.5 ${saldoKasBank >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
                          {displayRp(saldoKasBank)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsTotalKasDropdownOpen(false);
                          handleOpenPettyCashTransfer('isi');
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold text-[#008C86] bg-teal-50 hover:bg-teal-100 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Tarik Tunai
                      </button>
                    </div>

                    <div className="p-3 rounded-xl bg-teal-50/70 border border-teal-100 flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold text-teal-900 flex items-center gap-1.5">
                          <Banknote className="w-3.5 h-3.5 text-[#008C86]" />
                          <span>Uang Tunai (Dompet)</span>
                        </div>
                        <div className={`text-sm font-bold tabular-nums mt-0.5 ${saldoPettyCash >= 0 ? 'text-teal-950' : 'text-rose-600'}`}>
                          {displayRp(saldoPettyCash)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setIsTotalKasDropdownOpen(false);
                          setActiveTab('petty_cash');
                        }}
                        className="px-2.5 py-1.5 text-xs font-semibold text-[#008C86] bg-white hover:bg-teal-100 border border-teal-200 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Detail
                      </button>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-500">Kekayaan Bersih</span>
                      <span className="font-bold tabular-nums text-slate-900">
                        {displayRp(totalKekayaanBersih)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 4 Tombol Aksi Cepat (BRImo / BYOND Style) */}
            <div className="grid grid-cols-4 gap-2 sm:gap-3 pt-1">
              <button
                type="button"
                onClick={() => handleOpenCreateTx('pemasukan', undefined, activeTab === 'petty_cash' ? METODE_PETTY_CASH : 'Bank Transfer')}
                className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-1 rounded-2xl bg-white/12 hover:bg-white/22 transition-colors cursor-pointer min-h-[72px]"
              >
                <span className="w-9 h-9 rounded-xl bg-emerald-400 text-emerald-950 flex items-center justify-center shadow-xs">
                  <ArrowUpRight className="w-5 h-5" />
                </span>
                <span className="text-[11px] sm:text-xs font-semibold text-white text-center leading-tight">
                  Uang Masuk
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenCreateTx('pengeluaran', undefined, activeTab === 'petty_cash' ? METODE_PETTY_CASH : 'Bank Transfer')}
                className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-1 rounded-2xl bg-white/12 hover:bg-white/22 transition-colors cursor-pointer min-h-[72px]"
              >
                <span className="w-9 h-9 rounded-xl bg-rose-400 text-white flex items-center justify-center shadow-xs">
                  <ArrowDownRight className="w-5 h-5" />
                </span>
                <span className="text-[11px] sm:text-xs font-semibold text-white text-center leading-tight">
                  Pengeluaran
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleOpenPettyCashTransfer('isi')}
                className="flex flex-col items-center justify-center gap-1.5 py-2.5 px-1 rounded-2xl bg-white/12 hover:bg-white/22 transition-colors cursor-pointer min-h-[72px]"
              >
                <span className="w-9 h-9 rounded-xl bg-amber-300 text-amber-950 flex items-center justify-center shadow-xs">
                  <Banknote className="w-5 h-5" />
                </span>
                <span className="text-[11px] sm:text-xs font-semibold text-white text-center leading-tight">
                  Isi Tunai
                </span>
              </button>

              {/* Dropdown Menu Lainnya */}
              <div ref={heroMoreMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => setIsHeroMoreMenuOpen((prev) => !prev)}
                  className="w-full h-full flex flex-col items-center justify-center gap-1.5 py-2.5 px-1 rounded-2xl bg-white/12 hover:bg-white/22 transition-colors cursor-pointer min-h-[72px]"
                >
                  <span className="w-9 h-9 rounded-xl bg-white/90 text-[#0A4D4A] flex items-center justify-center shadow-xs">
                    <ChevronDown className={`w-5 h-5 transition-transform duration-150 ${isHeroMoreMenuOpen ? 'rotate-180' : ''}`} />
                  </span>
                  <span className="text-[11px] sm:text-xs font-semibold text-white text-center leading-tight">
                    Lainnya
                  </span>
                </button>

                {isHeroMoreMenuOpen && (
                  <div className="absolute right-0 top-full mt-2 w-52 z-40 bg-white text-slate-800 border border-slate-200 rounded-2xl shadow-xl p-1.5 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsHeroMoreMenuOpen(false);
                        handleOpenCreateDebt('utang');
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-rose-50 hover:text-rose-800 rounded-xl flex items-center gap-2 cursor-pointer"
                    >
                      <HandCoins className="w-4 h-4 text-rose-600" />
                      <span>Catat Utang Baru</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsHeroMoreMenuOpen(false);
                        handleOpenCreateDebt('piutang');
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-emerald-50 hover:text-emerald-800 rounded-xl flex items-center gap-2 cursor-pointer"
                    >
                      <HandCoins className="w-4 h-4 text-emerald-600" />
                      <span>Catat Piutang Baru</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsHeroMoreMenuOpen(false);
                        handleOpenCreateAset('cash');
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-blue-50 hover:text-blue-800 rounded-xl flex items-center gap-2 cursor-pointer"
                    >
                      <PiggyBank className="w-4 h-4 text-blue-600" />
                      <span>Tambah Tabungan Cash</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsHeroMoreMenuOpen(false);
                        handleOpenCreateAset('aset');
                      }}
                      className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-800 hover:bg-amber-50 hover:text-amber-800 rounded-xl flex items-center gap-2 cursor-pointer"
                    >
                      <Coins className="w-4 h-4 text-amber-600" />
                      <span>Tambah Emas / Aset</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Pengingat Singkat Doa Rezeki (Tanpa Mengubah Tata Letak) */}
            <div className="border-t border-white/15 pt-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <BookOpen className="w-3.5 h-3.5 text-teal-200 shrink-0" />
                <p className="text-xs text-teal-100/95 truncate">
                  <span className="font-semibold text-white">Doa Rezeki:</span>{' '}
                  {DOA_REZEKI_LIST[doaIndex].ringkas}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsDoaModalOpen(true)}
                className="text-xs font-semibold text-amber-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Baca Doa ›
              </button>
            </div>
          </div>

          {/* 3 Kartu Ringkasan Berwarna di Kanan / Bawah Hero */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
            
            {/* 1. Uang Tunai (Petty Cash) */}
            <div className="bg-gradient-to-br from-teal-50/95 via-white to-emerald-50/85 border border-teal-200/85 rounded-2xl p-4 shadow-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-teal-600 text-white shadow-xs flex items-center justify-center shrink-0">
                  <Banknote className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-teal-800 block">
                    Uang Tunai (Dompet)
                  </span>
                  <div className={`text-lg font-extrabold tabular-nums truncate ${saldoPettyCash >= 0 ? 'text-slate-900' : 'text-rose-600'}`}>
                    {displayRp(saldoPettyCash)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('petty_cash')}
                className="px-3 py-1.5 text-xs font-semibold text-teal-900 bg-teal-100/90 hover:bg-teal-200/80 rounded-xl transition-colors cursor-pointer shrink-0"
              >
                Lihat
              </button>
            </div>

            {/* 2. Tabungan & Emas (Dengan Dropdown Rincian Cash vs Emas) */}
            <div ref={savingsDropdownRef} className="relative bg-gradient-to-br from-sky-50/95 via-white to-indigo-50/85 border border-sky-200/85 rounded-2xl p-4 shadow-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-blue-600 text-white shadow-xs flex items-center justify-center shrink-0">
                  <PiggyBank className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <button
                    type="button"
                    onClick={() => setIsSavingsDropdownOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-800 hover:text-blue-950 cursor-pointer"
                  >
                    <span>Tabungan & Emas</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isSavingsDropdownOpen ? 'rotate-180' : ''}`} />
                  </button>
                  <div className="text-lg font-extrabold tabular-nums text-slate-900 truncate">
                    {displayRp(totalAset)}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('aset')}
                className="px-3 py-1.5 text-xs font-semibold text-blue-900 bg-blue-100/90 hover:bg-blue-200/80 rounded-xl transition-colors cursor-pointer shrink-0"
              >
                Kelola
              </button>

              {isSavingsDropdownOpen && (
                <div className="absolute left-0 right-0 top-full mt-2 z-30 bg-white border border-sky-200 rounded-2xl shadow-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-medium">Tabungan Cash ({cashSavingsItems.length} pos)</span>
                    <span className="font-bold tabular-nums text-blue-700">{displayRp(totalTabunganCash)}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-600 font-medium">Emas & Aset ({physicalAssetsItems.length} pos)</span>
                    <span className="font-bold tabular-nums text-amber-700">{displayRp(totalAsetLogamMulia)}</span>
                  </div>
                  {goldValuationSummary.hasLiveGold && (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-500">Perkiraan selisih jual emas</span>
                      <span className={`font-bold tabular-nums ${goldValuationSummary.unrealizedPnL >= 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                        {goldValuationSummary.unrealizedPnL >= 0 ? '+' : ''}{goldValuationSummary.unrealizedPct.toFixed(1)}%
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. Utang & Piutang */}
            <div className="bg-gradient-to-br from-amber-50/95 via-white to-orange-50/80 border border-amber-200/85 rounded-2xl p-4 shadow-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-white shadow-xs flex items-center justify-center shrink-0">
                  <HandCoins className="w-5 h-5" />
                </div>
                <div className="grid grid-cols-2 gap-3 min-w-0 flex-1">
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-amber-900/80 block">Utang Saya</span>
                    <span className="text-sm font-extrabold tabular-nums text-rose-600 truncate block">
                      {displayRp(totalSisaUtang)}
                    </span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[11px] font-semibold text-amber-900/80 block">Piutang</span>
                    <span className="text-sm font-extrabold tabular-nums text-emerald-700 truncate block">
                      {displayRp(totalSisaPiutang)}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('utang_piutang')}
                className="px-3 py-1.5 text-xs font-semibold text-amber-950 bg-amber-100/90 hover:bg-amber-200/80 rounded-xl transition-colors cursor-pointer shrink-0"
              >
                Atur
              </button>
            </div>

          </div>
        </section>

        {/* VIEW 1: BERANDA / CATATAN BUKU KAS + GRAFIK LINGKARAN */}
        {activeTab === 'kas' && (
          <div className="space-y-5">

            {/* Grafik Lingkaran Pemasukan & Pengeluaran (Rentang Waktu & Per Bulan) */}
            <CashflowDonutChart
              transactions={transactions}
              hideBalances={hideBalances}
              onFilterCategoryInHistory={(kategori, jenis, monthKey) => {
                setFilterType(jenis);
                setSelectedCategoryFilter(kategori);
                if (monthKey) {
                  setSelectedMonth(monthKey);
                }
                historySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            />

            {/* Filter Bar Sederhana Pakai Dropdown */}
            <div ref={historySectionRef} className="scroll-mt-20 bg-gradient-to-br from-white via-[#FAFDFD] to-teal-50/40 border border-teal-200/60 rounded-2xl p-4 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    Riwayat Transaksi ({filteredTransactions.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    {selectedCategoryFilter !== 'semua'
                      ? `Menampilkan rincian kategori "${selectedCategoryFilter}" — klik nama kategori untuk melihat atau reset.`
                      : 'Semua uang masuk, belanja rekening, dan mutasi tunai keluarga.'}
                  </p>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-auto">
                  {(filterType !== 'semua' || selectedMonth !== 'semua' || selectedCategoryFilter !== 'semua' || searchQuery.trim() !== '') && (
                    <button
                      type="button"
                      onClick={() => {
                        setFilterType('semua');
                        setSelectedMonth('semua');
                        setSelectedCategoryFilter('semua');
                        setSearchQuery('');
                      }}
                      className="px-3 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Reset Filter</span>
                    </button>
                  )}

                  {/* Dropdown Opsi Data (CSV / Reset) */}
                  <div ref={kasActionsMenuRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setIsKasActionsMenuOpen((prev) => !prev)}
                      className="px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <MoreVertical className="w-3.5 h-3.5 text-slate-600" />
                      <span>Opsi Data</span>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-500" />
                    </button>

                    {isKasActionsMenuOpen && (
                      <div className="absolute right-0 top-full mt-2 w-52 z-30 bg-white border border-slate-200 rounded-2xl shadow-xl p-1.5 space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setIsKasActionsMenuOpen(false);
                            exportTransactionsCSV(filteredTransactions);
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl flex items-center gap-2 cursor-pointer"
                        >
                          <Download className="w-4 h-4 text-[#008C86]" />
                          <span>Unduh Excel (CSV)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsKasActionsMenuOpen(false);
                            handleResetData();
                          }}
                          className="w-full px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-xl flex items-center gap-2 cursor-pointer"
                        >
                          <RotateCcw className="w-4 h-4 text-slate-500" />
                          <span>Muat Contoh Data</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {/* Dropdown Jenis Transaksi */}
                <div className="relative">
                  <select
                    aria-label="Filter jenis transaksi"
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value as typeof filterType)}
                    className="w-full appearance-none bg-white border border-slate-200 text-slate-800 text-xs sm:text-sm font-semibold rounded-xl pl-3.5 pr-9 py-2.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#009B95]"
                  >
                    <option value="semua">Semua Catatan ({transactions.length})</option>
                    <option value="pemasukan">
                      Uang Masuk ({transactions.filter(t => t.jenis === 'pemasukan' && !isPettyCashTransfer(t)).length})
                    </option>
                    <option value="pengeluaran">
                      Pengeluaran ({transactions.filter(t => t.jenis === 'pengeluaran' && !isPettyCashTransfer(t)).length})
                    </option>
                    <option value="petty_cash">
                      Uang Tunai / Petty Cash ({allPettyCashTransactions.length})
                    </option>
                    <option value="tabungan">
                      Setor ke Tabungan ({transactions.filter(t => t.jenis === 'pengeluaran' && t.masukKeAsetId).length})
                    </option>
                    <option value="utang">
                      Bayar Utang ({transactions.filter(t => t.terkaitDebtTipe === 'utang').length})
                    </option>
                    <option value="piutang">
                      Terima Piutang ({transactions.filter(t => t.terkaitDebtTipe === 'piutang').length})
                    </option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>

                {/* Dropdown Kategori */}
                <div className="relative">
                  <Tag className="w-4 h-4 text-[#008C86] pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                  <select
                    aria-label="Filter kategori transaksi"
                    value={selectedCategoryFilter}
                    onChange={(e) => setSelectedCategoryFilter(e.target.value)}
                    className="w-full appearance-none bg-white border border-slate-200 text-slate-800 text-xs sm:text-sm font-semibold rounded-xl pl-9 pr-9 py-2.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#009B95]"
                  >
                    <option value="semua">Semua Kategori</option>
                    {availableCategories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>

                {/* Dropdown Periode Bulan */}
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-500 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                  <select
                    aria-label="Filter bulan transaksi"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="w-full appearance-none bg-white border border-slate-200 text-slate-800 text-xs sm:text-sm font-semibold rounded-xl pl-9 pr-9 py-2.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#009B95]"
                  >
                    <option value="semua">Semua Bulan</option>
                    {availableMonths.map(m => (
                      <option key={m} value={m}>{getMonthNameIndo(m)}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>

                {/* Input Pencarian */}
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama atau kategori..."
                    className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#009B95] text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Daftar Transaksi (Mobile Cards + Desktop Table) */}
            <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
              {filteredTransactions.length === 0 ? (
                <div className="py-14 text-center px-4">
                  <ReceiptText className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                  <h3 className="text-base font-bold text-slate-800">Belum ada catatan pada filter ini</h3>
                  <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
                    {searchQuery ? 'Coba ganti kata kunci pencarian Anda.' : 'Mulai catat uang masuk atau pengeluaran belanja Anda.'}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
                    <button
                      onClick={() => handleOpenCreateTx('pemasukan')}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#009B95] hover:bg-[#00837E] rounded-xl transition-colors cursor-pointer"
                    >
                      + Uang Masuk
                    </button>
                    <button
                      onClick={() => handleOpenCreateTx('pengeluaran')}
                      className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors cursor-pointer"
                    >
                      + Pengeluaran
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {/* Tampilan Mobile: List Kartu Mutasi (ala BRImo / BYOND) */}
                  <div className="md:hidden divide-y divide-slate-200/80">
                    {filteredTransactions.map((tx) => {
                      const isIncome = tx.jenis === 'pemasukan';
                      const isTopUpPC = isPettyCashTopUp(tx);
                      const isReturnPC = isPettyCashReturn(tx);
                      const isTransferPC = isTopUpPC || isReturnPC;
                      const isPettyCashTx = tx.metodeKas === METODE_PETTY_CASH;
                      const goesToSavings = tx.jenis === 'pengeluaran' && tx.masukKeAsetId;
                      const isFromDebt = !!tx.terkaitDebtId;

                      return (
                        <div
                          key={tx.id}
                          className="p-4 flex items-start justify-between gap-3 odd:bg-white even:bg-[#F5F9FB]"
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div
                              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                                isTransferPC
                                  ? 'bg-teal-100/80 text-[#008C86]'
                                  : isIncome
                                  ? 'bg-emerald-100/80 text-emerald-700'
                                  : 'bg-rose-100/80 text-rose-600'
                              }`}
                            >
                              {isTransferPC ? (
                                <ArrowRightLeft className="w-4 h-4" />
                              ) : isIncome ? (
                                <ArrowUpRight className="w-4 h-4" />
                              ) : (
                                <ArrowDownRight className="w-4 h-4" />
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="text-[15px] font-bold text-slate-900 leading-snug">
                                {tx.keterangan || tx.kategori}
                              </div>
                              <div className="text-[13px] text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                <span className="font-medium text-slate-700">{formatDateShort(tx.tanggal)}</span>
                                <span aria-hidden="true">·</span>
                                <span>{isPettyCashTx ? 'Uang Tunai' : tx.metodeKas || 'Rekening'}</span>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedCategoryFilter((prev) =>
                                      prev === (tx.kategori || 'Lain-lain') ? 'semua' : tx.kategori || 'Lain-lain'
                                    )
                                  }
                                  className="truncate font-semibold text-[#008C86] hover:underline cursor-pointer"
                                >
                                  {tx.kategori}
                                </button>
                              </div>
                              {(goesToSavings || isFromDebt || isTransferPC) && (
                                <div className="text-[13px] font-medium mt-1">
                                  {isTransferPC && (
                                    <span className="text-[#008C86]">
                                      {isTopUpPC ? `${tx.metodeKas} → Tunai` : `Tunai → ${tx.metodeKas}`}
                                    </span>
                                  )}
                                  {goesToSavings && (
                                    <span className="text-blue-700">
                                      Masuk ke {tx.masukKeAsetNama || 'Tabungan'}
                                    </span>
                                  )}
                                  {isFromDebt && (
                                    <span className={tx.terkaitDebtTipe === 'utang' ? 'text-rose-600' : 'text-emerald-700'}>
                                      {tx.terkaitDebtTipe === 'utang' ? `Bayar Utang: ${tx.terkaitDebtPihak}` : `Terima Piutang: ${tx.terkaitDebtPihak}`}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            <span
                              className={`text-[15px] font-extrabold tabular-nums whitespace-nowrap ${
                                isTransferPC
                                  ? 'text-[#008C86]'
                                  : isIncome
                                  ? 'text-emerald-700'
                                  : 'text-rose-600'
                              }`}
                            >
                              {hideBalances
                                ? 'Rp ••••••'
                                : isTransferPC
                                ? formatRupiah(tx.nominal)
                                : `${isIncome ? '+' : '-'}${formatRupiah(tx.nominal)}`}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => handleOpenEditTx(tx)}
                                title="Ubah"
                                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setDeletingTxId(tx.id)}
                                title="Hapus"
                                className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Tampilan Desktop: Tabel Rapi dengan Zebra Row & Font Nyaman Dibaca */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b-2 border-teal-200/80 bg-gradient-to-r from-[#EBF7F6] to-[#EFF5FA] text-[13px] font-bold text-slate-700">
                          <th className="py-3.5 px-5">Tanggal</th>
                          <th className="py-3.5 px-4">Jenis</th>
                          <th className="py-3.5 px-4">Keterangan & Kategori</th>
                          <th className="py-3.5 px-4">Sumber Dana</th>
                          <th className="py-3.5 px-4 text-right">Nominal</th>
                          <th className="py-3.5 px-5 text-center w-24">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/80 text-sm">
                        {filteredTransactions.map((tx) => {
                          const isIncome = tx.jenis === 'pemasukan';
                          const isTopUpPC = isPettyCashTopUp(tx);
                          const isReturnPC = isPettyCashReturn(tx);
                          const isTransferPC = isTopUpPC || isReturnPC;
                          const isPettyCashTx = tx.metodeKas === METODE_PETTY_CASH;
                          const goesToSavings = tx.jenis === 'pengeluaran' && tx.masukKeAsetId;
                          const isFromDebt = !!tx.terkaitDebtId;

                          return (
                            <tr key={tx.id} className="odd:bg-white even:bg-[#F5F9FB] hover:bg-teal-50/75 transition-colors">
                              <td className="py-4 px-5 text-sm font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                                {formatDateIndo(tx.tanggal)}
                              </td>

                              <td className="py-4 px-4 whitespace-nowrap">
                                {isTransferPC ? (
                                  <span className="inline-flex items-center gap-1.5 font-bold text-sm text-[#008C86]">
                                    <ArrowRightLeft className="w-4 h-4 shrink-0" />
                                    <span>{isTopUpPC ? 'Isi Tunai' : 'Setor ke Bank'}</span>
                                  </span>
                                ) : (
                                  <span className={`inline-flex items-center gap-1.5 font-bold text-sm ${
                                    isIncome ? 'text-emerald-700' : 'text-rose-600'
                                  }`}>
                                    {isIncome ? <ArrowUpRight className="w-4 h-4 shrink-0" /> : <ArrowDownRight className="w-4 h-4 shrink-0" />}
                                    <span>{isIncome ? 'Uang Masuk' : 'Pengeluaran'}</span>
                                  </span>
                                )}
                              </td>

                              <td className="py-4 px-4">
                                <div className="text-[15px] font-bold text-slate-900 leading-snug">
                                  {tx.keterangan || tx.kategori}
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 text-[13px] text-slate-600">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSelectedCategoryFilter((prev) =>
                                        prev === (tx.kategori || 'Lain-lain') ? 'semua' : tx.kategori || 'Lain-lain'
                                      )
                                    }
                                    className="font-semibold text-[#008C86] hover:underline cursor-pointer"
                                  >
                                    {tx.kategori}
                                  </button>

                                  {isTransferPC && (
                                    <>
                                      <span className="text-slate-300" aria-hidden="true">·</span>
                                      <span className="text-[#008C86] font-medium">
                                        {isTopUpPC ? `${tx.metodeKas} → Uang Tunai` : `Uang Tunai → ${tx.metodeKas}`}
                                      </span>
                                    </>
                                  )}

                                  {goesToSavings && (
                                    <>
                                      <span className="text-slate-300" aria-hidden="true">·</span>
                                      <span className="text-blue-700 font-medium">
                                        Masuk ke {tx.masukKeAsetNama || 'Tabungan'}
                                      </span>
                                    </>
                                  )}

                                  {isFromDebt && (
                                    <>
                                      <span className="text-slate-300" aria-hidden="true">·</span>
                                      <span className={`font-medium ${tx.terkaitDebtTipe === 'utang' ? 'text-rose-600' : 'text-emerald-700'}`}>
                                        {tx.terkaitDebtTipe === 'utang' ? `Bayar Utang: ${tx.terkaitDebtPihak}` : `Terima Piutang: ${tx.terkaitDebtPihak}`}
                                      </span>
                                    </>
                                  )}
                                </div>
                              </td>

                              <td className="py-4 px-4 whitespace-nowrap text-sm font-medium text-slate-700">
                                {isPettyCashTx ? (
                                  <span className="inline-flex items-center gap-1.5 text-[#008C86] font-semibold">
                                    <Banknote className="w-4 h-4 shrink-0" />
                                    <span>Uang Tunai</span>
                                  </span>
                                ) : (
                                  tx.metodeKas || 'Bank Transfer'
                                )}
                              </td>

                              <td className="py-4 px-4 text-right tabular-nums font-extrabold text-[15px] whitespace-nowrap">
                                {hideBalances ? (
                                  <span className="text-slate-500">Rp ••••••</span>
                                ) : isTransferPC ? (
                                  <span className="text-[#008C86]">{formatRupiah(tx.nominal)}</span>
                                ) : (
                                  <span className={isIncome ? 'text-emerald-700' : 'text-rose-600'}>
                                    {isIncome ? '+' : '-'}{formatRupiah(tx.nominal)}
                                  </span>
                                )}
                              </td>

                              <td className="py-4 px-5 text-center whitespace-nowrap">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    onClick={() => handleOpenEditTx(tx)}
                                    title="Ubah catatan"
                                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => setDeletingTxId(tx.id)}
                                    title="Hapus catatan"
                                    className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

          </div>
        )}

        {/* VIEW 2: UANG TUNAI / PETTY CASH */}
        {activeTab === 'petty_cash' && (
          <div className="space-y-5">

            {/* Banner Ringkasan Uang Tunai */}
            <div className="rounded-3xl overflow-hidden border border-teal-900/15 shadow-xs bg-white">
              <div className="bg-gradient-to-br from-[#0A4D4A] to-[#008C86] text-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-semibold text-teal-100 block">
                    Uang Tunai di Dompet (Petty Cash)
                  </span>
                  <div className={`font-display text-3xl font-extrabold tabular-nums tracking-tight mt-1 ${
                    pettyCashMetrics.saldoPettyCash >= 0 ? 'text-white' : 'text-rose-200'
                  }`}>
                    {displayRp(pettyCashMetrics.saldoPettyCash)}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-teal-100 mt-2">
                    <span>
                      Tarik Tunai: <strong className="tabular-nums text-white">+{displayRp(pettyCashMetrics.totalTopUpPettyCash)}</strong>
                    </span>
                    <span className="text-teal-200/50" aria-hidden="true">·</span>
                    <span>
                      Belanja Tunai: <strong className="tabular-nums text-rose-200">-{displayRp(pettyCashMetrics.totalBelanjaPettyCash)}</strong>
                    </span>
                    {pettyCashMetrics.totalSetorPettyCash > 0 && (
                      <>
                        <span className="text-teal-200/50" aria-hidden="true">·</span>
                        <span>
                          Setor ke Bank: <strong className="tabular-nums text-white">{displayRp(pettyCashMetrics.totalSetorPettyCash)}</strong>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Tombol Aksi Cepat Petty Cash */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleOpenPettyCashTransfer('isi')}
                    className="px-4 py-2.5 text-xs font-bold text-[#0A4D4A] bg-white hover:bg-teal-50 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Banknote className="w-4 h-4" />
                    <span>+ Isi Tunai</span>
                  </button>

                  <button
                    onClick={() => handleOpenCreateTx('pengeluaran', undefined, METODE_PETTY_CASH)}
                    className="px-4 py-2.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-500 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ArrowDownRight className="w-4 h-4" />
                    <span>Catat Belanja Tunai</span>
                  </button>

                  <button
                    onClick={() => handleOpenPettyCashTransfer('setor')}
                    className="px-3.5 py-2.5 text-xs font-semibold text-white bg-white/15 hover:bg-white/25 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    <span>Setor ke Bank</span>
                  </button>
                </div>
              </div>

              {/* Pemakaian Cash per Kategori (Bisa Diklik untuk Rincian Detail) */}
              {pettyCashCategoryBreakdown.length > 0 && (
                <div className="p-5 space-y-3 bg-[#F6FBF9]">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-slate-800 block">
                        Uang Tunai Dipakai Untuk Apa Saja
                      </span>
                      <span className="text-slate-500">
                        Klik salah satu kategori untuk melihat rincian belanjanya
                      </span>
                    </div>
                    <span className="tabular-nums text-slate-600">
                      Total: <strong className="text-slate-900">{displayRp(pettyCashMetrics.totalBelanjaPettyCash)}</strong>
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    {pettyCashCategoryBreakdown.slice(0, 8).map((item, idx) => {
                      const themes = [
                        {
                          card: 'bg-gradient-to-br from-teal-50 via-white to-emerald-50/90 border-teal-200/90',
                          barTrack: 'bg-teal-100',
                          barFill: 'bg-[#009B95]',
                          ring: 'ring-2 ring-[#009B95] border-teal-400',
                        },
                        {
                          card: 'bg-gradient-to-br from-sky-50 via-white to-indigo-50/90 border-sky-200/90',
                          barTrack: 'bg-sky-100',
                          barFill: 'bg-sky-600',
                          ring: 'ring-2 ring-sky-500 border-sky-400',
                        },
                        {
                          card: 'bg-gradient-to-br from-amber-50 via-white to-orange-50/90 border-amber-200/90',
                          barTrack: 'bg-amber-100',
                          barFill: 'bg-amber-500',
                          ring: 'ring-2 ring-amber-500 border-amber-400',
                        },
                        {
                          card: 'bg-gradient-to-br from-rose-50 via-white to-pink-50/90 border-rose-200/90',
                          barTrack: 'bg-rose-100',
                          barFill: 'bg-rose-500',
                          ring: 'ring-2 ring-rose-500 border-rose-400',
                        },
                        {
                          card: 'bg-gradient-to-br from-violet-50 via-white to-purple-50/90 border-violet-200/90',
                          barTrack: 'bg-violet-100',
                          barFill: 'bg-violet-600',
                          ring: 'ring-2 ring-violet-500 border-violet-400',
                        },
                        {
                          card: 'bg-gradient-to-br from-emerald-50 via-white to-lime-50/90 border-emerald-200/90',
                          barTrack: 'bg-emerald-100',
                          barFill: 'bg-emerald-600',
                          ring: 'ring-2 ring-emerald-500 border-emerald-400',
                        },
                      ];
                      const theme = themes[idx % themes.length];
                      const isSelected = selectedPettyCashCategory === item.kategori;

                      return (
                        <button
                          key={item.kategori}
                          type="button"
                          onClick={() =>
                            setSelectedPettyCashCategory((prev) =>
                              prev === item.kategori ? null : item.kategori
                            )
                          }
                          className={`text-left p-3.5 rounded-xl border transition-all space-y-1.5 cursor-pointer hover:shadow-xs ${theme.card} ${
                            isSelected ? theme.ring : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-slate-900 truncate">{item.kategori}</span>
                            <span className="tabular-nums font-semibold text-slate-600 shrink-0">
                              {item.persen.toFixed(0)}%
                            </span>
                          </div>
                          <div className={`w-full h-1.5 rounded-full overflow-hidden ${theme.barTrack}`}>
                            <div
                              className={`h-full rounded-full ${theme.barFill}`}
                              style={{ width: `${Math.min(item.persen, 100)}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <span className="text-sm tabular-nums font-extrabold text-rose-600">
                              {displayRp(item.total)}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-500">
                              {item.items.length} item {isSelected ? '▾' : '›'}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {activePettyCashCategoryDetail && (
                    <div className="bg-white border border-teal-200/90 rounded-2xl overflow-hidden shadow-xs">
                      <div className="px-4 py-3 bg-gradient-to-r from-teal-50 to-emerald-50/70 border-b border-teal-100 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-xs font-bold text-slate-900 block">
                            Rincian Belanja Tunai: {activePettyCashCategoryDetail.kategori}
                          </span>
                          <span className="text-xs text-slate-600">
                            {activePettyCashCategoryDetail.items.length} catatan · Total{' '}
                            <strong className="tabular-nums text-rose-600">
                              {displayRp(activePettyCashCategoryDetail.total)}
                            </strong>
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedPettyCashCategory(null)}
                          className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-white rounded-lg cursor-pointer"
                          title="Tutup rincian"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                        {activePettyCashCategoryDetail.items.map((tx) => (
                          <div
                            key={tx.id}
                            className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-teal-50/30"
                          >
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                                {tx.keterangan || tx.kategori}
                              </div>
                              <div className="text-xs text-slate-500">
                                {formatDateShort(tx.tanggal)} · Uang Tunai
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <span className="text-xs sm:text-sm font-bold tabular-nums text-rose-600">
                                {hideBalances ? 'Rp ••••••' : `-${formatRupiah(tx.nominal)}`}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleOpenEditTx(tx)}
                                title="Ubah"
                                className="p-1 text-slate-400 hover:text-slate-800 hover:bg-slate-100 rounded-lg cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Filter Dropdown Petty Cash */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div className="relative">
                <select
                  aria-label="Filter jenis mutasi uang tunai"
                  value={pettyCashFilter}
                  onChange={(e) => setPettyCashFilter(e.target.value as typeof pettyCashFilter)}
                  className="w-full appearance-none bg-[#F2F6F9] border border-slate-200 text-slate-800 text-xs sm:text-sm font-semibold rounded-xl pl-3.5 pr-9 py-2.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#009B95]"
                >
                  <option value="semua">Semua Mutasi ({pettyCashPeriodDataset.length})</option>
                  <option value="belanja">Belanja Tunai ({pettyCashPeriodDataset.filter(t => !isPettyCashTransfer(t) && t.jenis === 'pengeluaran').length})</option>
                  <option value="isi">Tarik Tunai / Masuk ({pettyCashPeriodDataset.filter(t => isPettyCashTopUp(t) || (!isPettyCashTransfer(t) && t.jenis === 'pemasukan')).length})</option>
                  <option value="setor">Setor ke Bank ({pettyCashPeriodDataset.filter(isPettyCashReturn).length})</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>

              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-500 pointer-events-none absolute left-3 top-1/2 -translate-y-1/2" />
                <select
                  aria-label="Filter bulan uang tunai"
                  value={pettyCashMonth}
                  onChange={(e) => setPettyCashMonth(e.target.value)}
                  className="w-full appearance-none bg-[#F2F6F9] border border-slate-200 text-slate-800 text-xs sm:text-sm font-semibold rounded-xl pl-9 pr-9 py-2.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#009B95]"
                >
                  <option value="semua">Semua Bulan</option>
                  {availableMonths.map(m => (
                    <option key={m} value={m}>{getMonthNameIndo(m)}</option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pettyCashSearchQuery}
                  onChange={(e) => setPettyCashSearchQuery(e.target.value)}
                  placeholder="Cari belanja tunai..."
                  className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm bg-[#F2F6F9] border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#009B95] focus:bg-white text-slate-900"
                />
              </div>

              <button
                onClick={() => exportPettyCashCSV(filteredPettyCashTransactions)}
                className="px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-[#F2F6F9] hover:bg-slate-200/70 border border-slate-200 rounded-xl transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                <Download className="w-4 h-4 text-[#008C86]" />
                <span>Unduh Excel (CSV)</span>
              </button>
            </div>

            {/* Daftar Mutasi Petty Cash (Mobile Cards + Desktop Table) */}
            <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 bg-[#F4FAF9] border-b border-teal-100 flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  Catatan Uang Tunai ({filteredPettyCashTransactions.length})
                </h2>
                <button
                  onClick={() => handleOpenCreateTx('pengeluaran', undefined, METODE_PETTY_CASH)}
                  className="text-xs font-bold text-rose-600 hover:text-rose-800 cursor-pointer"
                >
                  + Belanja Tunai
                </button>
              </div>

              {filteredPettyCashTransactions.length === 0 ? (
                <div className="py-14 text-center px-4">
                  <Banknote className="w-10 h-10 text-teal-400 mx-auto mb-2" />
                  <h3 className="text-base font-bold text-slate-800">Belum ada catatan uang tunai</h3>
                  <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
                    Tarik tunai dari rekening (misal Rp 500rb/minggu), lalu catat detail belanja harian Anda di sini.
                  </p>
                </div>
              ) : (
                <>
                  {/* Mobile Cards (Disamakan Ukuran & Jenis Huruf dengan Buku Kas) */}
                  <div className="md:hidden divide-y divide-slate-200/80">
                    {filteredPettyCashTransactions.map((tx) => {
                      const isTopUp = isPettyCashTopUp(tx);
                      const isReturn = isPettyCashReturn(tx);
                      const isInflowToPettyCash = isTopUp || (!isReturn && tx.jenis === 'pemasukan');

                      return (
                        <div key={tx.id} className="p-4 flex items-start justify-between gap-3 odd:bg-white even:bg-[#F5F9FB]">
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                              isInflowToPettyCash ? 'bg-teal-100/80 text-[#008C86]' : 'bg-rose-100/80 text-rose-600'
                            }`}>
                              {isTopUp ? (
                                <ArrowUpRight className="w-4 h-4" />
                              ) : isReturn ? (
                                <ArrowRightLeft className="w-4 h-4" />
                              ) : (
                                <ArrowDownRight className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-[15px] font-bold text-slate-900 leading-snug">
                                {tx.keterangan || tx.kategori}
                              </div>
                              <div className="text-[13px] text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-1.5">
                                <span className="font-medium text-slate-700">{formatDateShort(tx.tanggal)}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-semibold text-[#008C86]">{tx.kategori}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-col items-end gap-1.5 shrink-0">
                            <span className={`text-[15px] font-extrabold tabular-nums whitespace-nowrap ${isInflowToPettyCash ? 'text-[#008C86]' : 'text-rose-600'}`}>
                              {hideBalances ? 'Rp ••••••' : `${isInflowToPettyCash ? '+' : '-'}${formatRupiah(tx.nominal)}`}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => handleOpenEditTx(tx)}
                                title="Ubah"
                                className="p-2 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setDeletingTxId(tx.id)}
                                title="Hapus"
                                className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table (Disamakan Ukuran, Jenis Font & Zebra Row dengan Tabel Riwayat Transaksi) */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b-2 border-teal-200/80 bg-gradient-to-r from-[#EBF7F6] to-[#EFF5FA] text-[13px] font-bold text-slate-700">
                          <th className="py-3.5 px-5">Tanggal</th>
                          <th className="py-3.5 px-4">Mutasi</th>
                          <th className="py-3.5 px-4">Detail Belanja</th>
                          <th className="py-3.5 px-4">Sumber / Tujuan</th>
                          <th className="py-3.5 px-4 text-right">Nominal</th>
                          <th className="py-3.5 px-5 text-center w-24">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/80 text-sm">
                        {filteredPettyCashTransactions.map((tx) => {
                          const isTopUp = isPettyCashTopUp(tx);
                          const isReturn = isPettyCashReturn(tx);
                          const isInflowToPettyCash = isTopUp || (!isReturn && tx.jenis === 'pemasukan');

                          return (
                            <tr key={tx.id} className="odd:bg-white even:bg-[#F5F9FB] hover:bg-teal-50/75 transition-colors">
                              <td className="py-4 px-5 text-sm font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                                {formatDateIndo(tx.tanggal)}
                              </td>
                              <td className="py-4 px-4 whitespace-nowrap">
                                {isTopUp ? (
                                  <span className="inline-flex items-center gap-1.5 font-bold text-sm text-[#008C86]">
                                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                                    <span>Isi Uang Tunai</span>
                                  </span>
                                ) : isReturn ? (
                                  <span className="inline-flex items-center gap-1.5 font-bold text-sm text-slate-700">
                                    <ArrowRightLeft className="w-4 h-4 shrink-0" />
                                    <span>Setor ke Bank</span>
                                  </span>
                                ) : tx.jenis === 'pemasukan' ? (
                                  <span className="inline-flex items-center gap-1.5 font-bold text-sm text-emerald-700">
                                    <ArrowUpRight className="w-4 h-4 shrink-0" />
                                    <span>Pemasukan Tunai</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 font-bold text-sm text-rose-600">
                                    <ArrowDownRight className="w-4 h-4 shrink-0" />
                                    <span>Belanja Tunai</span>
                                  </span>
                                )}
                              </td>
                              <td className="py-4 px-4">
                                <div className="text-[15px] font-bold text-slate-900 leading-snug">
                                  {tx.keterangan || tx.kategori}
                                </div>
                                <div className="text-[13px] font-semibold text-[#008C86] mt-0.5">
                                  {tx.kategori}
                                </div>
                              </td>
                              <td className="py-4 px-4 whitespace-nowrap text-slate-700 text-sm font-medium">
                                {isTopUp ? (
                                  `Dari ${tx.metodeKas}`
                                ) : isReturn ? (
                                  `Ke ${tx.metodeKas}`
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 text-[#008C86] font-semibold">
                                    <Banknote className="w-4 h-4 shrink-0" />
                                    <span>Dompet Tunai</span>
                                  </span>
                                )}
                              </td>
                              <td className="py-4 px-4 text-right tabular-nums font-extrabold text-[15px] whitespace-nowrap">
                                <span className={isInflowToPettyCash ? 'text-[#008C86]' : 'text-rose-600'}>
                                  {hideBalances ? 'Rp ••••••' : `${isInflowToPettyCash ? '+' : '-'}${formatRupiah(tx.nominal)}`}
                                </span>
                              </td>
                              <td className="py-4 px-5 text-center whitespace-nowrap">
                                <div className="flex items-center justify-center gap-1">
                                  <button
                                    onClick={() => handleOpenEditTx(tx)}
                                    title="Ubah catatan"
                                    className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => setDeletingTxId(tx.id)}
                                    title="Hapus catatan"
                                    className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>

          </div>
        )}

        {/* VIEW 3: TABUNGAN & ASET */}
        {activeTab === 'aset' && (
          <div className="space-y-5">
            
            {/* Ringkasan Tabungan & Emas */}
            <div className="rounded-3xl overflow-hidden border border-blue-900/10 shadow-xs bg-white">
              <div className="bg-gradient-to-br from-[#162C54] to-[#214585] text-white p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-semibold text-blue-200 block">
                    Total Tabungan & Aset Keluarga · {asetList.length} Pos
                  </span>
                  <div className="font-display text-3xl font-extrabold tabular-nums text-white tracking-tight mt-1">
                    {displayRp(totalAset)}
                  </div>
                  <p className="text-xs text-blue-100/90 mt-1.5">
                    Tabungan Cash: <strong>{displayRp(totalTabunganCash)}</strong> · Emas & Aset: <strong>{displayRp(totalAsetLogamMulia)}</strong>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleOpenCreateAset('cash')}
                    className="px-4 py-2.5 text-xs font-bold text-blue-950 bg-white hover:bg-blue-50 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Tabungan Cash</span>
                  </button>

                  <button
                    onClick={() => handleOpenCreateAset('aset')}
                    className="px-4 py-2.5 text-xs font-bold text-amber-950 bg-amber-300 hover:bg-amber-200 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Coins className="w-4 h-4" />
                    <span>Emas / Aset</span>
                  </button>
                </div>
              </div>

              {/* Filter Dropdown Sederhana */}
              <div className="px-5 py-3.5 bg-[#F5F8FC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative w-full sm:w-64">
                  <select
                    aria-label="Filter tampilan tabungan atau aset"
                    value={asetFilter}
                    onChange={(e) => setAsetFilter(e.target.value as typeof asetFilter)}
                    className="w-full appearance-none bg-white border border-slate-200 text-slate-800 text-xs sm:text-sm font-semibold rounded-xl pl-3.5 pr-9 py-2 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="semua">Tampilkan Semua ({asetList.length})</option>
                    <option value="cash">Tabungan Cash Saja ({cashSavingsItems.length})</option>
                    <option value="aset">Emas & Aset Saja ({physicalAssetsItems.length})</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>

                <button
                  onClick={() => exportAsetCSV(asetList)}
                  className="self-start sm:self-auto px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-blue-700" />
                  <span>Unduh Excel (CSV)</span>
                </button>
              </div>
            </div>

            {/* BAGIAN 1: TABUNGAN CASH */}
            {(asetFilter === 'semua' || asetFilter === 'cash') && (
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Tabungan Cash & Rekening
                    </h3>
                    <p className="text-xs text-slate-500">
                      Total {displayRp(totalTabunganCash)} dari {cashSavingsItems.length} pos simpanan
                    </p>
                  </div>
                  <button
                    onClick={() => handleOpenCreateAset('cash')}
                    className="px-3.5 py-2 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>

                {cashSavingsItems.length === 0 ? (
                  <div className="bg-white border border-dashed border-blue-200 rounded-2xl p-8 text-center">
                    <PiggyBank className="w-9 h-9 text-blue-400 mx-auto mb-2" />
                    <h4 className="text-sm font-bold text-slate-800">Belum ada tabungan cash</h4>
                    <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                      Catat tabungan bank atau dana darurat keluarga Anda di sini.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {cashSavingsItems.map((aset) => (
                      <div 
                        key={aset.id}
                        className="bg-gradient-to-br from-sky-50/95 via-[#F4F9FF] to-indigo-50/85 border border-sky-200/90 hover:border-sky-300 rounded-2xl overflow-hidden shadow-xs transition-colors flex flex-col justify-between"
                      >
                        <div className="px-5 py-4 bg-gradient-to-r from-sky-100/85 to-blue-100/65 border-b border-sky-200/70 flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="p-2.5 bg-blue-600 text-white rounded-xl shadow-xs shrink-0">
                              {getAsetIcon(aset.kategori)}
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-base font-bold text-slate-900 leading-snug truncate">{aset.nama}</h4>
                              <p className="text-xs font-medium text-blue-900/75 mt-0.5 truncate">
                                {getAsetKategoriLabel(aset.kategori)} · {aset.institusi || 'Bank'}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => handleOpenEditAset(aset)}
                              className="p-1.5 text-slate-600 hover:text-blue-900 hover:bg-white/80 rounded-lg cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => setDeletingAsetId(aset.id)}
                              className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="p-5 flex items-end justify-between gap-3">
                          <div>
                            <span className="text-xs font-medium text-blue-900/70 block">Saldo Saat Ini</span>
                            <span className="text-xl sm:text-2xl font-extrabold tabular-nums text-slate-900 mt-0.5 block">
                              {displayRp(aset.nominal)}
                            </span>
                          </div>

                          <button
                            onClick={() => handleOpenCreateTx('pengeluaran', aset.id)}
                            className="px-3.5 py-2 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 shadow-xs"
                          >
                            <ArrowRight className="w-3.5 h-3.5" />
                            <span>Setor</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* BAGIAN 2: EMAS, PERAK & ASET */}
            {(asetFilter === 'semua' || asetFilter === 'aset') && (
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Emas, Perak & Aset Lainnya
                    </h3>
                    <p className="text-xs text-slate-500">
                      Perkiraan total jika dijual hari ini: <strong className="text-slate-900">{displayRp(totalAsetLogamMulia)}</strong>
                    </p>
                  </div>
                  <button
                    onClick={() => handleOpenCreateAset('aset')}
                    className="px-3.5 py-2 text-xs font-semibold text-amber-900 bg-amber-100 hover:bg-amber-200 rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>

                {/* Info Harga Jual Emas & Perak Hari Ini */}
                <div className="bg-white border border-amber-200/80 rounded-2xl shadow-xs overflow-hidden">
                  <div className="px-4 py-3 bg-[#FFF8EB] border-b border-amber-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-x-2">
                      <span className="text-xs font-bold text-amber-950">
                        Harga Jual (Buyback) Hari Ini
                      </span>
                      {goldPrices?.priceDate && (
                        <span className="text-xs text-amber-800/80">· {goldPrices.priceDate}</span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleRefreshGoldPrices}
                        disabled={isLoadingGoldPrices}
                        className="px-3 py-1.5 text-xs font-semibold text-amber-950 bg-white hover:bg-amber-50 border border-amber-200 rounded-xl cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isLoadingGoldPrices ? 'animate-spin' : ''}`} />
                        <span>{isLoadingGoldPrices ? 'Memuat...' : 'Perbarui'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={handleOpenManualGoldEditor}
                        className="px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/70 rounded-xl cursor-pointer"
                      >
                        {isEditingManualGold ? 'Tutup' : 'Atur Manual'}
                      </button>
                    </div>
                  </div>

                  {goldPriceError && (
                    <div className="px-4 py-2.5 text-xs text-rose-700 bg-rose-50 border-b border-rose-100 flex items-center justify-between gap-2">
                      <span>{goldPriceError}</span>
                      <button
                        type="button"
                        onClick={handleOpenManualGoldEditor}
                        className="font-semibold underline cursor-pointer shrink-0"
                      >
                        Isi Manual
                      </button>
                    </div>
                  )}

                  {isEditingManualGold && (
                    <form
                      onSubmit={handleSaveManualGoldPrices}
                      className="p-4 bg-slate-50 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-5 gap-3 items-end"
                    >
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Antam (Rp/gr)</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={manualAntamSell}
                          onChange={(e) => setManualAntamSell(e.target.value.replace(/[^0-9]/g, ''))}
                          placeholder="2175000"
                          className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">UBS (Rp/gr)</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={manualUbsSell}
                          onChange={(e) => setManualUbsSell(e.target.value.replace(/[^0-9]/g, ''))}
                          placeholder="2175000"
                          className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Galeri 24 (Rp/gr)</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={manualG24Sell}
                          onChange={(e) => setManualG24Sell(e.target.value.replace(/[^0-9]/g, ''))}
                          placeholder="2199000"
                          className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Perak (Rp/gr)</label>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={manualPerakSell}
                          onChange={(e) => setManualPerakSell(e.target.value.replace(/[^0-9]/g, ''))}
                          placeholder="25500"
                          className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-xl text-slate-900"
                        />
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#009B95] hover:bg-[#00837E] rounded-xl cursor-pointer"
                      >
                        Simpan
                      </button>
                    </form>
                  )}

                  {goldPrices ? (
                    <>
                      <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-amber-200/60">
                        {([goldPrices.antam, goldPrices.ubs, goldPrices.galeri24] as const).map((q, qIdx) => {
                          const cellBg =
                            qIdx === 0
                              ? 'bg-gradient-to-br from-amber-50/90 to-yellow-50/70'
                              : qIdx === 1
                              ? 'bg-gradient-to-br from-orange-50/75 to-amber-50/60'
                              : 'bg-gradient-to-br from-yellow-50/80 to-amber-50/65';
                          return (
                            <div key={q.brand} className={`px-4 py-3.5 space-y-0.5 ${cellBg}`}>
                              <span className="text-xs font-semibold text-amber-900/80 block">
                                Emas {q.label}
                              </span>
                              <div className="text-sm sm:text-base font-extrabold tabular-nums text-slate-900">
                                {formatRupiah(q.sellPerGram)}
                                <span className="text-xs font-normal text-amber-800/70">/gr</span>
                              </div>
                              <span className="text-xs text-slate-600 block tabular-nums">
                                Beli: {formatRupiah(q.buyPerGram)}
                              </span>
                            </div>
                          );
                        })}

                        <div className="px-4 py-3.5 space-y-0.5 bg-gradient-to-br from-slate-100/95 to-indigo-50/70">
                          <span className="text-xs font-semibold text-indigo-900/80 block">
                            Perak (Silver)
                          </span>
                          <div className="text-sm sm:text-base font-extrabold tabular-nums text-slate-900">
                            {goldPrices.perak?.sellPerGram
                              ? formatRupiah(goldPrices.perak.sellPerGram)
                              : 'Belum diatur'}
                            {goldPrices.perak?.sellPerGram ? (
                              <span className="text-xs font-normal text-slate-500">/gr</span>
                            ) : null}
                          </div>
                          <span className="text-xs text-slate-600 block">Harga pasar per gram</span>
                        </div>
                      </div>

                      {goldPrices.sources && goldPrices.sources.some((s) => s.uri) && (
                        <div className="px-4 py-2 bg-[#F8FAFC] border-t border-slate-100 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span>Sumber:</span>
                          {goldPrices.sources
                            .filter((s) => s.uri)
                            .slice(0, 3)
                            .map((s, idx) => (
                              <a
                                key={`${s.uri}-${idx}`}
                                href={s.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 hover:underline font-medium"
                              >
                                <span className="truncate max-w-[200px]">{s.title || s.uri}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ))}
                        </div>
                      )}
                    </>
                  ) : (
                    !isLoadingGoldPrices && (
                      <div className="px-4 py-3 text-xs text-slate-500">
                        Klik <strong>Perbarui</strong> atau <strong>Atur Manual</strong> untuk melihat perkiraan harga jual emas hari ini.
                      </div>
                    )
                  )}
                </div>

                {physicalAssetsItems.length === 0 ? (
                  <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center">
                    <Coins className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                    <h4 className="text-sm font-bold text-slate-800">Belum ada aset atau emas</h4>
                    <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                      Catat simpanan emas Antam, UBS, Galeri 24, perak, atau properti Anda di sini.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {physicalAssetsItems.map((aset) => {
                      const val = assetValuations[aset.id];
                      const isPerak = val?.isSilverAsset || aset.kategori === 'perak';
                      const isEmas = !isPerak && aset.kategori === 'emas';
                      const isInvestasi = aset.kategori === 'investasi';
                      const isProperti = aset.kategori === 'properti';
                      const hasLiveRate = isEmas
                        ? Boolean(val?.isLiveGoldEstimate)
                        : isPerak
                        ? Boolean(val?.isLiveSilverEstimate)
                        : false;

                      const subtitleParts: string[] = [];
                      if (isPerak) {
                        subtitleParts.push('Perak / Silver');
                      } else if (isEmas && val?.merekLabel) {
                        subtitleParts.push(`Emas ${val.merekLabel}`);
                      } else {
                        subtitleParts.push(getAsetKategoriLabel(aset.kategori));
                      }
                      if ((isEmas || isPerak) && val?.beratGram && val.beratGram > 0) {
                        subtitleParts.push(`${val.beratGram} gr`);
                      }
                      if (aset.institusi) {
                        subtitleParts.push(aset.institusi);
                      }

                      const cardTheme = isEmas
                        ? {
                            shell: 'bg-gradient-to-br from-amber-50/95 via-[#FFF9EA] to-orange-50/85 border-amber-200/90 hover:border-amber-300',
                            header: 'bg-gradient-to-r from-amber-100/90 to-yellow-100/75 border-b border-amber-200/75',
                            subtitle: 'text-amber-900/75',
                            iconBox: 'bg-amber-500 text-white',
                            divider: 'border-amber-200/65',
                            footer: 'bg-amber-100/45 border-t border-amber-200/65',
                          }
                        : isPerak
                        ? {
                            shell: 'bg-gradient-to-br from-slate-100/95 via-[#F6F8FC] to-indigo-50/85 border-slate-300/85 hover:border-indigo-300',
                            header: 'bg-gradient-to-r from-slate-200/80 to-indigo-100/70 border-b border-slate-300/70',
                            subtitle: 'text-slate-700',
                            iconBox: 'bg-slate-600 text-white',
                            divider: 'border-slate-200/85',
                            footer: 'bg-slate-200/45 border-t border-slate-300/65',
                          }
                        : isInvestasi
                        ? {
                            shell: 'bg-gradient-to-br from-emerald-50/95 via-[#F3FBF7] to-teal-50/85 border-emerald-200/90 hover:border-emerald-300',
                            header: 'bg-gradient-to-r from-emerald-100/85 to-teal-100/70 border-b border-emerald-200/75',
                            subtitle: 'text-emerald-900/75',
                            iconBox: 'bg-emerald-600 text-white',
                            divider: 'border-emerald-200/65',
                            footer: 'bg-emerald-100/45 border-t border-emerald-200/65',
                          }
                        : isProperti
                        ? {
                            shell: 'bg-gradient-to-br from-violet-50/95 via-[#F7F5FF] to-indigo-50/85 border-violet-200/90 hover:border-violet-300',
                            header: 'bg-gradient-to-r from-violet-100/85 to-indigo-100/70 border-b border-violet-200/75',
                            subtitle: 'text-violet-900/75',
                            iconBox: 'bg-violet-600 text-white',
                            divider: 'border-violet-200/65',
                            footer: 'bg-violet-100/45 border-t border-violet-200/65',
                          }
                        : {
                            shell: 'bg-gradient-to-br from-cyan-50/95 via-[#F3FAFC] to-sky-50/85 border-cyan-200/90 hover:border-cyan-300',
                            header: 'bg-gradient-to-r from-cyan-100/85 to-sky-100/70 border-b border-cyan-200/75',
                            subtitle: 'text-cyan-900/75',
                            iconBox: 'bg-cyan-600 text-white',
                            divider: 'border-cyan-200/65',
                            footer: 'bg-cyan-100/45 border-t border-cyan-200/65',
                          };

                      return (
                        <div
                          key={aset.id}
                          className={`${cardTheme.shell} border rounded-2xl overflow-hidden shadow-xs transition-colors flex flex-col justify-between`}
                        >
                          <div className={`px-5 py-3.5 ${cardTheme.header} flex items-start justify-between gap-3`}>
                            <div className="flex items-center gap-3 min-w-0">
                              <div className={`p-2 rounded-xl shadow-xs shrink-0 ${cardTheme.iconBox}`}>
                                {getAsetIcon(aset.kategori)}
                              </div>
                              <div className="min-w-0">
                                <h4 className="text-base font-bold text-slate-900 leading-snug truncate">
                                  {aset.nama}
                                </h4>
                                <p className={`text-xs font-medium mt-0.5 truncate ${cardTheme.subtitle}`}>
                                  {subtitleParts.join(' · ')}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => handleOpenEditAset(aset)}
                                className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white/80 rounded-lg cursor-pointer"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => setDeletingAsetId(aset.id)}
                                className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="p-5 space-y-3.5">
                            <div>
                              <span className="text-xs font-medium text-slate-600 block">
                                {hasLiveRate
                                  ? 'Perkiraan Harga Jual Hari Ini'
                                  : isPerak
                                  ? 'Nilai Perak'
                                  : isEmas
                                  ? 'Perkiraan Nilai Emas'
                                  : 'Perkiraan Nilai Aset'}
                              </span>
                              <div className="text-2xl font-extrabold tabular-nums text-slate-900 tracking-tight mt-0.5">
                                {displayRp(val?.displayNominal ?? aset.nominal)}
                              </div>
                              {hasLiveRate && val?.beratGram && val?.sellPerGram && (
                                <span className="text-xs text-slate-600 tabular-nums block mt-0.5">
                                  {val.beratGram} gr × {formatRupiah(val.sellPerGram)}/gr
                                </span>
                              )}
                            </div>

                            {(isEmas || isPerak) && (
                              <div className={`pt-3 border-t ${cardTheme.divider} grid grid-cols-2 gap-3 text-xs`}>
                                <div>
                                  <span className="text-slate-600 block">Modal Beli</span>
                                  <span className="tabular-nums font-semibold text-slate-900 mt-0.5 block text-sm">
                                    {displayRp(aset.nominal)}
                                  </span>
                                </div>

                                <div>
                                  <span className="text-slate-600 block">Untung / Rugi</span>
                                  {hasLiveRate && val ? (
                                    <span
                                      className={`tabular-nums font-bold mt-0.5 block text-sm ${
                                        val.unrealizedPnL >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                      }`}
                                    >
                                      {hideBalances
                                        ? `${val.unrealizedPnL >= 0 ? '+' : ''}${val.unrealizedPct.toFixed(1)}%`
                                        : `${val.unrealizedPnL >= 0 ? '+' : '-'}${formatRupiah(Math.abs(val.unrealizedPnL))} (${val.unrealizedPnL >= 0 ? '+' : ''}${val.unrealizedPct.toFixed(1)}%)`}
                                    </span>
                                  ) : val?.needsGramInput ? (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditAset(aset)}
                                      className="font-semibold text-amber-800 hover:underline cursor-pointer mt-0.5 block text-left"
                                    >
                                      {isPerak ? 'Isi berat gram →' : 'Isi merek & gram →'}
                                    </button>
                                  ) : (
                                    <span className="text-slate-400 mt-0.5 block">-</span>
                                  )}
                                </div>
                              </div>
                            )}
                          </div>

                          <div className={`px-5 py-3 ${cardTheme.footer} flex items-center justify-end gap-2`}>
                            <button
                              onClick={() => handleOpenCreateTx('pengeluaran', aset.id)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-slate-800 bg-white/90 hover:bg-white border border-slate-200/80 rounded-xl cursor-pointer"
                            >
                              + Tambah
                            </button>

                            <button
                              onClick={() => handleOpenJualAset(aset)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-xl cursor-pointer inline-flex items-center gap-1.5"
                            >
                              <Tag className="w-3.5 h-3.5" />
                              <span>Jual</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

          </div>
        )}

        {/* VIEW 4: UTANG & PIUTANG */}
        {activeTab === 'utang_piutang' && (
          <div className="space-y-5">
            
            {/* Header & Dropdown Filter Utang Piutang */}
            <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    Catatan Utang & Piutang
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Bayar utang otomatis mengurangi kas, terima pelunasan piutang otomatis menambah kas.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => handleOpenCreateDebt('utang')}
                    className="px-3.5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Catat Utang</span>
                  </button>

                  <button
                    onClick={() => handleOpenCreateDebt('piutang')}
                    className="px-3.5 py-2 text-xs font-bold text-white bg-[#009B95] hover:bg-[#00837E] rounded-xl transition-colors cursor-pointer flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Catat Piutang</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
                <div className="relative">
                  <select
                    aria-label="Filter utang dan piutang"
                    value={debtFilter}
                    onChange={(e) => setDebtFilter(e.target.value as typeof debtFilter)}
                    className="w-full appearance-none bg-[#F2F6F9] border border-slate-200 text-slate-800 text-xs sm:text-sm font-semibold rounded-xl pl-3.5 pr-9 py-2.5 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#009B95]"
                  >
                    <option value="semua">Semua Catatan ({debts.length})</option>
                    <option value="belum_lunas">Belum Lunas ({debts.filter(d => d.status === 'belum_lunas').length})</option>
                    <option value="utang">Utang Saya ({debts.filter(d => d.tipe === 'utang').length})</option>
                    <option value="piutang">Piutang Orang ({debts.filter(d => d.tipe === 'piutang').length})</option>
                    <option value="lunas">Sudah Lunas ({debts.filter(d => d.status === 'lunas').length})</option>
                  </select>
                  <ChevronDown className="w-4 h-4 text-slate-500 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={debtSearchQuery}
                    onChange={(e) => setDebtSearchQuery(e.target.value)}
                    placeholder="Cari nama orang atau catatan..."
                    className="w-full pl-9 pr-3 py-2.5 text-xs sm:text-sm bg-[#F2F6F9] border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#009B95] focus:bg-white text-slate-900"
                  />
                </div>

                <button
                  onClick={() => exportDebtsCSV(debts)}
                  className="px-3.5 py-2.5 text-xs sm:text-sm font-semibold text-slate-700 bg-[#F2F6F9] hover:bg-slate-200/70 border border-slate-200 rounded-xl transition-colors cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="w-4 h-4 text-[#008C86]" />
                  <span>Unduh Excel (CSV)</span>
                </button>
              </div>
            </div>

            {/* List Kartu Utang & Piutang */}
            {filteredDebts.length === 0 ? (
              <div className="bg-white border border-slate-200/80 rounded-2xl py-14 text-center shadow-xs px-4">
                <HandCoins className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <h3 className="text-base font-bold text-slate-800">Tidak ada catatan utang atau piutang</h3>
                <p className="text-sm text-slate-500 mt-1 max-w-sm mx-auto">
                  Catat pinjaman yang harus Anda bayar atau uang yang dipinjam orang lain.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredDebts.map((item) => {
                  const isUtang = item.tipe === 'utang';
                  const isLunas = item.status === 'lunas';
                  const terbayar = Math.max(item.totalNominal - item.sisaNominal, 0);
                  const persenLunas = item.totalNominal > 0 ? (terbayar / item.totalNominal) * 100 : 0;

                  const debtTheme = isUtang
                    ? isLunas
                      ? {
                          shell: 'bg-gradient-to-br from-red-50/95 via-[#FFF3F3] to-rose-50/80 border-red-200/85',
                          header: 'bg-gradient-to-r from-red-200/65 via-red-100/85 to-rose-100/75 border-b border-red-200/75',
                          iconBox: 'bg-emerald-600 text-white',
                          typeText: 'text-red-800',
                          track: 'bg-red-100',
                          barFill: 'bg-emerald-500',
                          amountText: 'text-slate-400 line-through',
                          footer: 'bg-red-100/45 border-t border-red-200/65',
                          actionBtn: 'bg-emerald-600 hover:bg-emerald-700',
                        }
                      : {
                          shell: 'bg-gradient-to-br from-red-100/75 via-[#FFF0F0] to-rose-100/65 border-red-200 hover:border-red-300',
                          header: 'bg-gradient-to-r from-red-200/80 via-red-100/90 to-rose-100/80 border-b border-red-200/85',
                          iconBox: 'bg-red-600 text-white',
                          typeText: 'text-red-800',
                          track: 'bg-red-200/70',
                          barFill: 'bg-red-500',
                          amountText: 'text-red-600',
                          footer: 'bg-red-100/65 border-t border-red-200/75',
                          actionBtn: 'bg-red-600 hover:bg-red-700',
                        }
                    : isLunas
                    ? {
                        shell: 'bg-gradient-to-br from-emerald-50/75 via-[#F4FBF8] to-sky-50/75 border-emerald-200/80',
                        header: 'bg-gradient-to-r from-emerald-100/75 to-sky-100/60 border-b border-emerald-200/65',
                        iconBox: 'bg-emerald-600 text-white',
                        typeText: 'text-emerald-800',
                        track: 'bg-emerald-100',
                        barFill: 'bg-emerald-500',
                        amountText: 'text-slate-400 line-through',
                        footer: 'bg-emerald-50/65 border-t border-emerald-200/65',
                        actionBtn: 'bg-emerald-600 hover:bg-emerald-700',
                      }
                    : {
                        shell: 'bg-gradient-to-br from-emerald-50/95 via-[#F5FCF8] to-green-50/80 border-emerald-200/90 hover:border-emerald-300',
                        header: 'bg-gradient-to-r from-emerald-100/85 to-green-100/65 border-b border-emerald-200/75',
                        iconBox: 'bg-emerald-600 text-white',
                        typeText: 'text-emerald-800',
                        track: 'bg-emerald-100',
                        barFill: 'bg-emerald-600',
                        amountText: 'text-emerald-700',
                        footer: 'bg-emerald-100/40 border-t border-emerald-200/65',
                        actionBtn: 'bg-emerald-600 hover:bg-emerald-700',
                      };

                  return (
                    <div 
                      key={item.id}
                      className={`${debtTheme.shell} border rounded-2xl overflow-hidden shadow-xs transition-colors flex flex-col justify-between`}
                    >
                      <div className={`px-5 py-3.5 ${debtTheme.header} flex items-start justify-between gap-3`}>
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`p-2 rounded-xl shadow-xs shrink-0 ${debtTheme.iconBox}`}>
                            {isLunas ? (
                              <CheckCircle2 className="w-4 h-4" />
                            ) : isUtang ? (
                              <HandCoins className="w-4 h-4" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-semibold">
                              <span className={debtTheme.typeText}>
                                {isUtang ? 'Utang Saya' : 'Piutang'}
                              </span>
                              <span className="text-slate-400" aria-hidden="true">·</span>
                              {isLunas ? (
                                <span className="inline-flex items-center gap-1 text-emerald-700">
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Lunas</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-amber-800">
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>Belum Lunas</span>
                                </span>
                              )}
                            </div>
                            <h4 className="text-base font-bold text-slate-900 mt-0.5 truncate">
                              {item.pihak}
                            </h4>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => handleOpenEditDebt(item)}
                            className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-white/80 rounded-lg cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeletingDebtId(item.id)}
                            className="p-1.5 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="p-5 space-y-3">
                        {item.keterangan && (
                          <p className="text-xs text-slate-700 leading-relaxed">
                            {item.keterangan}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                          <span>Mulai: <strong className="text-slate-900">{formatDateIndo(item.tanggalMulai)}</strong></span>
                          {item.jatuhTempo && (
                            <span>Jatuh Tempo: <strong className="text-red-700">{formatDateIndo(item.jatuhTempo)}</strong></span>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <div className={`${debtTheme.track} rounded-full h-2 overflow-hidden`}>
                            <div 
                              className={`h-full rounded-full transition-all duration-300 ${debtTheme.barFill}`}
                              style={{ width: `${Math.min(persenLunas, 100)}%` }}
                            />
                          </div>

                          <div className="flex items-center justify-between text-xs text-slate-600">
                            <span>Total: <strong className="tabular-nums text-slate-900">{displayRp(item.totalNominal)}</strong></span>
                            <span>Terbayar: <strong className="tabular-nums text-slate-900">{persenLunas.toFixed(0)}%</strong></span>
                          </div>
                        </div>
                      </div>

                      <div className={`px-5 py-3.5 ${debtTheme.footer} flex items-center justify-between gap-2`}>
                        <div>
                          <span className="text-xs text-slate-600 block leading-tight">Sisa Belum Lunas</span>
                          <span className={`text-xl font-extrabold tabular-nums tracking-tight ${debtTheme.amountText}`}>
                            {displayRp(item.sisaNominal)}
                          </span>
                        </div>

                        {!isLunas ? (
                          <button
                            onClick={() => handleOpenPayment(item)}
                            className={`px-4 py-2 text-xs font-bold text-white rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs ${debtTheme.actionBtn}`}
                          >
                            {isUtang ? <ArrowDownRight className="w-3.5 h-3.5" /> : <ArrowUpRight className="w-3.5 h-3.5" />}
                            <span>{isUtang ? 'Bayar' : 'Terima'}</span>
                          </button>
                        ) : (
                          <span className="text-xs text-emerald-700 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Lunas</span>
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

          </div>
        )}

      </main>

      {/* Mobile Bottom Navigation Bar (Sticky, height 64px <= 15% mobile height) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-4">
        <button
          type="button"
          onClick={() => setActiveTab('kas')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
            activeTab === 'kas' ? 'text-[#008C86]' : 'text-slate-500'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Beranda</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('petty_cash')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
            activeTab === 'petty_cash' ? 'text-[#008C86]' : 'text-slate-500'
          }`}
        >
          <Banknote className="w-5 h-5" />
          <span>Tunai</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('aset')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
            activeTab === 'aset' ? 'text-[#008C86]' : 'text-slate-500'
          }`}
        >
          <PiggyBank className="w-5 h-5" />
          <span>Tabungan</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('utang_piutang')}
          className={`flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer ${
            activeTab === 'utang_piutang' ? 'text-[#008C86]' : 'text-slate-500'
          }`}
        >
          <HandCoins className="w-5 h-5" />
          <span>Utang</span>
        </button>
      </nav>

      {/* Footer (Doa Rezeki & Keluarga Rochman & Eli) */}
      <footer className="mt-auto border-t border-teal-100 bg-gradient-to-r from-[#F4FAF9] via-white to-[#F7FAFC] pt-4 pb-20 md:py-4">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <div className="leading-relaxed">
            <span className="font-bold text-[#007A75]">Keluarga Rochman & Eli</span>
            <span className="mx-2 text-slate-300" aria-hidden="true">·</span>
            <span>
              Semoga Allah SWT melimpahkan rezeki yang halal, luas, dan penuh berkah bagi keluarga Rochman & Eli, serta menjaga rumah tangga selalu rukun dan bahagia.
            </span>
          </div>
          <div className="font-medium text-slate-500 whitespace-nowrap shrink-0">
            {syncWarning ? 'Penyimpanan Lokal' : 'Tersinkron ke Cloud'}
          </div>
        </div>
      </footer>

      {/* Modal CRUD: Create & Update Transaksi */}
      <TransactionModal
        isOpen={isTxModalOpen}
        onClose={() => {
          setIsTxModalOpen(false);
          setPrefilledAsetId(undefined);
        }}
        onSave={handleSaveTransaction}
        initialData={editingTransaction}
        defaultType={defaultModalType}
        defaultMetodeKas={defaultModalMetodeKas}
        asetList={asetList}
        prefilledAsetId={prefilledAsetId}
        saldoPettyCash={allTimeCashMetrics.saldoPettyCash}
        saldoKasBank={allTimeCashMetrics.saldoKasBank}
      />

      {/* Modal Mutasi Rekening <-> Petty Cash */}
      <PettyCashTransferModal
        isOpen={isPettyCashModalOpen}
        onClose={() => {
          setIsPettyCashModalOpen(false);
          setEditingPettyCashTransfer(null);
        }}
        onSave={handleSaveTransaction}
        initialMode={pettyCashTransferMode}
        initialData={editingPettyCashTransfer}
        saldoKasBank={allTimeCashMetrics.saldoKasBank}
        saldoPettyCash={allTimeCashMetrics.saldoPettyCash}
      />

      {/* Modal CRUD: Create & Update Aset */}
      <AsetModal
        isOpen={isAsetModalOpen}
        onClose={() => setIsAsetModalOpen(false)}
        onSave={handleSaveAset}
        initialData={editingAset}
        defaultGroup={defaultAsetGroup}
        goldPrices={goldPrices}
        goldMetaMap={goldMetaMap}
      />

      {/* Modal Jual Aset / Realisasi Keuntungan */}
      <JualAsetModal
        isOpen={isJualModalOpen}
        onClose={() => {
          setIsJualModalOpen(false);
          setAssetToSell(null);
        }}
        onConfirmJual={handleExecuteJualAset}
        aset={assetToSell}
        cashSavingsList={cashSavingsItems}
        estimatedSellValue={
          assetToSell ? (assetValuations[assetToSell.id]?.displayNominal ?? assetToSell.nominal) : undefined
        }
      />

      {/* Modal CRUD: Create & Update Utang / Piutang */}
      <DebtModal
        isOpen={isDebtModalOpen}
        onClose={() => setIsDebtModalOpen(false)}
        onSave={handleSaveDebt}
        initialData={editingDebt}
        defaultType={defaultDebtType}
      />

      {/* Modal Catat Pembayaran Utang / Piutang (Mengurangi / Menambah Kas) */}
      <DebtPaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => {
          setIsPaymentModalOpen(false);
          setActiveDebtForPayment(null);
        }}
        debt={activeDebtForPayment}
        onSavePayment={handleExecutePayment}
      />

      {/* Dialog Konfirmasi Hapus Transaksi */}
      {deletingTxId && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 shadow-xl border border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Konfirmasi Hapus Transaksi</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus catatan kas ini? Jika transaksi ini terkait pembayaran utang, piutang, atau tabungan, data terkait akan otomatis disesuaikan kembali.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setDeletingTxId(null)}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={() => handleDeleteTransaction(deletingTxId)}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Hapus Aset */}
      {deletingAsetId && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 shadow-xl border border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Konfirmasi Hapus Pos Tabungan</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus pos tabungan ini? Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setDeletingAsetId(null)}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={() => handleDeleteAset(deletingAsetId)}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs cursor-pointer"
              >
                Hapus Tabungan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Hapus Utang / Piutang */}
      {deletingDebtId && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 shadow-xl border border-slate-200 space-y-3">
            <h3 className="text-sm font-bold text-slate-900">Konfirmasi Hapus Catatan</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus catatan utang/piutang ini? Tindakan ini tidak dapat dibatalkan.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setDeletingDebtId(null)}
                className="px-3.5 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={() => handleDeleteDebt(deletingDebtId)}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs cursor-pointer"
              >
                Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Sederhana Doa Rezeki */}
      {isDoaModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-xl border border-teal-100 overflow-hidden">
            <div className="px-5 py-4 bg-gradient-to-r from-[#0A4D4A] to-[#008C86] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-amber-200 shrink-0" />
                <div>
                  <h3 className="text-sm font-bold leading-snug">
                    {DOA_REZEKI_LIST[doaIndex].judul}
                  </h3>
                  <span className="text-xs text-teal-100">
                    {DOA_REZEKI_LIST[doaIndex].sumber} · {doaIndex + 1} dari {DOA_REZEKI_LIST.length}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsDoaModalOpen(false)}
                className="p-1.5 text-teal-100 hover:text-white hover:bg-white/15 rounded-lg cursor-pointer"
                aria-label="Tutup doa"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p
                dir="rtl"
                className="text-xl sm:text-2xl font-semibold text-slate-900 leading-loose text-right bg-teal-50/60 border border-teal-100 rounded-xl px-4 py-3"
              >
                {DOA_REZEKI_LIST[doaIndex].arab}
              </p>

              <div className="space-y-2">
                <p className="text-xs sm:text-sm font-semibold italic text-[#007A75] leading-relaxed">
                  {DOA_REZEKI_LIST[doaIndex].latin}
                </p>
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  "{DOA_REZEKI_LIST[doaIndex].arti}"
                </p>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() =>
                  setDoaIndex((prev) => (prev - 1 + DOA_REZEKI_LIST.length) % DOA_REZEKI_LIST.length)
                }
                className="px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200/70 rounded-lg cursor-pointer inline-flex items-center gap-1"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Sebelumnya</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  setDoaIndex((prev) => (prev + 1) % DOA_REZEKI_LIST.length)
                }
                className="px-3 py-1.5 text-xs font-semibold text-[#008C86] hover:bg-teal-50 rounded-lg cursor-pointer inline-flex items-center gap-1"
              >
                <span>Doa Lainnya</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
