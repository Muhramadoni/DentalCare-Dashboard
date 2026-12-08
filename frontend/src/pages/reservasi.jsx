import { useState, useEffect, useCallback, useMemo } from 'react'
import DashboardLayout from '../components/DashboardLayout'
import EmptyState from '../components/EmptyState'
import { ReservationModal } from '../components/modals'
import ConfirmModal from '../components/ConfirmModal'
import Pagination from '../components/pagination'
import {
    ReservationIcon,
    SearchIcon,
    ChevronDownIcon,
    PlusIcon,
    EditIcon,
    TrashIcon,
    SpinnerIcon,
    ErrorIcon,
    CheckIcon,
    ClearIcon,
} from '../components/icon'
import { API } from '../utils/api'
import { getAuthToken } from '../utils/auth'
import { toDateInputValue } from '../utils/date'

// Helper ekstraksi format YYYY-MM-DD dari item reservasi
const getReservasiDateKey = (item) => {
    if (!item) return ''
    if (item.tanggalIso && /^\d{4}-\d{2}-\d{2}$/.test(item.tanggalIso)) {
        return item.tanggalIso
    }
    const raw = item.tanggal_kunjungan || item.tanggalKunjungan || item.tanggal || ''
    const str = String(raw).trim()
    if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
        return str.slice(0, 10)
    }
    return toDateInputValue(str)
}

// Helper pengurutan daftar reservasi: tanggal_kunjungan DESC, lalu id DESC (selaras 100% dengan backend)
const sortReservasiList = (list) => {
    return [...list].sort((a, b) => {
        const dateA = getReservasiDateKey(a)
        const dateB = getReservasiDateKey(b)

        if (dateA !== dateB) {
            // Tanggal menurun: tanggal lebih baru di atas (misal 27 di atas 26)
            return dateB.localeCompare(dateA)
        }
        // Jika tanggal sama, urutkan berdasarkan id menurun
        return (Number(b.id) || 0) - (Number(a.id) || 0)
    })
}

