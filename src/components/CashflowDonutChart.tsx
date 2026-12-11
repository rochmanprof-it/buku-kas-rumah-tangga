import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
  PieChart as PieChartIcon,
  X,
  Banknote,
  Landmark,
} from 'lucide-react';
import { KasTransaction, METODE_PETTY_CASH, isPettyCashTransfer } from '../types/finance';
import { formatDateShort, formatRupiah, getMonthNameIndo } from '../utils/formatters';

export type CashflowPeriodValue = '1m' | '3m' | '6m' | '1y' | `month:${string}`;

interface CashflowDonutChartProps {
  transactions: KasTransaction[];
  hideBalances?: boolean;
  onFilterCategoryInHistory?: (kategori: string, jenis: 'pemasukan' | 'pengeluaran', monthKey?: string) => void;
}

const RANGE_OPTIONS: { value: '1m' | '3m' | '6m' | '1y'; label: string; months: number }[] = [
  { value: '1m', label: '1 Bulan Terakhir', months: 1 },
  { value: '3m', label: '3 Bulan Terakhir', months: 3 },
  { value: '6m', label: '6 Bulan Terakhir', months: 6 },
  { value: '1y', label: '1 Tahun Terakhir', months: 12 },
];

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des',
];

const CATEGORY_COLORS = [
  'bg-rose-500',
  'bg-amber-500',
  'bg-orange-500',
  'bg-sky-500',
  'bg-indigo-500',
  'bg-violet-500',
  'bg-teal-500',
];

const INCOME_CATEGORY_COLORS = [
  'bg-[#009B95]',
  'bg-emerald-500',
  'bg-sky-500',
  'bg-indigo-500',
  'bg-amber-500',
];

function getPeriodBounds(period: CashflowPeriodValue): {
  startKey: string;
  endKey: string;
  rangeText: string;
  shortLabel: string;
  specificMonthKey?: string;
} {
  if (period.startsWith('month:')) {
    const ym = period.slice(6);
    const [yStr, mStr] = ym.split('-');
    const year = parseInt(yStr, 10) || new Date().getFullYear();
    const monthNum = parseInt(mStr, 10) || 1;
    const lastDay = new Date(year, monthNum, 0).getDate();
    const fullLabel = getMonthNameIndo(ym);
    return {
      startKey: `${ym}-01`,
      endKey: `${ym}-${String(lastDay).padStart(2, '0')}`,
      rangeText: fullLabel,
      shortLabel: `${SHORT_MONTHS[monthNum - 1] || mStr} ${year}`,
      specificMonthKey: ym,
    };
  }

  const found = RANGE_OPTIONS.find((opt) => opt.value === period) || RANGE_OPTIONS[0];
  const monthsBack = found.months;
  const now = new Date();
  const endYear = now.getFullYear();
  const endMonthIdx = now.getMonth();

  const startDate = new Date(endYear, endMonthIdx - (monthsBack - 1), 1);
  const startYear = startDate.getFullYear();
  const startMonthIdx = startDate.getMonth();

  const startKey = `${startYear}-${String(startMonthIdx + 1).padStart(2, '0')}-01`;
  const lastDayOfEndMonth = new Date(endYear, endMonthIdx + 1, 0).getDate();
  const endKey = `${endYear}-${String(endMonthIdx + 1).padStart(2, '0')}-${String(lastDayOfEndMonth).padStart(2, '0')}`;

  const rangeText =
    monthsBack === 1
      ? `${SHORT_MONTHS[endMonthIdx]} ${endYear}`
      : startYear === endYear
      ? `${SHORT_MONTHS[startMonthIdx]} – ${SHORT_MONTHS[endMonthIdx]} ${endYear}`
      : `${SHORT_MONTHS[startMonthIdx]} ${startYear} – ${SHORT_MONTHS[endMonthIdx]} ${endYear}`;

  return {
    startKey,
    endKey,
    rangeText,
    shortLabel: found.label.replace(' Terakhir', ''),
  };
}

