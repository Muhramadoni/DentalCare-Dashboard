import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import DashboardLayout from '../components/DashboardLayout'
import EmptyState from '../components/EmptyState'
import Pagination from '../components/pagination'
import {
    ReservationIcon,
    DoctorIcon,
    EMRIcon,
    ActivityIcon,
    SpinnerIcon,
    ErrorIcon,
} from '../components/icon'
import { calculateDoctorStatus } from '../utils/doctorStatus'
import { API } from '../utils/api'
import { getAuthToken } from '../utils/auth'

// Palet warna batang statistik bernuansa hijau selaras dengan warna hijau pada tag (#adc91f)
const CHART_PALETTE = [
    '#adc91f', // Hijau tag utama (Lime Green)
    '#9bb619', // Olive Lime
    '#b8d626', // Light Lime
    '#8da612', // Deep Lime Green
    '#c3e134', // Soft Lime
    '#7f950f', // Forest Lime
    '#a4c11b', // Medium Lime
    '#71850c', // Dark Lime
    '#cded45', // Bright Lime
    '#637508', // Moss Green
    '#93ad16', // Meadow Green
    '#b1ce23', // Fresh Lime
]

// Hook animasi counter angka dari 0 ke target (easeOut cubic) — hanya berjalan sekali saat awal muat / refresh / login
function useCountUp(target, duration = 1000, start = false) {
    const [count, setCount] = useState(0)
    const hasAnimatedRef = useRef(false)
    const rafRef = useRef(null)

    useEffect(() => {
        if (!start) {
            rafRef.current = requestAnimationFrame(() => setCount(0))
            return () => {
                if (rafRef.current) cancelAnimationFrame(rafRef.current)
            }
        }
        // Jika sudah pernah dianimasikan sekali saat awal masuk, langsung set target tanpa animasi dari 0
        if (hasAnimatedRef.current) {
            rafRef.current = requestAnimationFrame(() => setCount(target))
            return () => {
                if (rafRef.current) cancelAnimationFrame(rafRef.current)
            }
        }
        if (target === 0) {
            rafRef.current = requestAnimationFrame(() => {
                setCount(0)
                hasAnimatedRef.current = true
            })
            return () => {
                if (rafRef.current) cancelAnimationFrame(rafRef.current)
            }
        }
        let startTime = null
        const step = (timestamp) => {
            if (!startTime) startTime = timestamp
            const progress = Math.min((timestamp - startTime) / duration, 1)
            // Easing easeOut cubic agar animasi terasa natural
            const eased = 1 - Math.pow(1 - progress, 3)
            setCount(Math.floor(eased * target))
            if (progress < 1) {
                rafRef.current = requestAnimationFrame(step)
            } else {
                setCount(target)
                hasAnimatedRef.current = true
            }
        }
        rafRef.current = requestAnimationFrame(step)
        return () => {
            if (rafRef.current) cancelAnimationFrame(rafRef.current)
        }
    }, [target, duration, start])

    return count
}

// Helper penghitungan skala sumbu Y (Y-Axis ticks) yang rapi
const getYAxisTicks = (maxVal) => {
    const val = Math.max(maxVal, 4)
    let step
    if (val <= 5) step = 1
    else if (val <= 10) step = 2
    else if (val <= 20) step = 4
    else if (val <= 50) step = 10
    else step = Math.ceil(val / 5)

    const topTick = Math.ceil(val / step) * step
    const ticks = []
    for (let i = 0; i <= topTick; i += step) {
        ticks.push(i)
    }
    return { ticks, maxDisplay: topTick }
}

