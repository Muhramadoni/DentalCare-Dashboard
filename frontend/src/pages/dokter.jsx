import { useState, useEffect, useCallback } from 'react'
import DashboardLayout from '../components/DashboardLayout'
import EmptyState from '../components/EmptyState'
import { DoctorModal } from '../components/modals'
import ConfirmModal from '../components/ConfirmModal'
import {
    DoctorIcon,
    PlusIcon,
    EditIcon,
    TrashIcon,
    ClockOutlineIcon,
    SpinnerIcon,
    ErrorIcon,
    CheckIcon,
    ClearIcon,
} from '../components/icon'
import { getDoctorSchedule, calculateDoctorStatus } from '../utils/doctorStatus'
import { API } from '../utils/api'
import { getAuthToken } from '../utils/auth'

export default function Dokter({ onNavigate, onLogout }) {
    const [activeTab, setActiveTab] = useState('dokter')

    // State data dokter dari backend REST API
    const [dokterList, setDokterList] = useState([])
    const [isLoading, setIsLoading] = useState(true)
    const [apiError, setApiError] = useState(null)
    const [toastMessage, setToastMessage] = useState(null)

    // State Modal (Tambah & Edit)
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [editingDoctor, setEditingDoctor] = useState(null)

    // State Modal Konfirmasi Hapus Dokter
    const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, id: null, nama: '' })

    // Ambil data dokter dari Backend API (GET /api/v1/dokter)
    const fetchDokter = useCallback(async () => {
        setIsLoading(true)
        setApiError(null)

        try {
            const token = getAuthToken(onLogout)
            if (!token) return

            const response = await fetch(API.dokter.base, {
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
                throw new Error(result?.error?.message || 'Gagal memuat data dokter.')
            }

            setDokterList(result.data || [])
        } catch (err) {
            console.error('Error saat fetch dokter:', err)
            setApiError(err.message || 'Tidak dapat terhubung ke server backend.')
        } finally {
            setIsLoading(false)
        }
    }, [onLogout])

    useEffect(() => {
        let isMounted = true
        Promise.resolve().then(() => {
            if (isMounted) {
                fetchDokter()
            }
        })
        return () => {
            isMounted = false
        }
    }, [fetchDokter])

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

    const handleOpenAddModal = () => {
        setEditingDoctor(null)
        setIsModalOpen(true)
    }

    const handleOpenEditModal = (doctor) => {
        setEditingDoctor(doctor)
        setIsModalOpen(true)
    }

    // Simpan Data Dokter (POST Tambah Baru atau PUT Update)
    const handleSaveDoctor = async (data) => {
        const token = getAuthToken(onLogout)
        if (!token) return

        // Validasi Anti Duplikasi Dokter di Frontend
        if (!editingDoctor) {
            const isDup = dokterList.some((doc) => doc.nama.trim().toLowerCase() === (data.nama || '').trim().toLowerCase())
            if (isDup) {
                setToastMessage({
                    type: 'error',
                    text: `Dokter dengan nama "${data.nama}" sudah pernah didaftarkan sebelumnya!`,
                })
                return
            }
        }

        try {
            if (editingDoctor) {
                // PUT /api/v1/dokter/:id
                const response = await fetch(API.dokter.byId(editingDoctor.id), {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        nama: data.nama,
                        spesialisasi: data.spesialisasi,
                        cabang: data.cabang,
                        status: data.status,
                        cabangMuchtar: data.cabangMuchtar,
                        jadwalMuchtar: data.jadwalMuchtar,
                        jadwal: data.jadwal,
                    }),
                })

                const result = await response.json()
                if (!response.ok || !result.success) {
                    throw new Error(result?.error?.message || 'Gagal memperbarui data dokter.')
                }

                setDokterList((prev) =>
                    prev.map((item) => (item.id === editingDoctor.id ? result.data : item))
                )
                setToastMessage({ type: 'success', text: `Data ${data.nama} berhasil diperbarui!` })
            } else {
                // POST /api/v1/dokter
                const response = await fetch(API.dokter.base, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        nama: data.nama,
                        spesialisasi: data.spesialisasi,
                        cabang: data.cabang,
                        status: data.status,
                        cabangMuchtar: data.cabangMuchtar,
                        jadwalMuchtar: data.jadwalMuchtar,
                        jadwal: data.jadwal,
                    }),
                })

                const result = await response.json()
                if (!response.ok || !result.success) {
                    throw new Error(result?.error?.message || 'Gagal menambahkan dokter baru.')
                }

                setDokterList((prev) => [...prev, result.data])
                setToastMessage({ type: 'success', text: `Dokter ${data.nama} berhasil ditambahkan!` })
            }
        } catch (err) {
            console.error('Error saat menyimpan dokter:', err)
            setToastMessage({
                type: 'error',
                text: err.message || 'Terjadi kesalahan saat menyimpan data dokter.',
            })
        }
    }

    // Trigger Buka Modal Konfirmasi Hapus Dokter
    const handleDeleteDoctor = (id, nama) => {
        setDeleteConfirm({ isOpen: true, id, nama })
    }

    // Eksekusi Hapus Dokter setelah Konfirmasi (DELETE /api/v1/dokter/:id)
    const handleConfirmDeleteDoctor = async () => {
        const { id, nama } = deleteConfirm
        if (!id) return

        const token = getAuthToken(onLogout)
        if (!token) return

        try {
            const response = await fetch(API.dokter.byId(id), {
                method: 'DELETE',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
            })

            const result = await response.json()
            if (!response.ok || !result.success) {
                throw new Error(result?.error?.message || 'Gagal menghapus dokter.')
            }

            setDokterList((prev) => prev.filter((item) => item.id !== id))
            setToastMessage({ type: 'success', text: `Data dokter "${nama}" berhasil dihapus!` })
        } catch (err) {
            console.error('Error saat menghapus dokter:', err)
            setToastMessage({
                type: 'error',
                text: err.message || 'Terjadi kesalahan saat menghapus data.',
            })
        } finally {
            setDeleteConfirm({ isOpen: false, id: null, nama: '' })
        }
    }

    return (
        <DashboardLayout
            activeTab={activeTab}
            onTabChange={handleTabChange}
            onLogout={onLogout}
            title="Kelola Dokter & Jadwal Praktik"
            subtitle="Daftar dokter spesialis, ketersediaan, dan jadwal praktik harian."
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
                        onClick={fetchDokter}
                        className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-medium text-xs hover:bg-red-700 transition-colors cursor-pointer self-start sm:self-auto shrink-0"
                    >
                        Coba Lagi
                    </button>
                </div>
            )}

            {/* Tombol Tambah Dokter (di bawah header, di atas card dokter) */}
            <div className="flex items-center justify-end">
                <button
                    type="button"
                    onClick={handleOpenAddModal}
                    className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#49baff] hover:bg-[#38a9ee] active:scale-[0.99] text-white font-semibold text-xs sm:text-sm shadow-md shadow-[#49baff]/30 transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
                >
                    <span>Tambah Dokter</span>
                    <PlusIcon className="w-4 h-4" />
                </button>
            </div>

            {/* Status Loading */}
            {isLoading && (
                <div className="flex flex-col items-center justify-center py-20 gap-3">
                    <SpinnerIcon className="w-8 h-8 text-[#49baff] animate-spin" />
                    <span className="text-xs sm:text-sm text-gray-500">Memuat data dokter & jadwal praktik...</span>
                </div>
            )}

            {/* 2. Grid Card Dokter (1 Kolom HP, 2 Kolom Tablet, 3 Kolom Desktop Besar) */}
            {!isLoading && (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6 pb-4 sm:pb-8 items-start">
                    {dokterList.length > 0 ? (
                        dokterList.map((doctor) => {
                            const schedules = getDoctorSchedule(doctor)
                            const statusInfo = calculateDoctorStatus(doctor)

                            return (
                                <div
                                    key={doctor.id}
                                    className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-slate-100 flex flex-col hover:shadow-md transition-shadow relative"
                                >
                                    {/* Bagian Atas Card: Info Dokter, Badge Status & Tombol Aksi */}
                                    <div className="mb-3.5">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="flex flex-col min-w-0 pr-1">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <h2 className="text-sm sm:text-base font-semibold text-slate-800 leading-tight break-words">
                                                        {doctor.nama}
                                                    </h2>
                                                    {/* Badge Status Real-Time Berdasarkan Hari & Jam Akhir Praktik */}
                                                    {statusInfo.isActive ? (
                                                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#e5ff8f] text-[#637704] border border-[#adc91f] shadow-2xs shrink-0">
                                                            Aktif
                                                        </span>
                                                    ) : (
                                                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-500 border border-slate-200 shrink-0">
                                                            Tidak Aktif
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs sm:text-[13px] text-[#adc91f] font-medium mt-1.5 leading-snug">
                                                    {doctor.spesialisasi}
                                                </p>
                                            </div>

                                            {/* Tombol Aksi */}
                                            <div className="flex items-center gap-2 shrink-0">
                                                {/* Edit Button */}
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenEditModal(doctor)}
                                                    className="w-9 h-9 sm:w-8 sm:h-8 rounded-full bg-[#e5ff8f] hover:bg-[#d6f552] active:scale-95 text-[#728905] flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                                                    title="Edit Dokter"
                                                    aria-label="Edit Dokter"
                                                >
                                                    <EditIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                                </button>

                                                {/* Delete Button */}
                                                <button
                                                    type="button"
                                                    onClick={() => handleDeleteDoctor(doctor.id, doctor.nama)}
                                                    className="w-9 h-9 sm:w-8 sm:h-8 rounded-full bg-[#fddada] hover:bg-[#fca5a5] active:scale-95 text-[#e31e1e] flex items-center justify-center transition-all cursor-pointer shadow-2xs"
                                                    title="Hapus Dokter"
                                                    aria-label="Hapus Dokter"
                                                >
                                                    <TrashIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Bagian Bawah Card: Jadwal Praktek (Hanya Cabang Muchtar) */}
                                    <div className="border-t border-gray-100 pt-3 space-y-2">
                                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                                            <ClockOutlineIcon className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                                            <span>Jadwal Praktek Cabang Muchtar</span>
                                        </div>
                                        <div className="space-y-1">
                                            {schedules.length > 0 ? (
                                                schedules.map((j, idx) => (
                                                    <div
                                                        key={idx}
                                                        className="flex items-center justify-between gap-2 text-xs text-slate-600 font-normal"
                                                    >
                                                        <span>{j.hari}</span>
                                                        <span className="font-medium text-slate-700 whitespace-nowrap">{j.jam}</span>
                                                    </div>
                                                ))
                                            ) : (
                                                <p className="text-[11px] text-gray-400 italic">
                                                    Belum ada jadwal operasional
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            )
                        })
                    ) : (
                        <div className="col-span-full py-16 flex items-center justify-center">
                            <EmptyState
                                icon={DoctorIcon}
                                title="Belum ada data dokter"
                                description='Silakan tambah dokter baru dengan menekan tombol "Tambah Dokter".'
                            />
                        </div>
                    )}
                </div>
            )}

            {/* Modal Pop-up Tambah & Update Dokter */}
            <DoctorModal
                isOpen={isModalOpen}
                initialData={editingDoctor}
                onClose={() => setIsModalOpen(false)}
                onSubmit={handleSaveDoctor}
                onNoChange={(msg) => {
                    setIsModalOpen(false)
                    setToastMessage({
                        type: 'error',
                        text: msg || 'Anda belum mengubah data apapun pada dokter ini.',
                    })
                }}
            />

            {/* Modal Konfirmasi Hapus Dokter */}
            <ConfirmModal
                isOpen={deleteConfirm.isOpen}
                type="danger"
                title="Konfirmasi Hapus Dokter"
                message={`Tindakan ini tidak dapat dibatalkan dan akan menghapus data reservasi serta rekam medis yang bersangkutan dengan dokter ini.`}
                confirmText="Ya, Hapus"
                cancelText="Batal"
                onClose={() => setDeleteConfirm({ isOpen: false, id: null, nama: '' })}
                onConfirm={handleConfirmDeleteDoctor}
            />
        </DashboardLayout>
    )
}
