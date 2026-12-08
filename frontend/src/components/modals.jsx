import { useState, useEffect, useMemo, useRef } from 'react'
import {
    ReservationIcon,
    DoctorIcon,
    ClearIcon,
    CalendarOutlineIcon,
    ClockOutlineIcon,
    ChevronDownIcon,
} from './icon'
import { toDateInputValue, toDisplayDate } from '../utils/date'
import {
    getDayNameFromDate,
    doctorHasScheduleOnDay,
    DAYS_CAPITALIZED,
} from '../utils/doctorStatus'
import { useLockBodyScroll } from '../utils/useLockBodyScroll'

/**
 * Modal Tambah / Update Reservasi Pasien
 */
export function ReservationModal({
    isOpen,
    onClose,
    onSubmit,
    onNoChange,
    initialData = null,
    doctors = [],
}) {
    const isEdit = Boolean(initialData)

    const [namaPasien, setNamaPasien] = useState('')
    const [tanggal, setTanggal] = useState('')
    const [waktu, setWaktu] = useState('')
    const [dokter, setDokter] = useState('')
    const [status, setStatus] = useState('Appointment')
    const [error, setError] = useState('')

    // State Dokter Pengganti (hanya mode edit)
    const [pakaiDokterPengganti, setPakaiDokterPengganti] = useState(false)
    const [dokterPengganti, setDokterPengganti] = useState('')
    const modalBodyRef = useRef(null)

    useEffect(() => {
        if (error && modalBodyRef.current) {
            modalBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' })
        }
    }, [error])

    // Daftar dokter aktif dari backend (tanpa data dummy, siap input manual)
    const activeDoctorList = useMemo(() => doctors || [], [doctors])
    const activeDoctorListRef = useRef(activeDoctorList)

    useEffect(() => {
        activeDoctorListRef.current = activeDoctorList
    }, [activeDoctorList])

    const selectedDayName = getDayNameFromDate(tanggal)

    // Daftar dokter yang ditampilkan: HANYA dokter yang memiliki jadwal praktik di hari kunjungan yang dipilih
    // Berlaku untuk seluruh kondisi: Tambah Reservasi Baru, Update Reservasi, Status Appointment, maupun Reschedule
    const displayedDoctors = useMemo(() => {
        if (!selectedDayName) return []

        return activeDoctorList.filter((doc) => {
            if (typeof doc === 'object' && doc !== null) {
                const isStatusAktif = doc.status ? doc.status.toLowerCase() === 'aktif' : true
                return isStatusAktif && doctorHasScheduleOnDay(doc, selectedDayName)
            }
            return false
        })
    }, [activeDoctorList, selectedDayName])

    // Daftar dokter pengganti: semua dokter kecuali dokter utama yang dipilih
    // Tanpa filter jadwal atau status aktif
    const backupDoctors = useMemo(() => {
        return activeDoctorList.filter((doc) => {
            if (typeof doc === 'object' && doc !== null) {
                return doc.nama !== dokter
            }
            return false
        })
    }, [activeDoctorList, dokter])

    // Saat tanggal kunjungan dipilih atau berubah:
    // Jika dokter yang sedang terpilih tidak memiliki jadwal di hari tersebut, reset pilihan dokter
    useEffect(() => {
        if (selectedDayName && dokter) {
            const isDocAvailable = displayedDoctors.some((d) =>
                (typeof d === 'object' ? d.nama : d) === dokter
            )
            if (!isDocAvailable) {
                queueMicrotask(() => setDokter(''))
            }
        } else if (!tanggal && dokter) {
            queueMicrotask(() => setDokter(''))
        }
    }, [selectedDayName, displayedDoctors, dokter, tanggal])

    useEffect(() => {
        Promise.resolve().then(() => {
            if (initialData) {
                setNamaPasien(initialData.namaPasien || '')

                let resolvedTanggal
                if (initialData.tanggalIso) {
                    resolvedTanggal = initialData.tanggalIso
                } else if (initialData.tanggal_kunjungan) {
                    resolvedTanggal = toDateInputValue(initialData.tanggal_kunjungan)
                } else if (initialData.tanggalKunjungan) {
                    resolvedTanggal = toDateInputValue(initialData.tanggalKunjungan)
                } else if (initialData.jadwal) {
                    const parts = initialData.jadwal.split(' ')
                    resolvedTanggal = toDateInputValue(parts[0] || '')
                } else {
                    resolvedTanggal = toDateInputValue(initialData.tanggal || '')
                }
                setTanggal(resolvedTanggal)

                const rawTime = initialData.waktu_kunjungan || initialData.waktuKunjungan || initialData.waktu || initialData.waktu_reservasi || ''
                const sanitizedTime = typeof rawTime === 'string' ? (rawTime.replace(':', '.').match(/\d+(\.\d+)?/)?.[0] || '') : (rawTime ?? '')
                setWaktu(sanitizedTime)

                const initDokter = initialData.dokter || initialData.dokterDetail?.nama || ''
                const initDayName = getDayNameFromDate(resolvedTanggal)
                const initDocObj = activeDoctorListRef.current.find((d) =>
                    (typeof d === 'object' ? d.nama === initDokter : d === initDokter)
                )
                const isScheduledActiveDoc = Boolean(
                    initDocObj &&
                    (typeof initDocObj !== 'object' || (
                        (initDocObj.status ? initDocObj.status.toLowerCase() === 'aktif' : true) &&
                        (!initDayName || doctorHasScheduleOnDay(initDocObj, initDayName))
                    ))
                )

                // Jika dokter tersimpan bukan dokter berjadwal aktif di hari tersebut (berarti dokter pengganti),
                // otomatis aktifkan dan isi field Dokter Pengganti agar tidak hilang saat update berikutnya
                if (initDokter && (!isScheduledActiveDoc || initialData.isDokterPengganti)) {
                    setDokter('')
                    setPakaiDokterPengganti(true)
                    setDokterPengganti(initDokter)
                } else {
                    setDokter(initDokter)
                    setPakaiDokterPengganti(false)
                    setDokterPengganti('')
                }

                setStatus(initialData.status || 'Appointment')
            } else {
                setNamaPasien('')
                setTanggal('')
                setWaktu('')
                setDokter('')
                setStatus('Appointment')
                setPakaiDokterPengganti(false)
                setDokterPengganti('')
            }
            setError('')
        })
    }, [initialData, isOpen])

    useLockBodyScroll(isOpen)

    if (!isOpen) return null

    const handleSubmit = (e) => {
        e.preventDefault()
        setError('')

        if (!namaPasien.trim()) {
            setError('Nama pasien wajib diisi.')
            return
        }
        if (!tanggal.trim()) {
            setError('Tanggal kunjungan wajib diisi.')
            return
        }
        if (!String(waktu).trim()) {
            setError('Waktu kunjungan wajib diisi.')
            return
        }
        if (!status) {
            setError('Silakan pilih status reservasi.')
            return
        }

        // --- Cabang: Dokter Pengganti (hanya mode edit) ---
        if (isEdit && pakaiDokterPengganti) {
            if (!dokterPengganti) {
                setError('Silakan pilih dokter pengganti.')
                return
            }
            const penggantiObj = activeDoctorList.find((d) =>
                (typeof d === 'object' ? d.nama === dokterPengganti : d === dokterPengganti)
            )
            if (!penggantiObj) {
                setError('Dokter pengganti yang dipilih tidak valid.')
                return
            }

            const displayDate = toDisplayDate(tanggal.trim())
            const cleanWaktu = String(waktu).trim()
            const penggantiName = typeof penggantiObj === 'object' ? penggantiObj.nama : dokterPengganti

            const isSameNama = namaPasien.trim().toLowerCase() === (initialData?.namaPasien || '').trim().toLowerCase()
            const initTanggal = initialData?.tanggalIso || toDateInputValue(initialData?.tanggal_kunjungan || initialData?.tanggalKunjungan || initialData?.tanggal || '')
            const isSameTanggal = tanggal.trim() === initTanggal.trim()

            const rawTime = initialData?.waktu_kunjungan || initialData?.waktuKunjungan || initialData?.waktu || initialData?.waktu_reservasi || ''
            const sanitizedInitTime = typeof rawTime === 'string' ? (rawTime.replace(':', '.').match(/\d+(\.\d+)?/)?.[0] || '') : (rawTime ?? '')
            const isSameWaktu = cleanWaktu === String(sanitizedInitTime).trim()

            const initDokter = initialData?.dokter || initialData?.dokterDetail?.nama || ''
            const isSameDokter = penggantiName === initDokter

            const initStatus = initialData?.status || 'Appointment'
            const isSameStatus = status === initStatus

            if (isSameNama && isSameTanggal && isSameWaktu && isSameDokter && isSameStatus) {
                const noChangeMsg = 'Anda belum mengubah data apapun pada reservasi ini.'
                setError(noChangeMsg)
                if (onNoChange) {
                    onNoChange(noChangeMsg)
                }
                return
            }

            const payload = {
                id: initialData?.id,
                namaPasien: namaPasien.trim(),
                tanggal: tanggal.trim(),
                tanggal_kunjungan: tanggal.trim(),
                tanggalKunjungan: tanggal.trim(),
                waktu: cleanWaktu,
                waktu_kunjungan: cleanWaktu,
                waktuKunjungan: cleanWaktu,
                jadwal: cleanWaktu ? `${displayDate} ${cleanWaktu}` : displayDate,
                dokter: penggantiName,
                dokter_id: typeof penggantiObj === 'object' ? penggantiObj.id : undefined,
                status,
                isDokterPengganti: true,
            }

            if (onSubmit) onSubmit(payload)
            onClose()
            return
        }

        // --- Cabang Normal: Dokter Berjadwal ---
        if (!dokter) {
            setError('Silakan pilih dokter.')
            return
        }

        const selectedDocObj = activeDoctorList.find((d) =>
            (typeof d === 'object' ? d.nama === dokter : d === dokter)
        )

        if (!selectedDocObj) {
            setError('Silakan pilih dokter yang valid.')
            return
        }

        if (typeof selectedDocObj === 'object') {
            const isStatusNonAktif = selectedDocObj.status && selectedDocObj.status.toLowerCase() !== 'aktif'
            if (isStatusNonAktif) {
                setError('Dokter yang dipilih berstatus tidak aktif.')
                return
            }

            if (selectedDayName && !doctorHasScheduleOnDay(selectedDocObj, selectedDayName)) {
                setError(`Dokter ${selectedDocObj.nama} tidak memiliki jadwal praktik pada hari ${DAYS_CAPITALIZED[selectedDayName] || selectedDayName}.`)
                return
            }
        }

        const displayDate = toDisplayDate(tanggal.trim())
        const cleanWaktu = String(waktu).trim()
        const selectedDoctorName = typeof selectedDocObj === 'object' ? selectedDocObj.nama : dokter

        if (isEdit) {
            const isSameNama = namaPasien.trim().toLowerCase() === (initialData?.namaPasien || '').trim().toLowerCase()
            const initTanggal = initialData?.tanggalIso || toDateInputValue(initialData?.tanggal_kunjungan || initialData?.tanggalKunjungan || initialData?.tanggal || '')
            const isSameTanggal = tanggal.trim() === initTanggal.trim()

            const rawTime = initialData?.waktu_kunjungan || initialData?.waktuKunjungan || initialData?.waktu || initialData?.waktu_reservasi || ''
            const sanitizedInitTime = typeof rawTime === 'string' ? (rawTime.replace(':', '.').match(/\d+(\.\d+)?/)?.[0] || '') : (rawTime ?? '')
            const isSameWaktu = cleanWaktu === String(sanitizedInitTime).trim()

            const initDokter = initialData?.dokter || initialData?.dokterDetail?.nama || ''
            const isSameDokter = selectedDoctorName === initDokter

            const initStatus = initialData?.status || 'Appointment'
            const isSameStatus = status === initStatus

            if (isSameNama && isSameTanggal && isSameWaktu && isSameDokter && isSameStatus) {
                const noChangeMsg = 'Anda belum mengubah data apapun pada reservasi ini.'
                setError(noChangeMsg)
                if (onNoChange) {
                    onNoChange(noChangeMsg)
                }
                return
            }
        }

        const payload = {
            id: initialData?.id,
            namaPasien: namaPasien.trim(),
            tanggal: tanggal.trim(),
            tanggal_kunjungan: tanggal.trim(),
            tanggalKunjungan: tanggal.trim(),
            waktu: cleanWaktu,
            waktu_kunjungan: cleanWaktu,
            waktuKunjungan: cleanWaktu,
            jadwal: cleanWaktu ? `${displayDate} ${cleanWaktu}` : displayDate,
            dokter: selectedDoctorName,
            dokter_id: typeof selectedDocObj === 'object' ? selectedDocObj.id : undefined,
            status,
        }

        if (onSubmit) {
            onSubmit(payload)
        }
        onClose()
    }

    return (
        <div className="fixed top-0 inset-x-0 h-[100dvh] z-50 flex items-center justify-center px-3.5 py-4 sm:px-6 sm:py-8 bg-slate-900/40 backdrop-blur-xs font-['Poppins'] animate-fadeIn overflow-hidden overscroll-contain">
            <div className="bg-white rounded-2xl sm:rounded-3xl w-full max-w-xl shadow-2xl border border-slate-100 max-h-[84dvh] sm:max-h-[86dvh] flex flex-col overflow-hidden my-auto">
                {/* Header Modal (Fixed, tidak ikut ke-scroll) */}
                <div className="shrink-0 flex items-center justify-between px-4 pt-4 pb-3 sm:px-7 sm:pt-6 lg:px-8 border-b border-gray-100 bg-white">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                        <ReservationIcon className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-slate-700 shrink-0" />
                        <h2 className="text-sm sm:text-base font-semibold text-slate-800 tracking-tight">
                            {isEdit ? 'Update Reservasi Pasien' : 'Tambah Reservasi Baru'}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600 p-1.5 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
                        aria-label="Tutup modal"
                    >
                        <ClearIcon className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                    </button>
                </div>

                {/* Body Modal (Scrollable) */}
                <div ref={modalBodyRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-7 lg:px-8">
                    <div className="pb-4 sm:pb-7 lg:pb-8">
                        {/* Pesan Error */}
                {error && (
                    <div className="mt-4 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs font-medium">
                        {error}
                    </div>
                )}

                {/* Form Input */}
                <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                    {/* Input: Nama Pasien */}
                    <div>
                        <div className="flex items-center justify-between mb-1.5">
                            <label className="block text-xs sm:text-sm font-medium text-gray-800">
                                Nama Pasien
                            </label>
                            {isEdit && (
                                <span className="text-[10px] text-gray-400 font-normal">
                                    (Tidak dapat diubah)
                                </span>
                            )}
                        </div>
                        <div className="relative flex items-center">
                            <input
                                type="text"
                                value={namaPasien}
                                onChange={(e) => setNamaPasien(e.target.value)}
                                placeholder="Nama Lengkap Pasien"
                                disabled={isEdit}
                                className={`w-full px-3.5 sm:px-4 py-2.5 rounded-xl border text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm transition-all pr-10 ${isEdit
                                    ? 'bg-gray-100 text-gray-500 border-gray-200 cursor-not-allowed select-none'
                                    : 'bg-white text-gray-800 placeholder-gray-400 border-gray-300 hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none'
                                    }`}
                            />
                            {!isEdit && namaPasien && (
                                <button
                                    type="button"
                                    onClick={() => setNamaPasien('')}
                                    className="absolute right-3 p-1 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors"
                                >
                                    <ClearIcon className="w-3.5 h-3.5" />
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Grid 2 Kolom: Tanggal Kunjungan & Waktu Kunjungan */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Tanggal Kunjungan */}
                        <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-800 mb-1.5">
                                Tanggal Kunjungan
                            </label>
                            <div className="relative flex items-center">
                                <input
                                    type="date"
                                    value={tanggal}
                                    onChange={(e) => setTanggal(e.target.value)}
                                    onClick={(e) => e.target.showPicker?.()}
                                    className="w-full px-3.5 sm:px-4 py-2.5 pr-10 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-800 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none transition-all cursor-pointer"
                                />
                                <div className="absolute right-3.5 text-gray-600 pointer-events-none">
                                    <CalendarOutlineIcon className="w-4 h-4" />
                                </div>
                            </div>
                        </div>

                        {/* Waktu Kunjungan */}
                        <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-800 mb-1.5">
                                Waktu Kunjungan
                            </label>
                            <div className="relative flex items-center">
                                <input
                                    type="number"
                                    step="any"
                                    value={waktu}
                                    onChange={(e) => setWaktu(e.target.value)}
                                    placeholder="09.42"
                                    className="w-full px-3.5 sm:px-4 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm text-gray-800 placeholder-gray-400 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none transition-all pr-10"
                                />
                                <div className="absolute right-3.5 text-gray-600 pointer-events-none">
                                    <ClockOutlineIcon className="w-4 h-4" />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Grid 2 Kolom: Dokter & Status */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Dokter */}
                        <div>
                            <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                                <label className="block text-xs sm:text-sm font-medium text-gray-800">
                                    Dokter
                                </label>
                                {selectedDayName && (
                                    <span className="text-[10px] text-[#0584bc] font-medium bg-sky-50 px-2 py-0.5 rounded-full border border-sky-100">
                                        Praktik Hari {DAYS_CAPITALIZED[selectedDayName]}
                                    </span>
                                )}
                            </div>
                            <div className="relative flex items-center">
                                <select
                                    value={dokter}
                                    onChange={(e) => setDokter(e.target.value)}
                                    disabled={!tanggal}
                                    className={`w-full px-4 py-2.5 rounded-xl border text-xs sm:text-sm transition-all appearance-none pr-10 cursor-pointer ${!tanggal
                                        ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed select-none'
                                        : 'bg-white text-gray-800 border-gray-300 hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none'
                                        }`}
                                >
                                    <option value="" disabled>
                                        {!tanggal
                                            ? 'Pilih tanggal dahulu'
                                            : displayedDoctors.length === 0
                                                ? `Tidak ada praktik (${DAYS_CAPITALIZED[selectedDayName] || ''})`
                                                : 'Pilih Dokter'}
                                    </option>
                                    {displayedDoctors.map((doc, idx) => {
                                        const isObj = typeof doc === 'object' && doc !== null
                                        const name = isObj ? doc.nama : doc
                                        const spec = isObj && doc.spesialisasi ? ` - ${doc.spesialisasi}` : ''

                                        return (
                                            <option
                                                key={isObj ? (doc.id || idx) : idx}
                                                value={name}
                                                className="text-gray-800"
                                            >
                                                {name}{spec}
                                            </option>
                                        )
                                    })}
                                </select>
                                <div className="absolute right-3.5 text-gray-400 pointer-events-none">
                                    <ChevronDownIcon className="w-4 h-4" />
                                </div>
                            </div>
                            {tanggal && displayedDoctors.length === 0 && (
                                <p className="mt-1 text-[11px] text-amber-600">
                                    * Tidak ada dokter yang memiliki jadwal praktik di hari {DAYS_CAPITALIZED[selectedDayName]}. Silakan pilih tanggal kunjungan lain.
                                </p>
                            )}
                        </div>

                        {/* Status */}
                        <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-800 mb-1.5">
                                Status
                            </label>
                            <div className="relative flex items-center">
                                <select
                                    value={status}
                                    onChange={(e) => setStatus(e.target.value)}
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-800 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none transition-all appearance-none cursor-pointer pr-10"
                                >
                                    <option value="Appointment">Appointment</option>
                                    <option value="Reschedule">Reschedule</option>
                                </select>
                                <div className="absolute right-3.5 text-gray-400 pointer-events-none">
                                    <ChevronDownIcon className="w-4 h-4" />
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Seksi Dokter Pengganti – hanya tampil saat mode Edit */}
                    {isEdit && (
                        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 space-y-3">
                            {/* Toggle aktifkan dokter pengganti */}
                            <label className="flex items-start gap-3 cursor-pointer select-none">
                                <span className="relative mt-0.5 shrink-0 w-4 h-4">
                                    <input
                                        type="checkbox"
                                        checked={pakaiDokterPengganti}
                                        onChange={(e) => {
                                            setPakaiDokterPengganti(e.target.checked)
                                            setDokterPengganti('')
                                        }}
                                        className="peer sr-only"
                                    />
                                    <span className="block w-4 h-4 rounded border-2 border-sky-300 bg-white peer-checked:bg-[#49baff] peer-checked:border-[#49baff] transition-all" />
                                    {pakaiDokterPengganti && (
                                        <svg className="absolute inset-0 m-auto w-2.5 h-2.5 text-white pointer-events-none" viewBox="0 0 12 10" fill="none">
                                            <path d="M1 5l3.5 3.5L11 1" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                                        </svg>
                                    )}
                                </span>
                                <span className="text-xs sm:text-sm font-semibold text-sky-800 leading-snug">
                                    Dokter Pengganti
                                    <span className="block mt-0.5 text-[11px] font-normal text-sky-600">
                                        Centang opsi ini jika dokter yang terjadwal berhalangan hadir dan perlu digantikan.
                                    </span>
                                </span>
                            </label>

                            {/* Dropdown dokter pengganti */}
                            {pakaiDokterPengganti && (
                                <div>
                                    <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                                        <label className="block text-xs sm:text-sm font-medium text-sky-800">
                                            Pilih Dokter Pengganti
                                        </label>

                                    </div>
                                    <div className="relative flex items-center">
                                        <select
                                            value={dokterPengganti}
                                            onChange={(e) => setDokterPengganti(e.target.value)}
                                            className="w-full px-4 py-2.5 rounded-xl border border-sky-300 text-xs sm:text-sm text-gray-800 bg-white hover:border-sky-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none transition-all appearance-none pr-10 cursor-pointer"
                                        >
                                            <option value="" disabled>
                                                {backupDoctors.length === 0
                                                    ? 'Tidak ada dokter lain yang tersedia'
                                                    : 'Pilih Dokter Pengganti'}
                                            </option>
                                            {backupDoctors.map((doc, idx) => {
                                                const isObj = typeof doc === 'object' && doc !== null
                                                const name = isObj ? doc.nama : doc
                                                const spec = isObj && doc.spesialisasi ? ` - ${doc.spesialisasi}` : ''
                                                return (
                                                    <option
                                                        key={isObj ? (doc.id || idx) : idx}
                                                        value={name}
                                                        className="text-gray-800"
                                                    >
                                                        {name}{spec}
                                                    </option>
                                                )
                                            })}
                                        </select>
                                        <div className="absolute right-3.5 text-gray-400 pointer-events-none">
                                            <ChevronDownIcon className="w-4 h-4" />
                                        </div>
                                    </div>
                                    {backupDoctors.length === 0 && (
                                        <p className="mt-1.5 text-[11px] text-sky-700">
                                            * Tidak ada dokter lain yang tersedia sebagai pengganti.
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Footer Actions */}
                    <div className="pt-5 sm:pt-6 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 border-t border-gray-100">
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#e62e2e] hover:bg-[#cf2525] active:scale-[0.99] text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer shadow-sm flex items-center justify-center"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#49baff] hover:bg-[#38a9ee] active:scale-[0.99] text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer shadow-md shadow-[#49baff]/30 flex items-center justify-center gap-1.5"
                        >
                            {isEdit ? 'Simpan Perubahan' : 'Tambah +'}
                        </button>
                    </div>
                </form>
                    </div>
                </div>
            </div>
        </div>
    )
}

/**
 * Modal Tambah / Update Dokter & Jadwal Praktik
 */
export function DoctorModal({
    isOpen,
    onClose,
    onSubmit,
    onNoChange,
    initialData = null,
}) {
    const isEdit = Boolean(initialData)

    const [nama, setNama] = useState('')
    const [spesialisasi, setSpesialisasi] = useState('')
    const [error, setError] = useState('')
    const modalBodyRef = useRef(null)

    useEffect(() => {
        if (error && modalBodyRef.current) {
            modalBodyRef.current.scrollTo({ top: 0, behavior: 'smooth' })
        }
    }, [error])

    // Template 7 hari operasional klinik (Senin - Minggu)
    const createEmptyDays = () => [
        { key: 'Senin', label: 'Senin', active: false, start: '', end: '' },
        { key: 'Selasa', label: 'Selasa', active: false, start: '', end: '' },
        { key: 'Rabu', label: 'Rabu', active: false, start: '', end: '' },
        { key: 'Kamis', label: 'Kamis', active: false, start: '', end: '' },
        { key: 'Jumat', label: 'Jumat', active: false, start: '', end: '' },
        { key: 'Sabtu', label: 'Sabtu', active: false, start: '', end: '' },
        { key: 'Minggu', label: 'Minggu', active: false, start: '', end: '' },
    ]

    const [muchtarDays, setMuchtarDays] = useState(createEmptyDays)

    useEffect(() => {
        Promise.resolve().then(() => {
            if (initialData) {
                setNama(initialData.nama || '')
                setSpesialisasi(initialData.spesialisasi || '')

                const mapSchedule = (targetJadwal) =>
                    createEmptyDays().map((d) => {
                        if (!targetJadwal || !Array.isArray(targetJadwal)) return d
                        const match = targetJadwal.find((j) =>
                            j.hari && j.hari.toLowerCase().includes(d.key.toLowerCase())
                        )
                        if (match && match.jam) {
                            const parts = match.jam.split('-')
                            const start = parts[0] ? parts[0].trim() : ''
                            const end = parts[1] ? parts[1].trim() : ''
                            return { ...d, active: true, start: start || '', end: end || '' }
                        }
                        return d
                    })

                const rawJadwal =
                    (Array.isArray(initialData.jadwalMuchtar) && initialData.jadwalMuchtar.length > 0)
                        ? initialData.jadwalMuchtar
                        : ((Array.isArray(initialData.jadwal) && initialData.jadwal.length > 0)
                            ? initialData.jadwal
                            : [])

                setMuchtarDays(mapSchedule(rawJadwal))
            } else {
                setNama('')
                setSpesialisasi('')
                setMuchtarDays(createEmptyDays())
            }
            setError('')
        })
    }, [initialData, isOpen])

    useLockBodyScroll(isOpen)

    if (!isOpen) return null

    // Handler toggle hari & input jam untuk Cabang Muchtar
    const handleToggleMuchtarDay = (index) => {
        setMuchtarDays((prev) =>
            prev.map((day, i) =>
                i === index
                    ? { ...day, active: !day.active }
                    : day
            )
        )
    }

    const handleMuchtarTimeChange = (index, field, value) => {
        setMuchtarDays((prev) =>
            prev.map((day, i) => (i === index ? { ...day, [field]: value } : day))
        )
    }

    const handleSubmit = (e) => {
        e.preventDefault()
        setError('')

        if (!nama.trim()) {
            setError('Nama lengkap dokter wajib diisi.')
            return
        }
        if (!spesialisasi.trim()) {
            setError('Spesialisasi wajib diisi.')
            return
        }

        const activeDays = muchtarDays.filter((d) => d.active)
        if (activeDays.length === 0) {
            setError('Silakan pilih minimal satu hari jadwal praktik dokter.')
            return
        }

        for (const day of activeDays) {
            if (!day.start || !day.start.trim() || !day.end || !day.end.trim()) {
                setError(`Jam mulai dan jam selesai untuk hari ${day.label} wajib diisi.`)
                return
            }
        }

        const activeMuchtar = activeDays.map((d) => ({
            hari: `${d.key}:`,
            jam: `${d.start.trim()} - ${d.end.trim()}`,
        }))

        if (isEdit) {
            const isSameNama = nama.trim().toLowerCase() === (initialData?.nama || '').trim().toLowerCase()
            const isSameSpesialisasi = spesialisasi.trim().toLowerCase() === (initialData?.spesialisasi || '').trim().toLowerCase()

            const origJadwal = (initialData?.jadwalMuchtar || initialData?.jadwal || [])
                .map((j) => `${(j.hari || '').toLowerCase()}_${(j.jam || '').replace(/\s+/g, '')}`)
                .sort()
                .join('|')
            const newJadwal = activeMuchtar
                .map((j) => `${(j.hari || '').toLowerCase()}_${(j.jam || '').replace(/\s+/g, '')}`)
                .sort()
                .join('|')
            const isSameSchedule = origJadwal === newJadwal

            if (isSameNama && isSameSpesialisasi && isSameSchedule) {
                const noChangeMsg = 'Anda belum mengubah data apapun pada dokter ini.'
                setError(noChangeMsg)
                if (onNoChange) {
                    onNoChange(noChangeMsg)
                }
                return
            }
        }

        const payload = {
            id: initialData?.id || Date.now(),
            nama: nama.trim(),
            spesialisasi: spesialisasi.trim(),
            status: initialData?.status || 'Aktif',
            cabang: 'Muchtar',
            cabangMuchtar: true,
            jadwal: activeMuchtar,
            jadwalMuchtar: activeMuchtar,
        }

        onSubmit(payload)
        onClose()
    }

    return (
        <div className="fixed top-0 inset-x-0 h-[100dvh] z-50 flex items-center justify-center px-3.5 py-4 sm:px-6 sm:py-8 bg-slate-900/40 backdrop-blur-xs font-['Poppins'] animate-fadeIn overflow-hidden overscroll-contain">
            <div className="bg-white rounded-2xl sm:rounded-3xl w-full max-w-xl shadow-2xl border border-slate-100 max-h-[84dvh] sm:max-h-[86dvh] flex flex-col overflow-hidden my-auto">
                {/* Header Modal (Fixed, tidak ikut ke-scroll) */}
                <div className="shrink-0 flex items-center justify-between px-4 pt-4 pb-3 sm:px-6 sm:pt-6 lg:px-7 border-b border-gray-100 bg-white">
                    <div className="flex items-center gap-2 sm:gap-2.5">
                        <DoctorIcon className="w-4.5 h-4.5 sm:w-5 sm:h-5 text-slate-700 shrink-0" />
                        <h2 className="text-sm sm:text-base font-semibold text-slate-800 tracking-tight">
                            {isEdit ? 'Update Data Dokter' : 'Tambah Dokter Baru'}
                        </h2>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600 p-1.5 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
                        aria-label="Tutup modal"
                    >
                        <ClearIcon className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                    </button>
                </div>

                {/* Body Modal (Scrollable) */}
                <div ref={modalBodyRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 lg:px-7">
                    <div className="pb-4 sm:pb-6 lg:pb-7">
                        {/* Pesan Error */}
                {error && (
                    <div className="mt-3 px-4 py-2 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs font-medium">
                        {error}
                    </div>
                )}

                {/* Formulir */}
                <form onSubmit={handleSubmit} className="mt-4 space-y-4">
                    {/* Grid 2 Kolom: Nama Lengkap & Spesialisasi */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {/* Input Nama Lengkap */}
                        <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-800 mb-1.5">
                                Nama Lengkap Dokter
                            </label>
                            <div className="relative flex items-center">
                                <input
                                    type="text"
                                    value={nama}
                                    onChange={(e) => setNama(e.target.value)}
                                    placeholder="Nama Lengkap Dokter"
                                    className="w-full px-3.5 sm:px-4 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm text-gray-800 placeholder-gray-400 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none transition-all pr-10"
                                />
                                {nama && (
                                    <button
                                        type="button"
                                        onClick={() => setNama('')}
                                        className="absolute right-3 p-1 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors"
                                    >
                                        <ClearIcon className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* Input Spesialisasi */}
                        <div>
                            <label className="block text-xs sm:text-sm font-medium text-gray-800 mb-1.5">
                                Spesialisasi
                            </label>
                            <div className="relative flex items-center">
                                <input
                                    type="text"
                                    value={spesialisasi}
                                    onChange={(e) => setSpesialisasi(e.target.value)}
                                    placeholder="Masukkan Spesialisasi"
                                    className="w-full px-3.5 sm:px-4 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm text-gray-800 placeholder-gray-400 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none transition-all pr-10"
                                />
                                {spesialisasi && (
                                    <button
                                        type="button"
                                        onClick={() => setSpesialisasi('')}
                                        className="absolute right-3 p-1 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
                                    >
                                        <ClearIcon className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Card Jadwal Praktik Cabang Muchtar */}
                    <div className="rounded-2xl border border-gray-200 p-4 sm:p-5 bg-white">
                        <div className="mb-1">
                            <span className="font-semibold text-sm text-slate-800">
                                Jadwal Praktek Cabang Muchtar
                            </span>
                        </div>
                        <p className="text-xs text-gray-500 mb-3.5 font-normal">
                            Centang hari aktif dan tentukan jam mulai serta jam berakhir praktik.
                        </p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {muchtarDays.map((day, idx) => (
                                <div
                                    key={day.key}
                                    className={`rounded-xl border p-2.5 flex flex-col transition-all ${day.active
                                        ? 'border-gray-300 bg-white shadow-2xs gap-2'
                                        : 'border-gray-200 bg-gray-50/60'
                                        }`}
                                >
                                    <label className="flex items-center gap-2 cursor-pointer text-xs sm:text-sm font-semibold text-slate-800 select-none">
                                        <span className="relative shrink-0 w-3.5 h-3.5">
                                            <input
                                                type="checkbox"
                                                checked={day.active}
                                                onChange={() => handleToggleMuchtarDay(idx)}
                                                className="peer sr-only"
                                            />
                                            <span className="block w-3.5 h-3.5 rounded border-2 border-gray-300 bg-white peer-checked:bg-[#49baff] peer-checked:border-[#49baff] transition-all" />
                                            {day.active && (
                                                <svg className="absolute inset-0 m-auto w-2 h-2 text-white pointer-events-none" viewBox="0 0 12 10" fill="none">
                                                    <path d="M1 5l3.5 3.5L11 1" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                                                </svg>
                                            )}
                                        </span>
                                        <span>{day.label}</span>
                                    </label>

                                    {day.active && (
                                        <div className="flex items-center gap-2">
                                            <input
                                                type="number"
                                                value={day.start}
                                                onChange={(e) => handleMuchtarTimeChange(idx, 'start', e.target.value)}
                                                placeholder="09.00"
                                                className="w-full min-w-0 text-center py-1.5 px-2 rounded-lg border border-gray-200 text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm font-medium text-gray-700 bg-white focus:border-[#49baff] focus:outline-none"
                                            />
                                            <span className="text-gray-400 text-xs shrink-0">-</span>
                                            <input
                                                type="number"
                                                value={day.end}
                                                onChange={(e) => handleMuchtarTimeChange(idx, 'end', e.target.value)}
                                                placeholder="13.00"
                                                className="w-full min-w-0 text-center py-1.5 px-2 rounded-lg border border-gray-200 text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm font-medium text-gray-700 bg-white focus:border-[#49baff] focus:outline-none"
                                            />
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Footer Actions */}
                    <div className="pt-4 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3 border-t border-gray-100">
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#e62e2e] hover:bg-[#cf2525] active:scale-[0.99] text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer shadow-sm flex items-center justify-center"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#49baff] hover:bg-[#38a9ee] active:scale-[0.99] text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer shadow-md shadow-[#49baff]/30 flex items-center justify-center gap-1.5"
                        >
                            {isEdit ? 'Simpan Perubahan' : 'Tambah +'}
                        </button>
                    </div>
                </form>
                    </div>
                </div>
            </div>
        </div>
    )
}