export default function Dashboard({ onNavigate, onLogout }) {
    const [activeTab, setActiveTab] = useState('ringkasan')
    const [currentPage, setCurrentPage] = useState(1)
    const [selectedTrendTab, setSelectedTrendTab] = useState('diagnosa')
    const [activeBarIdx, setActiveBarIdx] = useState(null)
    const itemsPerPage = 5

    // State untuk data ringkasan dari backend (awal: 0 / kosong)
    const [summary, setSummary] = useState({
        totalReservasiHariIni: 0,
        totalDokter: 0,
        totalDokterAktif: 0,
        totalDokterPraktikHariIni: 0,
        rekapStatus: { appointment: 0, reschedule: 0 },
        daftarReservasi: [],
        riwayatAktivitas: [],
        trenEmr: {
            diagnosa: [],
            regio: [],
            tindakan: [],
            totalRecords: 0,
        },
    })
    const [isLoading, setIsLoading] = useState(true)
    const [error, setError] = useState(null)
    // State animasi awal untuk angka kartu statistik (hanya saat awal muat / refresh / login)
    const [statsReady, setStatsReady] = useState(false)
    // State animasi batang grafik tren EMR
    const [chartReady, setChartReady] = useState(false)

    const handleTabChange = (tabId) => {
        setActiveTab(tabId)
        if (onNavigate) {
            onNavigate(tabId)
        }
    }

    // Helper untuk mengolah tren EMR secara client-side jika diperlukan
    const computeEmrTrends = (records) => {
        const countMap = (key, splitComma = false) => {
            const map = {}
                ; (records || []).forEach((r) => {
                    const val = r[key]
                    if (!val || val === '-' || !val.trim()) return
                    if (splitComma) {
                        String(val).split(/[,;]+/).forEach((s) => {
                            const clean = s.trim()
                            if (clean && clean !== '-') map[clean] = (map[clean] || 0) + 1
                        })
                    } else {
                        const clean = val.trim()
                        map[clean] = (map[clean] || 0) + 1
                    }
                })
            return Object.entries(map)
                .map(([label, count]) => ({ label, count }))
                .sort((a, b) => b.count - a.count)
        }
        return {
            diagnosa: countMap('anamnesa', false),
            regio: countMap('regio', true),
            tindakan: countMap('tindakan', false),
            totalRecords: (records || []).length,
        }
    }

    // Ambil data ringkasan operasional dari Backend API secara real-time
    const fetchSummary = useCallback(async (isSilent = false) => {
        if (!isSilent) {
            setIsLoading(true)
        }
        setError(null)

        try {
            const token = getAuthToken(onLogout)
            if (!token) return

            const [summaryRes, dokterRes, emrRes] = await Promise.all([
                fetch(API.dashboard.summary, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                    },
                }),
                fetch(API.dokter.base, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                    },
                }).catch(() => null),
                fetch(API.emr.base, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`,
                    },
                }).catch(() => null),
            ])

            const result = await summaryRes.json()

            if (!summaryRes.ok || !result.success) {
                if (summaryRes.status === 401) {
                    if (onLogout) onLogout()
                    return
                }
                throw new Error(result?.error?.message || 'Gagal memuat data ringkasan dashboard.')
            }

            let liveActiveDoctorCount = result.data?.totalDokterPraktikHariIni ?? 0

            // Hitung secara real-time dokter yang berstatus AKTIF hari ini (selaras 100% dengan halaman Dokter)
            if (dokterRes && dokterRes.ok) {
                try {
                    const dokterData = await dokterRes.json()
                    if (dokterData.success && Array.isArray(dokterData.data)) {
                        const activeList = dokterData.data.filter((doc) => calculateDoctorStatus(doc).isActive)
                        liveActiveDoctorCount = activeList.length
                    }
                } catch {
                    // Fallback to backend count
                }
            }

            // Dapatkan tren EMR dari backend atau olah langsung dari endpoint rekam-medis
            let trenEmr = result.data?.trenEmr
            if (!trenEmr || !trenEmr.diagnosa || trenEmr.diagnosa.length === 0) {
                if (emrRes && emrRes.ok) {
                    try {
                        const emrData = await emrRes.json()
                        if (emrData.success && Array.isArray(emrData.data)) {
                            trenEmr = computeEmrTrends(emrData.data)
                        }
                    } catch {
                        // ignore
                    }
                }
            }

            setSummary({
                ...result.data,
                totalDokterPraktikHariIni: liveActiveDoctorCount,
                totalDokterAktif: liveActiveDoctorCount,
                trenEmr: trenEmr || {
                    diagnosa: [],
                    regio: [],
                    tindakan: [],
                    totalRecords: 0,
                },
            })
        } catch (err) {
            console.error('Error saat fetch dashboard summary:', err)
            setError(err.message || 'Tidak dapat terhubung ke server backend.')
        } finally {
            setIsLoading(false)
            // Jalankan animasi HANYA saat request bukan silent (awal buka web, refresh halaman, atau pasca login)
            if (!isSilent) {
                setStatsReady(true)
                setChartReady(false)
                setTimeout(() => setChartReady(true), 60)
            }
        }
    }, [onLogout])

    useEffect(() => {
        let isMounted = true

        // Ambil data pertama kali secara async agar tidak memicu setState sinkron di body effect
        Promise.resolve().then(() => {
            if (isMounted) {
                fetchSummary()
            }
        })

        // Refetch otomatis saat jendela/tab browser difokuskan kembali
        const handleFocus = () => {
            fetchSummary(true)
        }
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                fetchSummary(true)
            }
        }
        window.addEventListener('focus', handleFocus)
        document.addEventListener('visibilitychange', handleVisibilityChange)

        return () => {
            isMounted = false
            window.removeEventListener('focus', handleFocus)
            document.removeEventListener('visibilitychange', handleVisibilityChange)
        }
    }, [fetchSummary])

    const reservasiList = summary.daftarReservasi || []
    const aktivitasList = summary.riwayatAktivitas || []

    // Ref untuk menandai inisialisasi tab tren pertama kali agar tidak bentrok dengan fetch summary awal
    const isInitialTrendMount = useRef(true)

    // Animasi ulang batang grafik HANYA saat pengguna mengganti tab (Diagnosa/Regio/Tindakan)
    useEffect(() => {
        if (isInitialTrendMount.current) {
            isInitialTrendMount.current = false
            return
        }
        const resetTimer = setTimeout(() => {
            setChartReady(false)
            setActiveBarIdx(null)
        }, 0)
        const t = setTimeout(() => setChartReady(true), 60)
        return () => {
            clearTimeout(resetTimer)
            clearTimeout(t)
        }
    }, [selectedTrendTab])

    // Nilai animasi counter untuk Stat Cards (hanya terikat pada statsReady, BUKAN selectedTrendTab / chartReady)
    const animatedReservasi = useCountUp(summary.totalReservasiHariIni ?? 0, 1000, statsReady)
    const animatedDokterAktif = useCountUp(
        summary.totalDokterPraktikHariIni ?? summary.totalDokterAktif ?? 0,
        1000,
        statsReady
    )

    // Data tren EMR aktif berdasarkan filter tab (menampilkan semua data tanpa dipotong)
    // Pastikan jika regio gigi berisi lebih dari 1 (dipisah koma), setiap regio dipisah batangnya (chart) secara individual
    const currentChartItems = useMemo(() => {
        const trenData = summary.trenEmr || { diagnosa: [], regio: [], tindakan: [] }
        const rawChartItems =
            selectedTrendTab === 'diagnosa'
                ? trenData.diagnosa || []
                : selectedTrendTab === 'regio'
                    ? trenData.regio || []
                    : trenData.tindakan || []

        if (selectedTrendTab !== 'regio') return rawChartItems

        const map = {}
        rawChartItems.forEach((item) => {
            if (!item || !item.label) return
            const labelStr = String(item.label)
            if (labelStr.includes(',') || labelStr.includes(';')) {
                labelStr.split(/[,;]+/).forEach((sub) => {
                    const clean = sub.trim()
                    if (clean && clean !== '-') {
                        map[clean] = (map[clean] || 0) + (item.count || 1)
                    }
                })
            } else {
                const clean = labelStr.trim()
                if (clean && clean !== '-') {
                    map[clean] = (map[clean] || 0) + (item.count || 0)
                }
            }
        })

        return Object.entries(map)
            .map(([label, count]) => ({ label, count }))
            .sort((a, b) => b.count - a.count)
    }, [selectedTrendTab, summary.trenEmr])

    const maxChartCount = Math.max(...currentChartItems.map((item) => item.count), 0)
    const { ticks: yAxisTicks, maxDisplay: chartMaxDisplay } = getYAxisTicks(maxChartCount)
    const trendLabelName =
        selectedTrendTab === 'diagnosa'
            ? 'Diagnosa'
            : selectedTrendTab === 'regio'
                ? 'Regio (Gigi)'
                : 'Tindakan'

    // Lebar minimum area chart agar seluruh batang dan label tegak tetap lega, tidak terpotong, dan dapat di-scroll horizontal jika banyak
    const chartMinInnerWidth = Math.max(currentChartItems.length * 72, 260)

    const paginatedReservasi = reservasiList.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    )

    return (
        <DashboardLayout
            activeTab={activeTab}
            onTabChange={handleTabChange}
            onLogout={onLogout}
            title="Ringkasan Operasional Klinik"
            subtitle="Laporan rekapitulasi data harian dan aktivitas pelayanan medis untuk evaluasi kinerja klinik secara berkala."
        >
            {/* Penanganan Notifikasi Error */}
            {error && (
                <div className="p-3.5 sm:p-4 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 animate-fadeIn">
                    <div className="flex items-center gap-2">
                        <ErrorIcon className="w-5 h-5 shrink-0 text-red-500" />
                        <span>{error}</span>
                    </div>
                    <button
                        type="button"
                        onClick={fetchSummary}
                        className="px-3 py-1.5 bg-red-600 text-white text-xs font-semibold rounded-lg hover:bg-red-700 transition cursor-pointer self-start sm:self-auto shrink-0"
                    >
                        Coba Lagi
                    </button>
                </div>
            )}

            {/* 2. Top Stat Cards (1 Kolom HP, 2 Kolom Tablet & Desktop) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-5 lg:gap-6">
                {/* Stat Card 1: Total Reservasi Hari Ini */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 lg:p-6 shadow-sm border border-slate-100 flex flex-col justify-between hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm md:text-[15px] font-medium text-gray-600">
                            Jadwal Kunjungan Hari Ini
                        </span>
                        <div className="w-9 h-9 sm:w-10 sm:h-10 lg:w-11 lg:h-11 rounded-full bg-[#49baff] text-white flex items-center justify-center shadow-xs shrink-0">
                            <ReservationIcon className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                        </div>
                    </div>
                    <div className="mt-2.5 sm:mt-4 flex items-center gap-2.5 sm:gap-3">
                        {isLoading ? (
                            <div className="h-9 w-16 bg-slate-100 animate-pulse rounded-md"></div>
                        ) : (
                            <span className="text-[clamp(1.625rem,5vw,2.25rem)] font-bold text-[#49baff] tracking-tight leading-none">
                                {animatedReservasi}
                            </span>
                        )}
                        <span className="bg-[#adc91f] text-white text-[11px] sm:text-xs font-medium px-2.5 sm:px-3 py-0.5 rounded-full shadow-xs">
                            Pasien
                        </span>
                    </div>
                    {/* Rekap Status Sub-informasi */}
                    {!isLoading && summary.rekapStatus && (
                        <div className="mt-3 pt-3 border-t border-slate-50 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
                            <span>Appointment: <strong className="text-slate-700">{summary.rekapStatus.appointment}</strong></span>
                            <span>Reschedule: <strong className="text-slate-700">{summary.rekapStatus.reschedule}</strong></span>
                        </div>
                    )}
                </div>

                {/* Stat Card 2: Dokter Praktik Hari Ini */}
                <div className="bg-white rounded-2xl p-4 sm:p-5 lg:p-6 shadow-sm border border-slate-100 flex flex-col justify-between hover:shadow-md transition-shadow">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm md:text-[15px] font-medium text-gray-600">
                            Dokter Praktik Hari Ini
                        </span>
                        <div className="w-9 h-9 sm:w-10 sm:h-10 lg:w-11 lg:h-11 rounded-full bg-[#49baff] text-white flex items-center justify-center shadow-xs shrink-0">
                            <DoctorIcon className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
                        </div>
                    </div>
                    <div className="mt-2.5 sm:mt-4 flex items-center gap-2.5 sm:gap-3">
                        {isLoading ? (
                            <div className="h-9 w-16 bg-slate-100 animate-pulse rounded-md"></div>
                        ) : (
                            <span className="text-[clamp(1.625rem,5vw,2.25rem)] font-bold text-[#49baff] tracking-tight leading-none">
                                {animatedDokterAktif}
                            </span>
                        )}
                        <span className="bg-[#adc91f] text-white text-[11px] sm:text-xs font-medium px-2.5 sm:px-3 py-0.5 rounded-full shadow-xs">
                            Dokter
                        </span>
                    </div>
                    {!isLoading && (
                        <div className="mt-3 pt-3 border-t border-slate-50 text-xs text-slate-500 font-normal">
                            {(summary.totalDokterPraktikHariIni ?? summary.totalDokterAktif) > 0 ? (
                                <span className="text-emerald-600 font-medium">Dokter memiliki jadwal praktik aktif hari ini</span>
                            ) : (
                                <span>Tidak ada jadwal praktik dokter hari ini</span>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* 3. Baris Grid Tengah: Grafik Batang Tren EMR & Riwayat Aktivitas */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6 items-stretch">
                {/* Card Grafik Batang Tren EMR (span 2) */}
                <div className="lg:col-span-2 min-w-0 bg-white rounded-2xl p-4 sm:p-6 lg:p-7 shadow-sm border border-slate-100 flex flex-col justify-between">
                    {/* Header Card Grafik dengan Filter Switcher */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 pb-4 border-b border-slate-100">
                        <div>
                            <h2 className="text-base sm:text-lg font-semibold text-slate-800 flex items-center gap-2">
                                <EMRIcon className="w-5 h-5 text-slate-700 shrink-0" />
                                <span>Tren Pelayanan Medis</span>
                            </h2>
                            <p className="text-xs sm:text-[13px] text-gray-500 mt-1">
                                Visualisasi tren frekuensi kasus terbanyak pasien klinik
                            </p>
                        </div>

                        {/* Filter Switcher: Diagnosa | Regio | Tindakan */}
                        <div className="grid grid-cols-3 sm:flex items-center gap-1 p-1 bg-slate-100/90 rounded-xl border border-slate-200/80 w-full sm:w-auto">
                            <button
                                type="button"
                                onClick={() => setSelectedTrendTab('diagnosa')}
                                className={`px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer text-center truncate ${selectedTrendTab === 'diagnosa'
                                    ? 'bg-[#adc91f] text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                                    }`}
                            >
                                Diagnosa
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedTrendTab('regio')}
                                className={`px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer text-center truncate ${selectedTrendTab === 'regio'
                                    ? 'bg-[#adc91f] text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                                    }`}
                            >
                                Regio (Gigi)
                            </button>
                            <button
                                type="button"
                                onClick={() => setSelectedTrendTab('tindakan')}
                                className={`px-2 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer text-center truncate ${selectedTrendTab === 'tindakan'
                                    ? 'bg-[#adc91f] text-white shadow-xs'
                                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                                    }`}
                            >
                                Tindakan
                            </button>
                        </div>
                    </div>

                    {/* Area Visualisasi Grafik Batang */}
                    <div className="flex-1 flex flex-col justify-end pt-4 min-h-[250px] sm:min-h-[300px]">
                        {isLoading ? (
                            <div className="h-56 sm:h-64 flex flex-col items-center justify-center gap-2 text-gray-400">
                                <SpinnerIcon className="w-6 h-6 animate-spin text-[#49baff]" />
                                <span className="text-xs">Memuat data grafik tren EMR...</span>
                            </div>
                        ) : currentChartItems.length === 0 ? (
                            <div className="h-56 sm:h-64 flex items-center justify-center">
                                <EmptyState
                                    compact
                                    icon={EMRIcon}
                                    title={`Belum ada data tren ${trendLabelName}`}
                                    description="Data rekam medis yang dicatat di EMR akan otomatis dianalisis dan divisualisasikan grafiknya di sini."
                                />
                            </div>
                        ) : (
                            <div className="flex flex-col w-full">
                                {/* Judul Grafik */}
                                <h3 className="text-center font-bold text-slate-800 text-xs sm:text-sm lg:text-base mb-3 sm:mb-4 select-none tracking-wide">
                                    Grafik Tren {trendLabelName}
                                </h3>

                                {/* Container Utama: Y-Axis di Kiri & Plot Area + X-Axis di Kanan */}
                                <div className="flex w-full items-start">
                                    {/* Sumbu Y */}
                                    <div className="w-6 sm:w-8 lg:w-9 shrink-0 h-44 sm:h-52 lg:h-56 flex flex-col justify-between items-end pr-1.5 sm:pr-2 text-[10px] sm:text-[11px] font-semibold text-slate-500 select-none">
                                        {yAxisTicks.slice().reverse().map((tick, idx) => (
                                            <span
                                                key={idx}
                                                className={`leading-none ${idx === 0 ? 'translate-y-1' : idx === yAxisTicks.length - 1 ? '-translate-y-1' : ''}`}
                                            >
                                                {tick}
                                            </span>
                                        ))}
                                    </div>

                                    {/* Area Grid Chart & Batang (Scrollable horizontal untuk layar HP/Tablet) */}
                                    <div className="flex-1 min-w-0 overflow-x-auto touch-pan-x pb-2">
                                        <div style={{ minWidth: `${chartMinInnerWidth}px` }} className="w-full">
                                            {/* Box Plotting */}
                                            <div className="relative h-44 sm:h-52 lg:h-56 border-l-2 border-b-2 border-slate-300 bg-white shadow-2xs">
                                                {/* Garis Grid Horizontal Lembut */}
                                                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                                                    {yAxisTicks.map((_, idx) => (
                                                        <div
                                                            key={idx}
                                                            className={`w-full border-b ${idx === yAxisTicks.length - 1 ? 'border-transparent' : 'border-slate-100'}`}
                                                        />
                                                    ))}
                                                </div>

                                                {/* Grid Vertikal & Batang */}
                                                <div className="absolute inset-0 flex items-end">
                                                    {currentChartItems.map((item, idx) => {
                                                        const barColor = CHART_PALETTE[idx % CHART_PALETTE.length]
                                                        const heightPercent = chartMaxDisplay > 0 ? (item.count / chartMaxDisplay) * 100 : 0
                                                        const isTapped = activeBarIdx === idx

                                                        return (
                                                            <div
                                                                key={idx}
                                                                onClick={() => setActiveBarIdx((prev) => (prev === idx ? null : idx))}
                                                                className="flex-1 h-full flex flex-col items-center justify-end relative group border-r border-slate-100 last:border-r-0 px-1 sm:px-1.5 cursor-pointer"
                                                            >
                                                                {/* Tooltip Hover (Desktop) atau Tap (HP/Tablet) */}
                                                                <div className={`${isTapped ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'} transition-opacity absolute -top-8 z-30 pointer-events-none`}>
                                                                    <div className="bg-slate-800 text-white text-[11px] font-semibold px-2.5 py-1 rounded shadow-lg whitespace-nowrap">
                                                                        {item.label}: <span className="text-yellow-300 font-bold">{item.count} kasus</span>
                                                                    </div>
                                                                </div>

                                                                {/* Angka Ringkas di Atas Batang */}
                                                                {item.count > 0 && (
                                                                    <span className={`mb-1 text-[10px] sm:text-[11px] font-bold text-slate-600 select-none transition-opacity duration-300 ${chartReady ? 'opacity-100' : 'opacity-0'}`}>
                                                                        {item.count}
                                                                    </span>
                                                                )}

                                                                {/* Batang Solid */}
                                                                <div
                                                                    style={{
                                                                        height: chartReady ? `${Math.max(heightPercent, 2)}%` : '0%',
                                                                        backgroundColor: barColor,
                                                                        transition: `height ${300 + idx * 60}ms cubic-bezier(0.34, 1.56, 0.64, 1)`,
                                                                    }}
                                                                    className="w-full max-w-[28px] sm:max-w-[38px] lg:max-w-[46px] rounded-t-[2px] group-hover:brightness-110 shadow-xs"
                                                                />
                                                            </div>
                                                        )
                                                    })}
                                                </div>
                                            </div>

                                            {/* Sumbu X */}
                                            <div className="flex items-start pt-2.5 pb-2 min-h-[52px]">
                                                {currentChartItems.map((item, idx) => (
                                                    <div
                                                        key={idx}
                                                        className="flex-1 flex flex-col items-center justify-start px-1 text-center"
                                                    >
                                                        <span
                                                            title={item.label}
                                                            className="text-[10px] sm:text-[11px] font-semibold text-slate-700 leading-snug break-words text-center w-full hover:text-[#adc91f] transition-colors cursor-default"
                                                        >
                                                            {item.label}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Keterangan Footer Chart */}
                                <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] sm:text-xs text-gray-400 px-1 border-t border-slate-100 pt-2.5">
                                    <span>* Berdasarkan catatan rekam medis terdaftar</span>
                                    <span className="font-semibold text-slate-500">Satuan: Kasus Pasien</span>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Card Riwayat Aktivitas Real-time (span 1) */}
                <div className="min-w-0 bg-white rounded-2xl p-4 sm:p-6 shadow-sm border border-slate-100 flex flex-col justify-between">
                    <div>
                        <div className="mb-4">
                            <h2 className="text-base sm:text-lg font-semibold text-slate-800 flex items-center gap-2">
                                <ActivityIcon className="w-5 h-5 text-slate-700 shrink-0" />
                                <span>Riwayat Aktivitas</span>
                            </h2>
                            <p className="text-xs sm:text-[13px] text-gray-500 mt-1">
                                Log pembaruan sistem secara real-time
                            </p>
                        </div>

                        {/* List Riwayat Aktivitas */}
                        <div className="space-y-3.5 max-h-[300px] overflow-y-auto pr-1">
                            {isLoading ? (
                                <div className="py-8 text-center text-gray-400 text-xs">
                                    <SpinnerIcon className="w-5 h-5 animate-spin mx-auto text-[#49baff] mb-1" />
                                    <span>Memuat log aktivitas...</span>
                                </div>
                            ) : aktivitasList.length === 0 ? (
                                <div className="py-10 flex items-center justify-center">
                                    <EmptyState
                                        compact
                                        icon={ActivityIcon}
                                        title="Belum ada aktivitas tercatat"
                                        description="Log pembaruan sistem akan muncul otomatis saat ada aktivitas."
                                    />
                                </div>
                            ) : (
                                aktivitasList.map((item) => {
                                    const statusText = item.status || 'Pembaruan'
                                    const isTambah = statusText.toLowerCase() === 'tambah'
                                    const isHapus = statusText.toLowerCase() === 'menghapus' || statusText.toLowerCase() === 'hapus'

                                    const badgeColor = isTambah
                                        ? 'bg-[#d2e8ff] text-[#49baff] border-2 border-[#49baff]'
                                        : isHapus
                                            ? 'bg-[#fddada] text-[#e31e1e] border-2 border-[#fca5a5]'
                                            : 'bg-[#e5ff8f] text-[#adc91f] border-2 border-[#adc91f]'

                                    const iconBg = isTambah
                                        ? 'bg-[#49baff]'
                                        : isHapus
                                            ? 'bg-[#e31e1e]'
                                            : 'bg-[#adc91f]'

                                    return (
                                        <div
                                            key={item.id}
                                            className="flex items-start gap-3 justify-between py-1"
                                        >
                                            <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1">
                                                <div
                                                    className={`w-8 h-8 rounded-full ${iconBg} text-white flex items-center justify-center shrink-0 shadow-xs transition-colors mt-0.5`}
                                                >
                                                    {item.type === 'dokter' ? (
                                                        <DoctorIcon className="w-4 h-4" />
                                                    ) : item.type === 'emr' ? (
                                                        <EMRIcon className="w-4 h-4" />
                                                    ) : (
                                                        <ReservationIcon className="w-4 h-4" />
                                                    )}
                                                </div>
                                                <div className="flex flex-col min-w-0 gap-1">
                                                    <div className="flex items-center gap-1.5 flex-wrap">
                                                        <span
                                                            className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded-full border-2 leading-none shrink-0 ${badgeColor}`}
                                                        >
                                                            {statusText}
                                                        </span>
                                                        <span className="text-[11px] text-gray-400 font-semibold sm:hidden whitespace-nowrap">
                                                            {item.waktu}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs font-medium text-slate-700 leading-snug break-words">
                                                        {item.deskripsi}
                                                    </p>
                                                </div>
                                            </div>
                                            <span className="hidden sm:inline text-xs text-gray-400 font-semibold ml-2 whitespace-nowrap shrink-0 mt-0.5">
                                                {item.waktu}
                                            </span>
                                        </div>
                                    )
                                })
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* 4. Baris Bagian Bawah: Daftar Reservasi Pasien */}
            <div className="w-full md:bg-white md:rounded-2xl md:p-6 lg:p-7 md:shadow-sm md:border md:border-slate-100 flex flex-col">
                <div className="mb-3.5 md:mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                        <h2 className="text-base sm:text-lg font-semibold text-slate-800">
                            Daftar Reservasi Pasien
                        </h2>
                        <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                            Ringkasan Data Reservasi Pasien Berdasarkan Reservasi Via WA
                        </p>
                    </div>
                    <a
                        href="#reservasi"
                        onClick={(e) => {
                            e.preventDefault()
                            if (onNavigate) onNavigate('reservasi')
                        }}
                        className="text-xs sm:text-sm font-semibold text-[#49baff] hover:text-[#2563eb] hover:underline transition-colors cursor-pointer self-start sm:self-auto flex items-center gap-1 shrink-0"
                    >
                        <span>Lihat Semua</span>
                        <span>&rarr;</span>
                    </a>
                </div>

                {/* Tampilan Card Mandiri khusus HP (< 768px) tanpa card pembungkus ganda */}
                <div className="md:hidden space-y-3">
                    {isLoading ? (
                        <div className="bg-white rounded-2xl py-10 shadow-sm border border-slate-100 flex flex-col items-center justify-center gap-2 text-gray-400">
                            <SpinnerIcon className="w-6 h-6 animate-spin text-[#49baff]" />
                            <span className="text-xs">Memuat data reservasi...</span>
                        </div>
                    ) : reservasiList.length === 0 ? (
                        <div className="bg-white rounded-2xl py-10 px-4 shadow-sm border border-slate-100 flex items-center justify-center">
                            <EmptyState
                                icon={ReservationIcon}
                                title="Belum ada data reservasi"
                                description="Jadwal reservasi pasien yang dibuat akan otomatis muncul di sini."
                            />
                        </div>
                    ) : (
                        paginatedReservasi.map((item) => {
                            const isAppointment = item.status === 'Appointment'
                            const rawTime = item.waktuKunjungan || item.waktu_kunjungan || item.waktu || ''
                            const displayTime = rawTime ? (rawTime.includes('WIB') ? rawTime : `${rawTime} WIB`) : '-'

                            return (
                                <div
                                    key={item.id}
                                    className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 space-y-2.5"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <span className="text-sm font-semibold text-slate-800 leading-snug">
                                            {item.namaPasien}
                                        </span>
                                        {isAppointment ? (
                                            <span className="inline-block px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[#d2e8ff] text-[#49baff] border-2 border-[#49baff] shrink-0">
                                                Appointment
                                            </span>
                                        ) : (
                                            <span className="inline-block px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-[#fef08a] text-[#a16207] border-2 border-[#facc15] shrink-0">
                                                Reschedule
                                            </span>
                                        )}
                                    </div>
                                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-200/70 text-xs">
                                        <div>
                                            <span className="block text-[10.5px] text-gray-400 font-medium">Tanggal</span>
                                            <span className="font-medium text-slate-700">
                                                {item.tanggalKunjungan || item.tanggal_kunjungan || item.tanggal || '-'}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="block text-[10.5px] text-gray-400 font-medium">Waktu</span>
                                            <span className="font-medium text-slate-700">{displayTime}</span>
                                        </div>
                                        <div className="col-span-2">
                                            <span className="block text-[10.5px] text-gray-400 font-medium">Dokter</span>
                                            <span className="font-medium text-slate-700">{item.dokter}</span>
                                        </div>
                                    </div>
                                </div>
                            )
                        })
                    )}
                </div>

                {/* Tabel Kontainer Bordered untuk Tablet & Desktop (>= 768px) */}
                <div className="hidden md:block rounded-xl border border-gray-200 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-gray-200 text-xs sm:text-sm font-semibold text-slate-800 bg-white">
                                    <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 whitespace-nowrap">Nama Pasien</th>
                                    <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center whitespace-nowrap">Tanggal Kunjungan</th>
                                    <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center whitespace-nowrap">Waktu Kunjungan</th>
                                    <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center whitespace-nowrap">Dokter</th>
                                    <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center whitespace-nowrap">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 text-xs sm:text-sm font-medium text-slate-700">
                                {isLoading ? (
                                    <tr>
                                        <td colSpan={5} className="py-12 text-center text-gray-400">
                                            <div className="flex flex-col items-center justify-center gap-2">
                                                <SpinnerIcon className="w-6 h-6 animate-spin text-[#49baff]" />
                                                <span className="text-xs">Memuat data reservasi...</span>
                                            </div>
                                        </td>
                                    </tr>
                                ) : reservasiList.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="py-12 text-center">
                                            <EmptyState
                                                icon={ReservationIcon}
                                                title="Belum ada data reservasi"
                                                description="Jadwal reservasi pasien yang dibuat akan otomatis muncul di sini."
                                            />
                                        </td>
                                    </tr>
                                ) : (
                                    paginatedReservasi.map((item) => {
                                        const isAppointment = item.status === 'Appointment'
                                        const rawTime = item.waktuKunjungan || item.waktu_kunjungan || item.waktu || ''
                                        const displayTime = rawTime ? (rawTime.includes('WIB') ? rawTime : `${rawTime} WIB`) : '-'

                                        return (
                                            <tr
                                                key={item.id}
                                                className="hover:bg-gray-50/70 transition-colors"
                                            >
                                                <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-slate-800 font-medium">
                                                    {item.namaPasien}
                                                </td>
                                                <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center text-slate-700 whitespace-nowrap">
                                                    {item.tanggalKunjungan || item.tanggal_kunjungan || item.tanggal || '-'}
                                                </td>
                                                <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center text-slate-700 whitespace-nowrap">
                                                    {displayTime}
                                                </td>
                                                <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center text-slate-700">
                                                    {item.dokter}
                                                </td>
                                                <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center">
                                                    {isAppointment ? (
                                                        <span className="inline-block px-3 py-1 text-xs font-semibold rounded-full bg-[#d2e8ff] text-[#49baff] border-2 border-[#49baff]">
                                                            Appointment
                                                        </span>
                                                    ) : (
                                                        <span className="inline-block px-3 py-1 text-xs font-semibold rounded-full bg-[#fef08a] text-[#a16207] border-2 border-[#facc15]">
                                                            Reschedule
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        )
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Pagination jika data lebih dari itemsPerPage */}
                {reservasiList.length > itemsPerPage && (
                    <Pagination
                        currentPage={currentPage}
                        totalItems={reservasiList.length}
                        itemsPerPage={itemsPerPage}
                        onPageChange={setCurrentPage}
                    />
                )}
            </div>
        </DashboardLayout>
    )
}