export const CashflowDonutChart: React.FC<CashflowDonutChartProps> = ({
  transactions,
  hideBalances = false,
  onFilterCategoryInHistory,
}) => {
  const [period, setPeriod] = useState<CashflowPeriodValue>('1m');
  const [activeSlice, setActiveSlice] = useState<'pemasukan' | 'pengeluaran' | null>(null);
  const [categoryTab, setCategoryTab] = useState<'pengeluaran' | 'pemasukan'>('pengeluaran');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isCategoryListOpen, setIsCategoryListOpen] = useState(true);

  // Daftar bulan: semua bulan dari transaksi + 12 bulan di tahun berjalan
  const monthOptions = useMemo(() => {
    const monthSet = new Set<string>();
    const nowYear = new Date().getFullYear();
    for (let m = 1; m <= 12; m++) {
      monthSet.add(`${nowYear}-${String(m).padStart(2, '0')}`);
    }
    const txCountByMonth = new Map<string, number>();
    for (const tx of transactions) {
      if (tx.tanggal && tx.tanggal.length >= 7 && !isPettyCashTransfer(tx)) {
        const ym = tx.tanggal.slice(0, 7);
        monthSet.add(ym);
        txCountByMonth.set(ym, (txCountByMonth.get(ym) || 0) + 1);
      }
    }
    return Array.from(monthSet)
      .sort()
      .reverse()
      .map((ym) => ({
        value: `month:${ym}` as CashflowPeriodValue,
        ym,
        label: getMonthNameIndo(ym),
        count: txCountByMonth.get(ym) || 0,
      }));
  }, [transactions]);

  const chartStats = useMemo(() => {
    const { startKey, endKey, rangeText, shortLabel, specificMonthKey } = getPeriodBounds(period);

    let pemasukan = 0;
    let pengeluaran = 0;
    let pemasukanCount = 0;
    let pengeluaranCount = 0;

    const expenseMap = new Map<string, KasTransaction[]>();
    const incomeMap = new Map<string, KasTransaction[]>();

    for (const tx of transactions) {
      if (!tx.tanggal || tx.tanggal < startKey || tx.tanggal > endKey) continue;
      if (isPettyCashTransfer(tx)) continue;

      const nominal = Number(tx.nominal) || 0;
      const kat = tx.kategori || 'Lain-lain';

      if (tx.jenis === 'pemasukan') {
        pemasukan += nominal;
        pemasukanCount += 1;
        const arr = incomeMap.get(kat) || [];
        arr.push(tx);
        incomeMap.set(kat, arr);
      } else {
        pengeluaran += nominal;
        pengeluaranCount += 1;
        const arr = expenseMap.get(kat) || [];
        arr.push(tx);
        expenseMap.set(kat, arr);
      }
    }

    const buildCategories = (map: Map<string, KasTransaction[]>, denominator: number) =>
      Array.from(map.entries())
        .map(([kategori, items]) => {
          const sortedItems = [...items].sort(
            (a, b) => new Date(b.tanggal).getTime() - new Date(a.tanggal).getTime() || b.createdAt - a.createdAt
          );
          const total = sortedItems.reduce((sum, item) => sum + (Number(item.nominal) || 0), 0);
          return {
            kategori,
            total,
            count: sortedItems.length,
            pct: denominator > 0 ? (total / denominator) * 100 : 0,
            items: sortedItems,
          };
        })
        .sort((a, b) => b.total - a.total);

    const expenseCategories = buildCategories(expenseMap, pengeluaran);
    const incomeCategories = buildCategories(incomeMap, pemasukan);

    const totalVolume = pemasukan + pengeluaran;
    const pemasukanPct = totalVolume > 0 ? (pemasukan / totalVolume) * 100 : 0;
    const pengeluaranPct = totalVolume > 0 ? (pengeluaran / totalVolume) * 100 : 0;
    const selisih = pemasukan - pengeluaran;

    return {
      rangeText,
      shortLabel,
      specificMonthKey,
      pemasukan,
      pengeluaran,
      pemasukanCount,
      pengeluaranCount,
      totalVolume,
      pemasukanPct,
      pengeluaranPct,
      selisih,
      expenseCategories,
      incomeCategories,
    };
  }, [transactions, period]);

  const activeCategoryList =
    categoryTab === 'pengeluaran' ? chartStats.expenseCategories : chartStats.incomeCategories;

  const selectedCategoryIndex = useMemo(
    () => activeCategoryList.findIndex((c) => c.kategori === selectedCategory),
    [activeCategoryList, selectedCategory]
  );

  const selectedCategoryObj =
    selectedCategoryIndex >= 0 ? activeCategoryList[selectedCategoryIndex] : null;

  // SVG Donut Geometry
  const size = 188;
  const strokeWidth = 24;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const hasBoth = chartStats.pemasukan > 0 && chartStats.pengeluaran > 0;
  const gapPx = hasBoth ? 4 : 0;
  const usableCircumference = Math.max(circumference - gapPx * 2, 0);

  const incomeArc =
    chartStats.totalVolume > 0
      ? (chartStats.pemasukanPct / 100) * (hasBoth ? usableCircumference : circumference)
      : 0;
  const expenseArc =
    chartStats.totalVolume > 0
      ? (chartStats.pengeluaranPct / 100) * (hasBoth ? usableCircumference : circumference)
      : 0;

  const expenseOffset = -(incomeArc + (hasBoth ? gapPx : 0));

  const formatNominal = (val: number) => (hideBalances ? 'Rp ••••••' : formatRupiah(val));

  return (
    <section className="bg-white border border-slate-200/80 rounded-2xl shadow-xs overflow-hidden">
      {/* Header Kartu Grafik */}
      <div className="px-4 sm:px-6 py-4 bg-gradient-to-r from-[#F3FBF9] via-white to-[#F7F9FC] border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#00A39D] to-[#0B6662] text-white flex items-center justify-center shadow-xs shrink-0">
            <PieChartIcon className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-slate-900 leading-tight truncate">
              Ringkasan Masuk & Keluar
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              Periode: <span className="font-semibold text-[#008C86]">{chartStats.rangeText}</span>
            </p>
          </div>
        </div>

        {/* Dropdown Rentang Waktu / Per Bulan */}
        <div className="relative shrink-0">
          <select
            aria-label="Pilih rentang waktu atau bulan tertentu untuk grafik"
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value as CashflowPeriodValue);
              setSelectedCategory(null);
            }}
            className="appearance-none bg-teal-50/80 hover:bg-teal-100/70 border border-teal-200/80 text-teal-950 text-xs sm:text-sm font-semibold rounded-xl pl-3.5 pr-9 py-2 cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#009B95]"
          >
            <optgroup label="Rentang Waktu">
              {RANGE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="Pilih Per Bulan">
              {monthOptions.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}{m.count > 0 ? ` (${m.count})` : ''}
                </option>
              ))}
            </optgroup>
          </select>
          <ChevronDown className="w-4 h-4 text-teal-700 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
        </div>
      </div>

      {/* Isi Grafik & Rincian */}
      {chartStats.totalVolume === 0 ? (
        <div className="px-6 py-10 text-center">
          <p className="text-sm font-bold text-slate-700">
            Belum ada catatan uang masuk atau keluar pada {chartStats.rangeText}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Coba pilih bulan lain atau rentang 3 / 6 / 12 bulan dari dropdown di kanan atas.
          </p>
        </div>
      ) : (
        <div className="p-4 sm:p-6 space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Kolom Kiri: Donut Chart SVG */}
            <div className="lg:col-span-5 flex flex-col items-center justify-center pt-1">
              <div className="relative w-[188px] h-[188px] flex items-center justify-center">
                <svg
                  width={size}
                  height={size}
                  viewBox={`0 0 ${size} ${size}`}
                  className="-rotate-90 overflow-visible"
                  role="img"
                  aria-label={`Grafik lingkaran pemasukan ${chartStats.pemasukanPct.toFixed(0)} persen dan pengeluaran ${chartStats.pengeluaranPct.toFixed(0)} persen`}
                >
                  <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    stroke="#EEF2F6"
                    strokeWidth={strokeWidth}
                  />

                  {chartStats.pemasukan > 0 && (
                    <circle
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      fill="none"
                      stroke="#009B95"
                      strokeWidth={activeSlice === 'pemasukan' ? strokeWidth + 4 : strokeWidth}
                      strokeLinecap="round"
                      strokeDasharray={`${incomeArc} ${circumference}`}
                      strokeDashoffset={0}
                      className="transition-all duration-300 cursor-pointer"
                      opacity={activeSlice === 'pengeluaran' ? 0.45 : 1}
                      onMouseEnter={() => setActiveSlice('pemasukan')}
                      onMouseLeave={() => setActiveSlice(null)}
                      onClick={() => {
                        setActiveSlice((prev) => (prev === 'pemasukan' ? null : 'pemasukan'));
                        setCategoryTab('pemasukan');
                        setSelectedCategory(null);
                        setIsCategoryListOpen(true);
                      }}
                    />
                  )}

                  {chartStats.pengeluaran > 0 && (
                    <circle
                      cx={size / 2}
                      cy={size / 2}
                      r={radius}
                      fill="none"
                      stroke="#F43F5E"
                      strokeWidth={activeSlice === 'pengeluaran' ? strokeWidth + 4 : strokeWidth}
                      strokeLinecap="round"
                      strokeDasharray={`${expenseArc} ${circumference}`}
                      strokeDashoffset={expenseOffset}
                      className="transition-all duration-300 cursor-pointer"
                      opacity={activeSlice === 'pemasukan' ? 0.45 : 1}
                      onMouseEnter={() => setActiveSlice('pengeluaran')}
                      onMouseLeave={() => setActiveSlice(null)}
                      onClick={() => {
                        setActiveSlice((prev) => (prev === 'pengeluaran' ? null : 'pengeluaran'));
                        setCategoryTab('pengeluaran');
                        setSelectedCategory(null);
                        setIsCategoryListOpen(true);
                      }}
                    />
                  )}
                </svg>

                {/* Info Tengah Donut */}
                <div className="absolute inset-6 rounded-full flex flex-col items-center justify-center text-center pointer-events-none px-2">
                  {activeSlice === 'pemasukan' ? (
                    <>
                      <span className="text-xs font-semibold text-[#008C86]">Uang Masuk</span>
                      <span className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                        {chartStats.pemasukanPct.toFixed(0)}%
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600 tabular-nums truncate max-w-full">
                        {formatNominal(chartStats.pemasukan)}
                      </span>
                    </>
                  ) : activeSlice === 'pengeluaran' ? (
                    <>
                      <span className="text-xs font-semibold text-rose-600">Pengeluaran</span>
                      <span className="text-xl font-extrabold text-slate-900 tabular-nums mt-0.5">
                        {chartStats.pengeluaranPct.toFixed(0)}%
                      </span>
                      <span className="text-[11px] font-semibold text-slate-600 tabular-nums truncate max-w-full">
                        {formatNominal(chartStats.pengeluaran)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[11px] font-semibold text-slate-500">
                        {chartStats.selisih >= 0 ? 'Sisa Bersih' : 'Lebih Keluar'}
                      </span>
                      <span
                        className={`text-sm sm:text-base font-extrabold tabular-nums mt-0.5 leading-tight ${
                          chartStats.selisih >= 0 ? 'text-[#008C86]' : 'text-rose-600'
                        }`}
                      >
                        {hideBalances
                          ? 'Rp ••••••'
                          : `${chartStats.selisih >= 0 ? '+' : '-'}${formatRupiah(
                              Math.abs(chartStats.selisih)
                            )}`}
                      </span>
                      <span className="text-[11px] text-slate-400 mt-0.5 truncate max-w-[110px]">
                        {chartStats.shortLabel}
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* 2 Kartu Ringkas Masuk vs Keluar di bawah Donut */}
              <div className="grid grid-cols-2 gap-2.5 w-full mt-5">
                <button
                  type="button"
                  onMouseEnter={() => setActiveSlice('pemasukan')}
                  onMouseLeave={() => setActiveSlice(null)}
                  onClick={() => {
                    setCategoryTab('pemasukan');
                    setSelectedCategory(null);
                    setIsCategoryListOpen(true);
                  }}
                  className={`text-left p-3 rounded-2xl border transition-all cursor-pointer ${
                    categoryTab === 'pemasukan'
                      ? 'bg-gradient-to-br from-teal-50 to-emerald-50 border-teal-300 shadow-xs'
                      : 'bg-[#F4FAF9] border-teal-100 hover:border-teal-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-teal-900">
                      <span className="w-2 h-2 rounded-full bg-[#009B95] shrink-0" />
                      <span>Masuk</span>
                    </span>
                    <span className="inline-flex items-center text-[11px] font-bold text-[#008C86] tabular-nums">
                      <ArrowUpRight className="w-3 h-3" />
                      {chartStats.pemasukanPct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="text-sm sm:text-base font-extrabold text-slate-900 tabular-nums mt-1 truncate">
                    {formatNominal(chartStats.pemasukan)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {chartStats.pemasukanCount} catatan
                  </div>
                </button>

                <button
                  type="button"
                  onMouseEnter={() => setActiveSlice('pengeluaran')}
                  onMouseLeave={() => setActiveSlice(null)}
                  onClick={() => {
                    setCategoryTab('pengeluaran');
                    setSelectedCategory(null);
                    setIsCategoryListOpen(true);
                  }}
                  className={`text-left p-3 rounded-2xl border transition-all cursor-pointer ${
                    categoryTab === 'pengeluaran'
                      ? 'bg-gradient-to-br from-rose-50 to-orange-50/60 border-rose-300 shadow-xs'
                      : 'bg-[#FFF5F6] border-rose-100 hover:border-rose-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-rose-900">
                      <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
                      <span>Keluar</span>
                    </span>
                    <span className="inline-flex items-center text-[11px] font-bold text-rose-600 tabular-nums">
                      <ArrowDownRight className="w-3 h-3" />
                      {chartStats.pengeluaranPct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="text-sm sm:text-base font-extrabold text-slate-900 tabular-nums mt-1 truncate">
                    {formatNominal(chartStats.pengeluaran)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    {chartStats.pengeluaranCount} catatan
                  </div>
                </button>
              </div>
            </div>

            {/* Kolom Kanan: Rincian Kategori (Bisa Dilipat agar Lebih Rapi) */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setIsCategoryListOpen((prev) => !prev)}
                  className="text-left group cursor-pointer min-w-0"
                  aria-expanded={isCategoryListOpen}
                >
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#008C86] transition-colors">
                      {categoryTab === 'pengeluaran'
                        ? 'Rincian Pengeluaran per Kategori'
                        : 'Rincian Pemasukan per Kategori'}
                    </h3>
                    <span className="text-xs font-semibold text-slate-400">
                      ({activeCategoryList.length})
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {isCategoryListOpen
                      ? 'Klik salah satu kategori untuk melihat detail ke mana saja uangnya.'
                      : activeCategoryList.length > 0
                      ? `Terbesar: ${activeCategoryList[0].kategori} (${activeCategoryList[0].pct.toFixed(0)}%) — klik untuk buka`
                      : 'Klik untuk membuka rincian kategori.'}
                  </p>
                </button>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {/* Switcher Kategori Keluar vs Masuk */}
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200/70">
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryTab('pengeluaran');
                        setSelectedCategory(null);
                        setIsCategoryListOpen(true);
                      }}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        categoryTab === 'pengeluaran'
                          ? 'bg-rose-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Pengeluaran
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCategoryTab('pemasukan');
                        setSelectedCategory(null);
                        setIsCategoryListOpen(true);
                      }}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        categoryTab === 'pemasukan'
                          ? 'bg-[#009B95] text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Pemasukan
                    </button>
                  </div>

                  {/* Tombol Lipat / Buka */}
                  <button
                    type="button"
                    onClick={() => setIsCategoryListOpen((prev) => !prev)}
                    aria-expanded={isCategoryListOpen}
                    className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-[#F2F6F9] hover:bg-slate-200/80 border border-slate-200 rounded-xl transition-colors cursor-pointer inline-flex items-center gap-1"
                  >
                    <span>{isCategoryListOpen ? 'Lipat' : 'Buka'}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-500 transition-transform duration-200 ${
                        isCategoryListOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                </div>
              </div>

              {isCategoryListOpen && (
                activeCategoryList.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200/70 text-center text-xs text-slate-500">
                    Belum ada catatan {categoryTab} pada periode ini.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                    {activeCategoryList.map((cat, idx) => {
                      const isSelected = selectedCategory === cat.kategori;
                      const barColor =
                        categoryTab === 'pengeluaran'
                          ? CATEGORY_COLORS[idx % CATEGORY_COLORS.length]
                          : INCOME_CATEGORY_COLORS[idx % INCOME_CATEGORY_COLORS.length];

                      return (
                        <div key={cat.kategori} className="space-y-2">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedCategory((prev) =>
                                prev === cat.kategori ? null : cat.kategori
                              )
                            }
                            className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer ${
                              isSelected
                                ? categoryTab === 'pengeluaran'
                                  ? 'bg-rose-50/90 border-rose-300 shadow-xs'
                                  : 'bg-teal-50/90 border-teal-300 shadow-xs'
                                : 'bg-[#F8FAFC] hover:bg-slate-100/80 border-slate-200/70'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <ChevronRight
                                  className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                                    isSelected ? 'rotate-90 text-slate-800' : ''
                                  }`}
                                />
                                <span className="font-bold text-slate-800 truncate">{cat.kategori}</span>
                                <span className="text-slate-400 shrink-0">({cat.count})</span>
                              </div>
                              <span className="font-bold text-slate-900 tabular-nums shrink-0">
                                {formatNominal(cat.total)}{' '}
                                <span className="text-slate-500 font-semibold">({cat.pct.toFixed(0)}%)</span>
                              </span>
                            </div>
                            <div className="w-full h-1.5 bg-slate-200/70 rounded-full overflow-hidden mt-2">
                              <div
                                className={`h-full ${barColor} rounded-full transition-all duration-300`}
                                style={{ width: `${Math.min(cat.pct, 100)}%` }}
                              />
                            </div>
                          </button>

                          {/* Rincian Item dalam Kategori yang Diklik */}
                          {isSelected && selectedCategoryObj && (
                            <div className="ml-2 sm:ml-4 p-3.5 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-2.5">
                              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                                <span className="text-xs font-bold text-slate-800">
                                  Detail {selectedCategoryObj.kategori} ({selectedCategoryObj.count} catatan)
                                </span>
                                <div className="flex items-center gap-2">
                                  {onFilterCategoryInHistory && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onFilterCategoryInHistory(
                                          selectedCategoryObj.kategori,
                                          categoryTab,
                                          chartStats.specificMonthKey
                                        )
                                      }
                                      className="text-[11px] font-bold text-[#008C86] hover:underline cursor-pointer"
                                    >
                                      Lihat di Riwayat →
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setSelectedCategory(null)}
                                    className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
                                    aria-label="Tutup detail kategori"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              <div className="divide-y divide-slate-100">
                                {selectedCategoryObj.items.map((tx) => {
                                  const isCash = tx.metodeKas === METODE_PETTY_CASH;
                                  return (
                                    <div
                                      key={tx.id}
                                      className="py-2 first:pt-0 last:pb-0 flex items-start justify-between gap-3 text-xs"
                                    >
                                      <div className="min-w-0">
                                        <div className="font-semibold text-slate-900 leading-snug">
                                          {tx.keterangan || tx.kategori}
                                        </div>
                                        <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-1.5">
                                          <span>{formatDateShort(tx.tanggal)}</span>
                                          <span>·</span>
                                          <span className="inline-flex items-center gap-1">
                                            {isCash ? (
                                              <>
                                                <Banknote className="w-3 h-3 text-[#008C86]" />
                                                <span>Uang Tunai</span>
                                              </>
                                            ) : (
                                              <>
                                                <Landmark className="w-3 h-3 text-slate-400" />
                                                <span>{tx.metodeKas || 'Rekening'}</span>
                                              </>
                                            )}
                                          </span>
                                        </div>
                                      </div>
                                      <span
                                        className={`font-bold tabular-nums shrink-0 ${
                                          categoryTab === 'pengeluaran'
                                            ? 'text-rose-600'
                                            : 'text-[#008C86]'
                                        }`}
                                      >
                                        {hideBalances
                                          ? 'Rp ••••••'
                                          : `${categoryTab === 'pengeluaran' ? '-' : '+'}${formatRupiah(
                                              tx.nominal
                                            )}`}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