export default function Reservasi({ onNavigate, onLogout }) {
    const [activeTab, setActiveTab] = useState('reservasi')

    // State data reservasi dari backend (awal: kosong total sesuai instruksi)
    const [reservasiList, setReservasiList] = useState([])
    const [doctors, setDoctors] = useState([])

    // State Loading & Error & Toast
    const [isLoading, setIsLoading] = useState(true)
    const [apiError, setApiError] = useState(null)
    const [toastMessage, setToastMessage] = useState(null)

    // State Filter & Pencarian
    const [searchQuery, setSearchQuery] = useState('')
    const [statusFilter, setStatusFilter] = useState('Semua Status')
    const [currentPage, setCurrentPage] = useState(1)
    const itemsPerPage = 5

    // State Modal Pop-up (Tambah & Update)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [editingItem, setEditingItem] = useState(null)

    // State Modal Konfirmasi Hapus Reservasi
    const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, id: null, nama: '' })

    // 1. Ambil daftar reservasi dari REST API (GET /api/v1/reservasi)
    const fetchReservasi = useCallback(async () => {
        setIsLoading(true)
        setApiError(null)

        try {
            const token = getAuthToken(onLogout)
            if (!token) return

            const response = await fetch(API.reservasi.base, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                if (response.status === 401 && onLogout) {
                    onLogout()
                    return
                }
                throw new Error(result?.error?.message || 'Gagal memuat data reservasi.')
            }

            setReservasiList(result.data || [])
        } catch (err) {
            console.error('Error saat fetch reservasi:', err)
            setApiError(err.message || 'Tidak dapat terhubung ke server backend.')
        } finally {
            setIsLoading(false)
        }
    }, [onLogout])

    // 2. Ambil daftar dokter aktif untuk dropdown modal (GET /api/v1/reservasi/doctors)
    const fetchDoctors = useCallback(async () => {
        try {
            const token = getAuthToken(onLogout)
            if (!token) return

            const response = await fetch(API.reservasi.doctors, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
            })

            const result = await response.json()
            if (response.ok && result.success && Array.isArray(result.data)) {
                setDoctors(result.data)
            }
        } catch (err) {
            console.error('Error saat fetch doctors:', err)
        }
    }, [onLogout])

    useEffect(() => {
        let isMounted = true
        Promise.resolve().then(() => {
            if (!isMounted) return
            fetchReservasi()
            fetchDoctors()
        })
        return () => {
            isMounted = false
        }
    }, [fetchReservasi, fetchDoctors])

    // Helper untuk mengubah filter sekaligus mereset pagination ke halaman 1
    const applyFilter = useCallback((setter, value) => {
        setter(value)
        setCurrentPage(1)
    }, [])

    // Notifikasi toast otomatis hilang setelah 4 detik
    useEffect(() => {
        if (!toastMessage) return
        const timer = setTimeout(() => {
            setToastMessage(null)
        }, 4000)
        return () => clearTimeout(timer)
    }, [toastMessage])

    const handleTabChange = (tabId) => {
        setActiveTab(tabId)
        if (onNavigate) {
            onNavigate(tabId)
        }
    }

    // Filter pencarian cepat nama pasien (<30 detik sesuai Target G1) & status filter
    const filteredList = useMemo(() => {
        return reservasiList.filter((item) => {
            const patientName = (item.namaPasien || '').toLowerCase()
            const matchesSearch = patientName.includes(searchQuery.toLowerCase().trim())
            const matchesStatus =
                statusFilter === 'Semua Status' || item.status === statusFilter
            return matchesSearch && matchesStatus
        })
    }, [reservasiList, searchQuery, statusFilter])

    // Buka Modal Tambah
    const handleOpenAddModal = () => {
        setEditingItem(null)
        setIsModalOpen(true)
        fetchDoctors()
    }

    // Buka Modal Edit
    const handleOpenEditModal = (item) => {
        setEditingItem(item)
        setIsModalOpen(true)
        fetchDoctors()
    }

    // Simpan Data (POST Tambah Baru atau PUT Update)
    const handleSaveReservasi = async (data) => {
        const token = getAuthToken(onLogout)
        if (!token) return

        // Validasi Anti Duplikasi Data Reservasi di Frontend
        const isDuplicate = reservasiList.some((item) => {
            if (editingItem && item.id === editingItem.id) return false

            const samePasien = (item.namaPasien || item.nama || '').trim().toLowerCase() === (data.namaPasien || '').trim().toLowerCase()
            const itemDate = item.tanggal_kunjungan || item.tanggal || ''
            const inputDate = data.tanggal_kunjungan || data.tanggal || ''
            const sameDate = itemDate === inputDate
            const itemWaktu = (item.waktu_kunjungan || item.waktu || '').trim().toLowerCase()
            const inputWaktu = (data.waktu_kunjungan || data.waktu || '').trim().toLowerCase()
            const sameWaktu = itemWaktu === inputWaktu
            const sameDokter = (item.dokter || '').trim().toLowerCase() === (data.dokter || '').trim().toLowerCase()

            return samePasien && sameDate && sameWaktu && sameDokter
        })

        if (isDuplicate) {
            setToastMessage({
                type: 'error',
                text: `Data reservasi untuk pasien "${data.namaPasien}" dengan dokter "${data.dokter}" pada tanggal dan jam kunjungan tersebut sudah pernah dibuat sebelumnya!`,
            })
            return
        }

        let isSameTanggal = true
        if (editingItem) {
            const isSamePasien = (data.namaPasien || '').trim().toLowerCase() === (editingItem.namaPasien || '').trim().toLowerCase()
            const origTanggal = (editingItem.tanggalIso || toDateInputValue(editingItem.tanggal_kunjungan || editingItem.tanggalKunjungan || editingItem.tanggal || '')).trim()
            const inputTanggal = toDateInputValue(data.tanggal_kunjungan || data.tanggal || '').trim()
            isSameTanggal = inputTanggal === origTanggal
            const origTime = (editingItem.waktu || editingItem.waktu_kunjungan || '').replace(':', '.').replace(/[^\d.]/g, '').trim()
            const isSameWaktu = String(data.waktu || '').trim() === origTime
            const isSameDokter = (data.dokter || '').trim().toLowerCase() === (editingItem.dokter || '').trim().toLowerCase()
            const isSameStatus = (data.status || '').trim().toLowerCase() === (editingItem.status || '').trim().toLowerCase()

            if (isSamePasien && isSameTanggal && isSameWaktu && isSameDokter && isSameStatus) {
                setIsModalOpen(false)
                setToastMessage({
                    type: 'error',
                    text: 'Anda belum mengubah data apapun pada reservasi ini.',
                })
                return
            }
        }

        try {
            if (editingItem) {
                // PUT /api/v1/reservasi/:id
                const response = await fetch(`${API.reservasi.base}/${editingItem.id}`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        namaPasien: data.namaPasien,
                        tanggal: data.tanggal,
                        tanggal_kunjungan: data.tanggal_kunjungan || data.tanggal,
                        waktu: data.waktu,
                        waktu_kunjungan: data.waktu_kunjungan || data.waktu,
                        dokter: data.dokter,
                        dokter_id: data.dokter_id,
                        status: data.status,
                    }),
                })

                const result = await response.json()
                if (!response.ok || !result.success) {
                    throw new Error(result?.error?.message || 'Gagal memperbarui reservasi.')
                }

                // Update list state lokal:
                // Jika tanggal kunjungan diubah, urutkan ulang sesuai tanggal kunjungan menurun (dan ID menurun)
                // sehingga jika tanggal lebih baru naik ke atas, dan jika diubah menjadi tanggal lebih lama akan turun berurutan
                if (!isSameTanggal) {
                    setReservasiList((prev) => {
                        const updatedList = prev.map((item) => (item.id === editingItem.id ? result.data : item))
                        return sortReservasiList(updatedList)
                    })
                    setCurrentPage(1)
                } else {
                    setReservasiList((prev) =>
                        prev.map((item) => (item.id === editingItem.id ? result.data : item))
                    )
                }
                setToastMessage({ type: 'success', text: 'Data reservasi berhasil diperbarui!' })
            } else {
                // POST /api/v1/reservasi
                const response = await fetch(API.reservasi.base, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        namaPasien: data.namaPasien,
                        tanggal: data.tanggal,
                        tanggal_kunjungan: data.tanggal_kunjungan || data.tanggal,
                        waktu: data.waktu,
                        waktu_kunjungan: data.waktu_kunjungan || data.waktu,
                        dokter: data.dokter,
                        dokter_id: data.dokter_id,
                        status: data.status,
                    }),
                })

                const result = await response.json()
                if (!response.ok || !result.success) {
                    throw new Error(result?.error?.message || 'Gagal membuat reservasi baru.')
                }

                // Tambahkan reservasi baru dan urutkan sesuai tanggal kunjungan (dan ID)
                setReservasiList((prev) => sortReservasiList([result.data, ...prev]))
                setCurrentPage(1)
                setToastMessage({ type: 'success', text: 'Reservasi baru berhasil ditambahkan!' })
            }
        } catch (err) {
            console.error('Error saat menyimpan reservasi:', err)
            setToastMessage({
                type: 'error',
                text: err.message || 'Terjadi kesalahan saat menyimpan data.',
            })
        }
    }

    // Trigger Buka Modal Konfirmasi Hapus Reservasi
    const handleDeleteReservasi = (id, nama) => {
        setDeleteConfirm({ isOpen: true, id, nama })
    }

    // Eksekusi Hapus Reservasi setelah Konfirmasi (DELETE /api/v1/reservasi/:id)
    const handleConfirmDeleteReservasi = async () => {
        const { id, nama } = deleteConfirm
        if (!id) return

        const token = getAuthToken(onLogout)
        if (!token) return

        try {
            const response = await fetch(`${API.reservasi.base}/${id}`, {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
            })

            const result = await response.json()
            if (!response.ok || !result.success) {
                throw new Error(result?.error?.message || 'Gagal menghapus reservasi.')
            }

            setReservasiList((prev) => prev.filter((item) => item.id !== id))
            setToastMessage({
                type: 'success',
                text: `Reservasi pasien "${nama}" berhasil dihapus!`,
            })
        } catch (err) {
            console.error('Error saat menghapus reservasi:', err)
            setToastMessage({
                type: 'error',
                text: err.message || 'Terjadi kesalahan saat menghapus data.',
            })
        } finally {
            setDeleteConfirm({ isOpen: false, id: null, nama: '' })
        }
    }

    const paginatedList = filteredList.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    )

    return (
        <DashboardLayout
            activeTab={activeTab}
            onTabChange={handleTabChange}
            onLogout={onLogout}
            title="Kelola Reservasi Pasien"
            subtitle="Kelola seluruh daftar reservasi, jadwal kedatangan, dan status kunjungan pasien secara terpusat."
        >
            {/* Toast Alert Notifikasi */}
            {toastMessage && (
                <div
                    className={`flex items-center justify-between sm:justify-start gap-2.5 px-4 py-2.5 rounded-xl border text-xs sm:text-sm font-medium animate-fadeIn shadow-xs w-full sm:w-auto sm:self-end transition-all ${
                        toastMessage.type === 'error' || toastMessage.type === 'danger'
                            ? 'bg-red-50 border-red-200 text-red-700'
                            : toastMessage.type === 'warning'
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    }`}
                >
                    <div className="flex items-center gap-2 min-w-0">
                        {toastMessage.type === 'error' || toastMessage.type === 'danger' ? (
                            <ErrorIcon className="w-4 h-4 text-red-600 shrink-0" />
                        ) : toastMessage.type === 'warning' ? (
                            <ErrorIcon className="w-4 h-4 text-amber-600 shrink-0" />
                        ) : (
                            <CheckIcon className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        <span className="break-words">{toastMessage.text}</span>
                    </div>
                    <button
                        type="button"
                        onClick={() => setToastMessage(null)}
                        className={`ml-2 p-1 cursor-pointer hover:opacity-75 shrink-0 ${
                            toastMessage.type === 'error' || toastMessage.type === 'danger'
                                ? 'text-red-500 hover:text-red-700'
                                : toastMessage.type === 'warning'
                                    ? 'text-amber-500 hover:text-amber-700'
                                    : 'text-emerald-500 hover:text-emerald-700'
                        }`}
                        aria-label="Tutup notifikasi"
                    >
                        <ClearIcon className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            {/* Banner Error jika API gagal */}
            {apiError && (
                <div className="p-3.5 sm:p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-2.5">
                        <ErrorIcon className="w-5 h-5 text-red-500 shrink-0" />
                        <span>{apiError}</span>
                    </div>
                    <button
                        type="button"
                        onClick={fetchReservasi}
                        className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-medium text-xs hover:bg-red-700 transition-colors cursor-pointer self-start sm:self-auto shrink-0"
                    >
                        Coba Lagi
                    </button>
                </div>
            )}

            {/* 2. Top Filter & Action Bar Card */}
            <div className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-100 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 sm:gap-4">
                {/* Sisi Kiri: Filter Search & Status */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 w-full md:w-auto flex-1">
                    {/* Input Pencarian Nama Pasien */}
                    <div className="relative w-full sm:flex-1 md:max-w-xs flex items-center">
                        <div className="absolute left-3.5 text-gray-400 pointer-events-none">
                            <SearchIcon className="w-4 h-4" />
                        </div>
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => applyFilter(setSearchQuery, e.target.value)}
                            placeholder="Cari nama pasien"
                            className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm text-gray-800 placeholder-gray-400 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none transition-all"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => applyFilter(setSearchQuery, '')}
                                className="absolute right-3 p-1 text-gray-400 hover:text-gray-600"
                                title="Hapus pencarian"
                            >
                                <ClearIcon className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Dropdown Filter Status */}
                    <div className="relative w-full sm:w-44 shrink-0 flex items-center">
                        <select
                            value={statusFilter}
                            onChange={(e) => applyFilter(setStatusFilter, e.target.value)}
                            className="w-full pl-4 pr-10 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-800 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none transition-all appearance-none cursor-pointer"
                        >
                            <option value="Semua Status">Semua Status</option>
                            <option value="Appointment">Appointment</option>
                            <option value="Reschedule">Reschedule</option>
                        </select>
                        <div className="absolute right-3.5 text-gray-400 pointer-events-none">
                            <ChevronDownIcon className="w-4 h-4" />
                        </div>
                    </div>
                </div>

                {/* Sisi Kanan: Tombol Tambah Reservasi */}
                <button
                    type="button"
                    onClick={handleOpenAddModal}
                    className="w-full md:w-auto px-5 py-2.5 rounded-xl bg-[#49baff] hover:bg-[#38a9ee] active:scale-[0.99] text-white font-semibold text-xs sm:text-sm shadow-md shadow-[#49baff]/30 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                    <span>Tambah Reservasi</span>
                    <PlusIcon className="w-4 h-4" />
                </button>
            </div>

            {/* 3. Daftar Reservasi (Mobile Card Mandiri + Tablet/Desktop Table dalam Card) */}
            <div className="md:bg-white md:rounded-2xl md:p-6 md:shadow-sm md:border md:border-slate-100 flex flex-col">
                {/* Tampilan Card Mandiri khusus HP (< 768px) */}
                <div className="md:hidden space-y-3">
                    {isLoading ? (
                        <div className="bg-white rounded-2xl py-12 shadow-sm border border-slate-100 flex flex-col items-center justify-center gap-2 text-gray-400">
                            <SpinnerIcon className="w-6 h-6 text-[#49baff] animate-spin" />
                            <span className="text-xs text-gray-500">Memuat data reservasi...</span>
                        </div>
                    ) : filteredList.length > 0 ? (
                        paginatedList.map((item) => {
                            const isAppointment = item.status === 'Appointment'

                            return (
                                <div
                                    key={item.id}
                                    className="bg-white rounded-2xl p-3.5 sm:p-4 shadow-sm border border-slate-100 space-y-2.5 sm:space-y-3"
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
                                            <span className="block text-[10.5px] text-gray-400 font-medium">Tanggal Kunjungan</span>
                                            <span className="font-medium text-slate-700">
                                                {item.tanggalKunjungan || item.tanggal_kunjungan || item.tanggal}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="block text-[10.5px] text-gray-400 font-medium">Waktu Kunjungan</span>
                                            <span className="font-medium text-slate-700">
                                                {item.waktuKunjungan || item.waktu_kunjungan || item.waktu}
                                            </span>
                                        </div>
                                        <div className="col-span-2">
                                            <span className="block text-[10.5px] text-gray-400 font-medium">Dokter</span>
                                            <span className="font-medium text-slate-700">{item.dokter}</span>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200/70">
                                        <button
                                            type="button"
                                            onClick={() => handleOpenEditModal(item)}
                                            className="flex-1 sm:flex-none h-9 px-3.5 rounded-lg bg-[#adc91f] hover:bg-[#98c51a] active:scale-95 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                                            aria-label="Edit Reservasi"
                                        >
                                            <EditIcon className="w-3.5 h-3.5" />
                                            <span>Edit</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteReservasi(item.id, item.namaPasien)}
                                            className="flex-1 sm:flex-none h-9 px-3.5 rounded-lg bg-[#e62e2e] hover:bg-[#cf2525] active:scale-95 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                                            aria-label="Hapus Reservasi"
                                        >
                                            <TrashIcon className="w-3.5 h-3.5" />
                                            <span>Hapus</span>
                                        </button>
                                    </div>
                                </div>
                            )
                        })
                    ) : (
                        <div className="bg-white rounded-2xl py-10 px-4 shadow-sm border border-slate-100 text-center">
                            {reservasiList.length === 0 ? (
                                <EmptyState
                                    icon={ReservationIcon}
                                    title="Belum ada data reservasi"
                                    description='Silakan buat reservasi baru dengan menekan tombol "Tambah Reservasi".'
                                />
                            ) : (
                                <EmptyState
                                    icon={SearchIcon}
                                    title="Data tidak ditemukan"
                                    description="Tidak ada data reservasi yang sesuai dengan pencarian atau filter status."
                                />
                            )}
                        </div>
                    )}
                </div>

                {/* Tabel untuk Tablet & Desktop (>= 768px) */}
                <div className="hidden md:block rounded-xl border border-gray-200 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-gray-200 text-xs sm:text-sm font-semibold text-slate-800 bg-white">
                                    <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 whitespace-nowrap">Nama Pasien</th>
                                    <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center whitespace-nowrap">Dokter</th>
                                    <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center whitespace-nowrap">Tanggal Kunjungan</th>
                                    <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center whitespace-nowrap">Waktu Kunjungan</th>
                                    <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center whitespace-nowrap">Status</th>
                                    <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center whitespace-nowrap">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 text-xs sm:text-sm font-medium text-slate-700">
                                {isLoading ? (
                                    <tr>
                                        <td colSpan="6" className="px-6 py-12 text-center text-gray-400">
                                            <div className="flex flex-col items-center justify-center gap-2">
                                                <SpinnerIcon className="w-6 h-6 text-[#49baff] animate-spin" />
                                                <span className="text-xs text-gray-500">Memuat data reservasi...</span>
                                            </div>
                                        </td>
                                    </tr>
                                ) : filteredList.length > 0 ? (
                                    paginatedList.map((item) => {
                                        const isAppointment = item.status === 'Appointment'

                                        return (
                                            <tr
                                                key={item.id}
                                                className="hover:bg-gray-50/70 transition-colors"
                                            >
                                                {/* Kolom 1: Nama Pasien */}
                                                <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-slate-800 font-medium">
                                                    {item.namaPasien}
                                                </td>

                                                {/* Kolom 2: Dokter */}
                                                <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center text-slate-800">
                                                    {item.dokter}
                                                </td>

                                                {/* Kolom 3: Tanggal Kunjungan */}
                                                <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center text-slate-800 whitespace-nowrap">
                                                    {item.tanggalKunjungan || item.tanggal_kunjungan || item.tanggal}
                                                </td>

                                                {/* Kolom 4: Waktu Kunjungan */}
                                                <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center text-slate-800 whitespace-nowrap">
                                                    {item.waktuKunjungan || item.waktu_kunjungan || item.waktu}
                                                </td>

                                                {/* Kolom 5: Status */}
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

                                                {/* Kolom 6: Aksi */}
                                                <td className="px-4 lg:px-5 py-3.5 text-center">
                                                    <div className="flex items-center justify-center gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => handleOpenEditModal(item)}
                                                            className="w-8 h-8 rounded-lg bg-[#adc91f] hover:bg-[#98c51a] active:scale-95 text-white flex items-center justify-center shadow-xs transition-all cursor-pointer"
                                                            title="Edit Reservasi"
                                                            aria-label="Edit Reservasi"
                                                        >
                                                            <EditIcon className="w-4 h-4" />
                                                        </button>

                                                        <button
                                                            type="button"
                                                            onClick={() => handleDeleteReservasi(item.id, item.namaPasien)}
                                                            className="w-8 h-8 rounded-lg bg-[#e62e2e] hover:bg-[#cf2525] active:scale-95 text-white flex items-center justify-center shadow-xs transition-all cursor-pointer"
                                                            title="Hapus Reservasi"
                                                            aria-label="Hapus Reservasi"
                                                        >
                                                            <TrashIcon className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    })
                                ) : (
                                    <tr>
                                        <td colSpan="6" className="px-6 py-12 text-center">
                                            {reservasiList.length === 0 ? (
                                                <EmptyState
                                                    icon={ReservationIcon}
                                                    title="Belum ada data reservasi"
                                                    description='Silakan buat reservasi baru dengan menekan tombol "Tambah Reservasi".'
                                                />
                                            ) : (
                                                <EmptyState
                                                    icon={SearchIcon}
                                                    title="Data tidak ditemukan"
                                                    description="Tidak ada data reservasi yang sesuai dengan pencarian atau filter status."
                                                />
                                            )}
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Pagination jika data lebih dari itemsPerPage */}
                {filteredList.length > 0 && (
                    <Pagination
                        currentPage={currentPage}
                        totalItems={filteredList.length}
                        itemsPerPage={itemsPerPage}
                        onPageChange={setCurrentPage}
                    />
                )}
            </div>

            {/* Modal Pop-up Tambah & Update Reservasi */}
            <ReservationModal
                isOpen={isModalOpen}
                initialData={editingItem}
                doctors={doctors}
                onClose={() => setIsModalOpen(false)}
                onSubmit={handleSaveReservasi}
                onNoChange={(msg) => {
                    setIsModalOpen(false)
                    setToastMessage({
                        type: 'error',
                        text: msg || 'Anda belum mengubah data apapun pada reservasi ini.',
                    })
                }}
            />

            {/* Modal Konfirmasi Hapus Reservasi */}
            <ConfirmModal
                isOpen={deleteConfirm.isOpen}
                type="danger"
                title="Konfirmasi Hapus Reservasi"
                message={`Apakah Anda yakin ingin menghapus reservasi untuk pasien "${deleteConfirm.nama}"? Tindakan ini tidak dapat dibatalkan.`}
                confirmText="Ya, Hapus"
                cancelText="Batal"
                onClose={() => setDeleteConfirm({ isOpen: false, id: null, nama: '' })}
                onConfirm={handleConfirmDeleteReservasi}
            />
        </DashboardLayout>
    )
}
