import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import DashboardLayout from '../components/DashboardLayout'
import EmptyState from '../components/EmptyState'
import Pagination from '../components/pagination'
import ConfirmModal from '../components/ConfirmModal'
import {
    EMRIcon,
    ChevronDownIcon,
    CheckIcon,
    ClearIcon,
    CalendarOutlineIcon,
    FilterResetIcon,
    SearchIcon,
    SpinnerIcon,
    ErrorIcon,
    TrashIcon,
    EditIcon,
    ExcelIcon,
} from '../components/icon'
import { toDateInputValue, toDisplayDate } from '../utils/date'
import { API } from '../utils/api'
import { getAuthToken } from '../utils/auth'

export default function EMR({ onNavigate, onLogout }) {
    const [activeTab, setActiveTab] = useState('emr')

    // State Input Form EMR Bagian Atas
    const [inputPasien, setInputPasien] = useState('')
    const [inputTanggal, setInputTanggal] = useState('')
    const [inputRegio, setInputRegio] = useState('')
    const [inputDokter, setInputDokter] = useState('')
    // Kunci field tanggal & dokter setelah pasien dipilih dari dropdown
    const [isPatientLocked, setIsPatientLocked] = useState(false)
    const [inputAnamnesa, setInputAnamnesa] = useState('')
    const [inputTindakan, setInputTindakan] = useState('')
    const [inputResep, setInputResep] = useState('')
    const [inputTerapi, setInputTerapi] = useState('')

    // State Pasien Search / Combobox pada Form Input (Atas)
    const [isPasienFormOpen, setIsPasienFormOpen] = useState(false)
    const pasienFormRef = useRef(null)
    const mainScrollRef = useRef(null)
    const formCardRef = useRef(null)
    const formErrorRef = useRef(null)
    const tableSectionRef = useRef(null)

    // State Mode Edit / Update langsung pada form (tanpa pop up)
    const [editingId, setEditingId] = useState(null)
    const [toastMessage, setToastMessage] = useState(null)
    const [formError, setFormError] = useState('')

    // State Loading Simpan
    const [isSubmitting, setIsSubmitting] = useState(false)

    // State Modal Konfirmasi Hapus Rekam Medis
    const [deleteConfirm, setDeleteConfirm] = useState({ isOpen: false, id: null, nama: '' })

    // State Modal Konfirmasi Simpan / Perbarui Rekam Medis
    const [submitConfirm, setSubmitConfirm] = useState({ isOpen: false, isEdit: false })
    const [pendingPayload, setPendingPayload] = useState(null)

    // State Riwayat Rekam Medis (EMR) - Bersih dari data dummy, siap input manual
    const [emrList, setEmrList] = useState([])
    const [dbPatients, setDbPatients] = useState([])
    const [dokterOptions, setDokterOptions] = useState([])
    const [isLoading, setIsLoading] = useState(true)
    const [apiError, setApiError] = useState(null)

    // State Filter Bagian Bawah
    const [searchQuery, setSearchQuery] = useState('')
    const [startDate, setStartDate] = useState('')
    const [endDate, setEndDate] = useState('')
    const [selectedPasienFilter, setSelectedPasienFilter] = useState('Semua Pasien')
    const [selectedDokterFilter, setSelectedDokterFilter] = useState('Semua Dokter')
    const [currentPage, setCurrentPage] = useState(1)
    const itemsPerPage = 5

    // State Pasien Search / Dropdown pada Filter Riwayat (Bawah)
    const [isPasienFilterOpen, setIsPasienFilterOpen] = useState(false)
    const [pasienFilterSearch, setPasienFilterSearch] = useState('')
    const pasienFilterRef = useRef(null)
    const filterSearchInputRef = useRef(null)

    // Ambil data EMR dari Backend REST API (GET /api/v1/rekam-medis)
    const fetchEmr = useCallback(async () => {
        setIsLoading(true)
        setApiError(null)

        try {
            const token = getAuthToken(onLogout)
            if (!token) return

            const response = await fetch(API.emr.base, {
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
                throw new Error(result?.error?.message || 'Gagal memuat riwayat rekam medis.')
            }

            setEmrList(result.data || [])
        } catch (err) {
            console.error('Error saat fetch EMR:', err)
            setApiError(err.message || 'Tidak dapat terhubung ke server backend.')
        } finally {
            setIsLoading(false)
        }
    }, [onLogout])

    // Ambil daftar dokter dari Backend REST API (GET /api/v1/dokter)
    const fetchDokterList = useCallback(async () => {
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
            if (response.ok && result.success && Array.isArray(result.data)) {
                setDokterOptions(result.data.map((d) => d.nama))
            }
        } catch (err) {
            console.error('Error saat fetch dokter options:', err)
        }
    }, [onLogout])

    // Ambil daftar pasien dari Backend REST API (GET /api/v1/rekam-medis/patients)
    const fetchPatients = useCallback(async () => {
        try {
            const token = getAuthToken(onLogout)
            if (!token) return

            const response = await fetch(API.emr.patients, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
            })

            const result = await response.json()
            if (response.ok && result.success && Array.isArray(result.data)) {
                setDbPatients(result.data)
            }
        } catch (err) {
            console.error('Error saat fetch patients list:', err)
        }
    }, [onLogout])

    useEffect(() => {
        let isMounted = true
        Promise.resolve().then(() => {
            if (!isMounted) return
            fetchEmr()
            fetchDokterList()
            fetchPatients()
        })
        return () => {
            isMounted = false
        }
    }, [fetchEmr, fetchDokterList, fetchPatients])

    // 1. Daftar pasien untuk Form Input (HANYA pasien yang memiliki jadwal reservasi aktif)
    const formPasienList = useMemo(() => {
        const patientMap = new Map()

        dbPatients.forEach((p) => {
            const name = typeof p === 'object' ? p.nama : p
            const isRescheduled = typeof p === 'object' ? Boolean(p.isRescheduled) : false
            const status = typeof p === 'object' ? p.status : 'Appointment'
            const tanggal = typeof p === 'object' ? (p.tanggal || '') : ''
            const dokter = typeof p === 'object' ? (p.dokter || '') : ''

            if (name && name.trim()) {
                patientMap.set(name.trim().toLowerCase(), {
                    id: typeof p === 'object' ? p.id : undefined,
                    nama: name.trim(),
                    isRescheduled,
                    status,
                    tanggal,
                    dokter,
                })
            }
        })

        return Array.from(patientMap.values()).sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
    }, [dbPatients])

    // 2. Daftar semua pasien unik untuk Filter Riwayat (Gabungan dari reservasi + seluruh riwayat EMR)
    const allPasienList = useMemo(() => {
        const patientMap = new Map()

        // Masukkan pasien dari formPasienList (reservasi aktif)
        formPasienList.forEach((p) => {
            patientMap.set(p.nama.trim().toLowerCase(), p)
        })

        // Gabungkan riwayat EMR agar semua pasien lama yang pernah berobat tetap bisa dicari/difilter
        emrList.forEach((item) => {
            if (item.namaPasien && item.namaPasien.trim()) {
                const key = item.namaPasien.trim().toLowerCase()
                const existing = patientMap.get(key)
                if (!existing) {
                    patientMap.set(key, {
                        id: item.pasien_id,
                        nama: item.namaPasien.trim(),
                        isRescheduled: false,
                        status: 'Appointment',
                        tanggal: item.tanggalIso || '',
                        dokter: item.dokter || '',
                    })
                } else {
                    if (!existing.tanggal && item.tanggalIso) {
                        existing.tanggal = item.tanggalIso
                    }
                    if (!existing.dokter && item.dokter) {
                        existing.dokter = item.dokter
                    }
                }
            }
        })

        return Array.from(patientMap.values()).sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
    }, [formPasienList, emrList])

    // Handler ketika admin memilih nama pasien dari autocomplete / dropdown
    const handleSelectPatient = useCallback((patientObj) => {
        if (!patientObj) return

        if (patientObj.isRescheduled) {
            setFormError(`Pasien "${patientObj.nama}" sedang berstatus Reschedule dan belum dapat mengisi rekam medis.`)
            return
        }

        setInputPasien(patientObj.nama)
        setIsPasienFormOpen(false)

        // Otomatis terisi tanggal dan dokter pemeriksa berdasarkan data pasien tersebut
        if (patientObj.tanggal) {
            setInputTanggal(patientObj.tanggal)
        }
        if (patientObj.dokter) {
            setDokterOptions((prev) => (prev.includes(patientObj.dokter) ? prev : [...prev, patientObj.dokter]))
            setInputDokter(patientObj.dokter)
        }
        // Kunci field tanggal & dokter agar tidak bisa diubah manual
        setIsPatientLocked(true)
        setFormError('')
    }, [])

    // Daftar pasien yang terfilter untuk Form Input (Atas) - hanya pasien dengan reservasi aktif
    const filteredPasienForm = useMemo(() => {
        if (!inputPasien.trim()) return formPasienList
        const q = inputPasien.trim().toLowerCase()
        return formPasienList.filter((p) => p.nama.toLowerCase().includes(q))
    }, [formPasienList, inputPasien])

    // Daftar pasien yang terfilter untuk Filter Riwayat (Bawah)
    const filteredPasienFilter = useMemo(() => {
        if (!pasienFilterSearch.trim()) return allPasienList
        const q = pasienFilterSearch.trim().toLowerCase()
        return allPasienList.filter((p) => p.nama.toLowerCase().includes(q))
    }, [allPasienList, pasienFilterSearch])

    // Tutup dropdown saat klik di luar area
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (pasienFormRef.current && !pasienFormRef.current.contains(event.target)) {
                setIsPasienFormOpen(false)
            }
            if (pasienFilterRef.current && !pasienFilterRef.current.contains(event.target)) {
                setIsPasienFilterOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => document.removeEventListener('mousedown', handleClickOutside)
    }, [])

    // Auto-focus input pencarian saat dropdown filter pasien dibuka
    useEffect(() => {
        if (isPasienFilterOpen && filterSearchInputRef.current) {
            filterSearchInputRef.current.focus()
        }
    }, [isPasienFilterOpen])

    // Helper untuk mengubah filter sekaligus mereset pagination ke halaman 1
    const applyFilter = useCallback((setter, value) => {
        setter(value)
        setCurrentPage(1)
    }, [setCurrentPage])

    // Toast notifikasi hilang otomatis setelah 4 detik
    useEffect(() => {
        if (!toastMessage) return
        const timer = setTimeout(() => setToastMessage(null), 4000)
        return () => clearTimeout(timer)
    }, [toastMessage])

    // Auto-scroll ke kotak alert form EMR (baik di desktop maupun mobile/tablet)
    useEffect(() => {
        if (!formError) return
        const rafId = requestAnimationFrame(() => {
            if (formErrorRef.current) {
                formErrorRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
            } else if (formCardRef.current) {
                formCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
            }
        })
        return () => cancelAnimationFrame(rafId)
    }, [formError])

    const handleTabChange = (tabId) => {
        setActiveTab(tabId)
        if (onNavigate) {
            onNavigate(tabId)
        }
    }

    // Mengisi form di atas ketika salah satu baris tabel diklik untuk di-update
    const handleSelectRowToUpdate = (item) => {
        setEditingId(item.id)
        setInputPasien(item.namaPasien)
        setIsPasienFormOpen(false)
        setInputTanggal(item.tanggalIso || toDateInputValue(item.tanggal))
        setInputRegio(item.regio || '')
        setInputDokter(item.dokter)
        setInputAnamnesa(item.anamnesa || '')
        setInputTindakan(item.tindakan || '')
        setInputResep(item.resep || '')
        setInputTerapi(item.terapi || '')
        setFormError('')
        // Saat edit data lama, field tanggal & dokter bisa diubah bebas
        setIsPatientLocked(false)

        // Scroll langsung ke form input di bagian atas container <main> dan window
        if (mainScrollRef.current) {
            mainScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' })
        }
        if (formCardRef.current) {
            formCardRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
        window.scrollTo({ top: 0, behavior: 'smooth' })
    }

    // Reset Form Input
    const handleResetForm = () => {
        setEditingId(null)
        setInputPasien('')
        setIsPasienFormOpen(false)
        setInputTanggal('')
        setInputRegio('')
        setInputDokter('')
        setInputAnamnesa('')
        setInputTindakan('')
        setInputResep('')
        setInputTerapi('')
        setFormError('')
        // Buka kunci field tanggal & dokter saat form direset
        setIsPatientLocked(false)
    }

    // Validasi dan Simpan EMR langsung (tanpa pop up alert konfirmasi)
    const handlePreSubmit = (e) => {
        e.preventDefault()
        setFormError('')

        if (!inputPasien.trim()) {
            setFormError('Silakan pilih atau ketik nama pasien terlebih dahulu.')
            return
        }

        // Validasi: Pasien berstatus Reschedule tidak boleh dibuatkan EMR
        const chosenPatient = formPasienList.find(
            (p) => p.nama.toLowerCase() === inputPasien.trim().toLowerCase()
        )
        if (chosenPatient && chosenPatient.isRescheduled) {
            setFormError(`Pasien "${chosenPatient.nama}" sedang berstatus Reschedule dan belum dapat mengisi rekam medis. Silakan sesuaikan reservasi terlebih dahulu.`)
            return
        }
        if (!inputTanggal.trim()) {
            setFormError('Silakan isi tanggal pemeriksaan rekam medis.')
            return
        }
        if (!inputRegio.trim()) {
            setFormError('Silakan isi regio (gigi) pemeriksaan.')
            return
        }
        if (!inputDokter || !inputDokter.trim()) {
            setFormError('Silakan pilih dokter pemeriksa.')
            return
        }
        if (!inputAnamnesa.trim()) {
            setFormError('Silakan isi anamnesa (diagnosa) rekam medis.')
            return
        }
        if (!inputTindakan.trim()) {
            setFormError('Silakan isi tindakan pelayanan rekam medis.')
            return
        }
        if (!inputResep.trim()) {
            setFormError('Silakan isi resep obat (PF) rekam medis.')
            return
        }
        if (!inputTerapi.trim()) {
            setFormError('Silakan isi terapi (prosedur) rekam medis.')
            return
        }

        // Validasi: Jika sedang mengedit/update, pastikan ada perubahan data
        if (editingId) {
            const currentItem = emrList.find((i) => i.id === editingId)
            if (currentItem) {
                const origPasien = (currentItem.namaPasien || '').trim().toLowerCase()
                const origTanggal = (currentItem.tanggalIso || toDateInputValue(currentItem.tanggal) || '').trim()
                const origRegio = (currentItem.regio || '').trim().toLowerCase()
                const origDokter = (currentItem.dokter || '').trim().toLowerCase()
                const origAnamnesa = (currentItem.anamnesa || '').trim().toLowerCase()
                const origTindakan = (currentItem.tindakan || '').trim().toLowerCase()
                const origResep = (currentItem.resep || '').trim().toLowerCase()
                const origTerapi = (currentItem.terapi || '').trim().toLowerCase()

                const isUnchanged =
                    inputPasien.trim().toLowerCase() === origPasien &&
                    inputTanggal.trim() === origTanggal &&
                    inputRegio.trim().toLowerCase() === origRegio &&
                    inputDokter.trim().toLowerCase() === origDokter &&
                    inputAnamnesa.trim().toLowerCase() === origAnamnesa &&
                    inputTindakan.trim().toLowerCase() === origTindakan &&
                    inputResep.trim().toLowerCase() === origResep &&
                    inputTerapi.trim().toLowerCase() === origTerapi

                if (isUnchanged) {
                    const noChangeMsg = 'Anda belum mengubah data apapun pada rekam medis ini.'
                    setToastMessage({
                        type: 'error',
                        text: noChangeMsg,
                    })
                    // Langsung kosongkan seluruh input di kotak input (reset form)
                    handleResetForm()
                    // Fokus dan scroll otomatis ke tabel riwayat rekam medis di bawah
                    setTimeout(() => {
                        if (tableSectionRef.current) {
                            tableSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
                        }
                    }, 100)
                    return
                }
            }
        }

        // Validasi Anti Duplikasi Data: Cek apakah data yang sama persis sudah pernah diinputkan
        const isDuplicate = emrList.some((item) => {
            if (editingId && item.id === editingId) return false

            const samePatient = (item.namaPasien || '').trim().toLowerCase() === inputPasien.trim().toLowerCase()
            const itemDate = item.tanggalIso || toDateInputValue(item.tanggal) || ''
            const inputDateClean = inputTanggal.trim()
            const sameDate = itemDate === inputDateClean || item.tanggal === inputDateClean
            const sameDoctor = (item.dokter || '').trim().toLowerCase() === inputDokter.trim().toLowerCase()

            const itemRegio = (item.regio || '').trim().toLowerCase()
            const itemAnamnesa = (item.anamnesa || '').trim().toLowerCase()
            const itemTindakan = (item.tindakan || '').trim().toLowerCase()
            const itemResep = (item.resep || '').trim().toLowerCase()
            const itemTerapi = (item.terapi || '').trim().toLowerCase()

            const inRegio = (inputRegio || '').trim().toLowerCase()
            const inAnamnesa = (inputAnamnesa || '').trim().toLowerCase()
            const inTindakan = (inputTindakan || '').trim().toLowerCase()
            const inResep = (inputResep || '').trim().toLowerCase()
            const inTerapi = (inputTerapi || '').trim().toLowerCase()

            return (
                samePatient &&
                sameDate &&
                sameDoctor &&
                itemRegio === inRegio &&
                itemAnamnesa === inAnamnesa &&
                itemTindakan === inTindakan &&
                itemResep === inResep &&
                itemTerapi === inTerapi
            )
        })

        if (isDuplicate) {
            const dupMsg = `Data rekam medis dengan rincian yang sama persis sudah pernah tersimpan sebelumnya untuk pasien "${inputPasien.trim()}". Tidak dapat menginputkan data yang sama untuk mencegah duplikasi data.`
            setFormError(dupMsg)
            return
        }

        const payload = {
            namaPasien: inputPasien.trim(),
            tanggal: inputTanggal.trim(),
            tanggal_pemeriksaan: inputTanggal.trim(),
            tanggalPemeriksaan: inputTanggal.trim(),
            regio: inputRegio.trim(),
            dokter: inputDokter,
            anamnesa: inputAnamnesa.trim(),
            tindakan: inputTindakan.trim(),
            resep: inputResep.trim(),
            terapi: inputTerapi.trim(),
        }

        // Simpan payload sementara, lalu buka modal konfirmasi
        setPendingPayload(payload)
        setSubmitConfirm({ isOpen: true, isEdit: Boolean(editingId) })
    }

    // Eksekusi Simpan Data ke Backend setelah admin mengkonfirmasi
    const handleSaveEmr = async (payload) => {
        setIsSubmitting(true)
        setFormError('')

        try {
            const token = getAuthToken(onLogout)
            if (!token) return

            const isEdit = Boolean(editingId)
            const url = isEdit ? API.emr.byId(editingId) : API.emr.base
            const method = isEdit ? 'PUT' : 'POST'

            const response = await fetch(url, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify(payload),
            })

            const result = await response.json()

            if (!response.ok || !result.success) {
                if (response.status === 401 && onLogout) {
                    onLogout()
                    return
                }
                throw new Error(result?.error?.message || 'Gagal menyimpan rekam medis.')
            }

            setToastMessage({
                type: 'success',
                text: isEdit
                    ? 'Rekam medis berhasil diperbarui!'
                    : 'Rekam medis baru berhasil disimpan!',
            })

            // Pindahkan data yang baru di-update/ditambah ke posisi teratas tabel
            if (isEdit) {
                setEmrList((prev) => [result.data, ...prev.filter((item) => item.id !== editingId)])
            } else {
                setEmrList((prev) => [result.data, ...prev])
            }
            setCurrentPage(1)

            handleResetForm()
            fetchPatients()

            // Fokus dan scroll otomatis ke tabel riwayat rekam medis di bawah
            setTimeout(() => {
                if (tableSectionRef.current) {
                    tableSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
                }
            }, 100)
        } catch (err) {
            console.error('Error saat simpan EMR:', err)
            const errText = err.message || 'Terjadi kesalahan saat menyimpan rekam medis.'
            setFormError(errText)
            setToastMessage({
                type: 'error',
                text: errText,
            })
        } finally {
            setIsSubmitting(false)
        }
    }

    // Trigger Buka Modal Konfirmasi Hapus Rekam Medis
    const handleDeleteEmr = (id, nama) => {
        setDeleteConfirm({ isOpen: true, id, nama })
    }

    // Eksekusi Hapus Rekam Medis setelah Konfirmasi (DELETE /api/v1/rekam-medis/:id)
    const handleConfirmDeleteEmr = async () => {
        const { id, nama } = deleteConfirm
        if (!id) return

        try {
            const token = getAuthToken(onLogout)
            if (!token) return

            const response = await fetch(API.emr.byId(id), {
                method: 'DELETE',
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
                throw new Error(result?.error?.message || 'Gagal menghapus rekam medis.')
            }

            setEmrList((prev) => prev.filter((item) => item.id !== id))
            setToastMessage({
                type: 'success',
                text: `Rekam medis untuk ${nama} berhasil dihapus.`,
            })

            // Jika sedang mengedit item yang baru dihapus, reset form
            if (editingId === id) {
                handleResetForm()
            }
        } catch (err) {
            console.error('Error saat menghapus rekam medis:', err)
            setToastMessage({
                type: 'error',
                text: err.message || 'Terjadi kesalahan saat menghapus data.',
            })
        } finally {
            setDeleteConfirm({ isOpen: false, id: null, nama: '' })
        }
    }

    // Filter data tabel riwayat EMR secara instan (<10 detik sesuai Target G3)
    // Menu search menyeluruh untuk mencari di semua kolom (Pasien, Dokter, Diagnosa, Tindakan, Prosedur, Resep, Regio, Tanggal)
    const filteredEmrList = useMemo(() => {
        return emrList.filter((item) => {
            const query = searchQuery.toLowerCase().trim()
            const matchesSearch =
                !query ||
                (item.namaPasien && item.namaPasien.toLowerCase().includes(query)) ||
                (item.dokter && item.dokter.toLowerCase().includes(query)) ||
                (item.anamnesa && item.anamnesa.toLowerCase().includes(query)) ||
                (item.tindakan && item.tindakan.toLowerCase().includes(query)) ||
                (item.terapi && item.terapi.toLowerCase().includes(query)) ||
                (item.resep && item.resep.toLowerCase().includes(query)) ||
                (item.regio && item.regio.toLowerCase().includes(query)) ||
                (item.tanggal && item.tanggal.toLowerCase().includes(query)) ||
                (item.tanggalIso && item.tanggalIso.toLowerCase().includes(query))

            const matchesPasien =
                selectedPasienFilter === 'Semua Pasien' ||
                item.namaPasien.trim().toLowerCase() === selectedPasienFilter.trim().toLowerCase()

            const matchesDokter =
                selectedDokterFilter === 'Semua Dokter' || item.dokter === selectedDokterFilter

            // Bandingkan tanggal menggunakan format ISO (YYYY-MM-DD) → string comparison aman tanpa timezone issue
            let matchesDate = true
            if (startDate || endDate) {
                const itemIso = item.tanggalIso || ''
                if (itemIso) {
                    if (startDate) matchesDate = matchesDate && itemIso >= startDate
                    if (endDate) matchesDate = matchesDate && itemIso <= endDate
                }
            }

            return matchesSearch && matchesPasien && matchesDokter && matchesDate
        })
    }, [emrList, searchQuery, selectedPasienFilter, selectedDokterFilter, startDate, endDate])

    // Fungsi unduh data rekam medis ke file Excel (.xlsx) dengan tampilan desain profesional (Lazy Load XLSX)
    const handleExportExcel = async () => {
        if (!filteredEmrList || filteredEmrList.length === 0) {
            setToastMessage({
                type: 'warning',
                text: 'Tidak ada data rekam medis yang dapat diunduh.',
            })
            return
        }

        // Lazy load library xlsx-js-style secara asinkron hanya saat tombol unduh diklik
        const xlsxModule = await import('xlsx-js-style')
        const XLSX = xlsxModule?.default?.utils ? xlsxModule.default : xlsxModule

        const dateNow = new Date()
        const tanggalCetak = dateNow.toLocaleDateString('id-ID', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        })

        // 1. Data baris (Judul laporan, metadata, spasi, header kolom, dan isi data)
        const rows = [
            ['KLINIK GIGI IN DENTAL CARE'],
            ['LAPORAN REKAM MEDIS ELEKTRONIK (EMR) PASIEN'],
            [`Tanggal Unduh: ${tanggalCetak}  |  Total Data: ${filteredEmrList.length} Rekam Medis`],
            [], // Baris kosong pemisah
            [
                'NO',
                'NAMA PASIEN',
                'TANGGAL PEMERIKSAAN',
                'REGIO',
                'ANAMNESA (DIAGNOSA)',
                'TINDAKAN PELAYANAN',
                'PF (RESEP)',
                'TERAPI (PROSEDUR)',
                'DOKTER PEMERIKSA',
            ],
        ]

        // 2. Masukkan data rekam medis
        filteredEmrList.forEach((item, index) => {
            rows.push([
                index + 1,
                item.namaPasien || '-',
                toDisplayDate(item.tanggalPemeriksaan || item.tanggal_pemeriksaan || item.tanggal || item.tanggalIso),
                item.regio || '-',
                item.anamnesa || '-',
                item.tindakan || '-',
                item.resep || '-',
                item.terapi || '-',
                item.dokter || '-',
            ])
        })

        // Baris footer rekapitulasi data
        const totalRowIdx = rows.length
        rows.push([`TOTAL REKAM MEDIS: ${filteredEmrList.length} DATA`, '', '', '', '', '', '', '', ''])

        // 3. Konversi array of arrays ke Worksheet
        const ws = XLSX.utils.aoa_to_sheet(rows)

        // Definisi Border Elegan
        const borderThin = {
            top: { style: 'thin', color: { rgb: 'CBD5E1' } },
            bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
            left: { style: 'thin', color: { rgb: 'CBD5E1' } },
            right: { style: 'thin', color: { rgb: 'CBD5E1' } },
        }

        const borderHeader = {
            top: { style: 'medium', color: { rgb: '0F172A' } },
            bottom: { style: 'medium', color: { rgb: '0F172A' } },
            left: { style: 'thin', color: { rgb: '38BDF8' } },
            right: { style: 'thin', color: { rgb: '38BDF8' } },
        }

        const colLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I']

        // Styling Baris Judul 1 (Nama Klinik)
        ws['A1'].s = {
            font: { name: 'Segoe UI', sz: 16, bold: true, color: { rgb: '0F172A' } },
            alignment: { horizontal: 'center', vertical: 'center' },
        }

        // Styling Baris Judul 2 (Nama Laporan)
        ws['A2'].s = {
            font: { name: 'Segoe UI', sz: 12, bold: true, color: { rgb: '0284C7' } },
            alignment: { horizontal: 'center', vertical: 'center' },
        }

        // Styling Baris Metadata (Tanggal Cetak)
        ws['A3'].s = {
            font: { name: 'Segoe UI', sz: 9, italic: true, color: { rgb: '64748B' } },
            alignment: { horizontal: 'center', vertical: 'center' },
        }

        // Styling Header Tabel (Baris ke-5 di Excel)
        colLetters.forEach((col) => {
            const cellAddr = `${col}5`
            if (ws[cellAddr]) {
                ws[cellAddr].s = {
                    font: { name: 'Segoe UI', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
                    fill: { fgColor: { rgb: '0284C7' } }, // Header warna biru medis
                    border: borderHeader,
                    alignment: { horizontal: 'center', vertical: 'center', wrapText: true },
                }
            }
        })

        // Styling Baris Data (Baris ke-6 sampai sebelum footer)
        filteredEmrList.forEach((_, idx) => {
            const rowNumber = idx + 6
            const isZebra = idx % 2 === 1
            const rowBgColor = isZebra ? 'F8FAFC' : 'FFFFFF' // Zebra striping halus

            colLetters.forEach((col) => {
                const cellAddr = `${col}${rowNumber}`
                if (ws[cellAddr]) {
                    const isCenter = ['A', 'C', 'D'].includes(col) // NO, Tanggal, Regio di tengah
                    const isPatientName = col === 'B'

                    ws[cellAddr].s = {
                        font: {
                            name: 'Segoe UI',
                            sz: 10,
                            bold: isPatientName,
                            color: { rgb: '1E293B' },
                        },
                        fill: { fgColor: { rgb: rowBgColor } },
                        border: borderThin,
                        alignment: {
                            horizontal: isCenter ? 'center' : 'left',
                            vertical: 'center',
                            wrapText: true,
                        },
                    }
                }
            })
        })

        // Styling Footer Summary Row
        const footerRowNumber = totalRowIdx + 1
        colLetters.forEach((col) => {
            const cellAddr = `${col}${footerRowNumber}`
            if (ws[cellAddr]) {
                ws[cellAddr].s = {
                    font: { name: 'Segoe UI', sz: 10, bold: true, color: { rgb: '0F172A' } },
                    fill: { fgColor: { rgb: 'E2E8F0' } },
                    border: {
                        top: { style: 'thin', color: { rgb: '94A3B8' } },
                        bottom: { style: 'medium', color: { rgb: '475569' } },
                        left: { style: 'thin', color: { rgb: 'CBD5E1' } },
                        right: { style: 'thin', color: { rgb: 'CBD5E1' } },
                    },
                    alignment: { horizontal: 'left', vertical: 'center' },
                }
            }
        })

        // Penggabungan Sel (Merges)
        ws['!merges'] = [
            { s: { r: 0, c: 0 }, e: { r: 0, c: 8 } }, // Title 1 (A1:I1)
            { s: { r: 1, c: 0 }, e: { r: 1, c: 8 } }, // Title 2 (A2:I2)
            { s: { r: 2, c: 0 }, e: { r: 2, c: 8 } }, // Metadata (A3:I3)
            { s: { r: totalRowIdx, c: 0 }, e: { r: totalRowIdx, c: 8 } }, // Footer Total (A:I)
        ]

        // Pengaturan Tinggi Baris (Row Heights)
        const rowHeights = [
            { hpt: 26 }, // Title 1
            { hpt: 22 }, // Title 2
            { hpt: 18 }, // Metadata
            { hpt: 8 },  // Spacing
            { hpt: 26 }, // Table Header
        ]
        filteredEmrList.forEach(() => {
            rowHeights.push({ hpt: 24 })
        })
        rowHeights.push({ hpt: 22 }) // Footer
        ws['!rows'] = rowHeights

        // Pengaturan Lebar Kolom yang Rapi & Proporsional
        ws['!cols'] = [
            { wch: 6 },  // NO
            { wch: 24 }, // NAMA PASIEN
            { wch: 22 }, // TANGGAL PEMERIKSAAN
            { wch: 12 }, // REGIO
            { wch: 36 }, // ANAMNESA (DIAGNOSA)
            { wch: 36 }, // TINDAKAN PELAYANAN
            { wch: 28 }, // PF (RESEP)
            { wch: 28 }, // TERAPI (PROSEDUR)
            { wch: 26 }, // DOKTER PEMERIKSA
        ]

        // 4. Buat workbook dan unduh file
        const wb = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(wb, ws, 'Rekam Medis (EMR)')

        const dateStr = dateNow.toISOString().split('T')[0]
        XLSX.writeFile(wb, `Laporan_Rekam_Medis_EMR_${dateStr}.xlsx`)
    }

    const paginatedEmrList = filteredEmrList.slice(
        (currentPage - 1) * itemsPerPage,
        currentPage * itemsPerPage
    )

    return (
        <DashboardLayout
            activeTab={activeTab}
            onTabChange={handleTabChange}
            onLogout={onLogout}
            title="Rekam Medis Elektronik (EMR) Pasien"
            subtitle="Input dan simpan rekam medis pasien lengkap."
            mainRef={mainScrollRef}
            mainClassName="gap-6 sm:gap-8"
        >
            {/* ====================================================
                1. BAGIAN ATAS: FORM INPUT & UPDATE REKAM MEDIS (EMR)
               ==================================================== */}
            <div className="flex flex-col gap-4">
                {/* Card Form Input Langsung */}
                <div ref={formCardRef} className="scroll-mt-18 sm:scroll-mt-20 lg:scroll-mt-4 bg-white rounded-2xl p-3.5 sm:p-5 lg:p-8 shadow-sm border border-slate-100 flex flex-col">
                    {/* Alert Notifikasi Error */}
                    {formError && (
                        <div
                            ref={formErrorRef}
                            className="scroll-mt-20 sm:scroll-mt-24 lg:scroll-mt-6 mb-4 px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-600 text-xs sm:text-sm font-medium flex items-center justify-between gap-2 animate-fadeIn"
                        >
                            <div className="flex items-center gap-2 min-w-0">
                                <ErrorIcon className="w-4 h-4 text-red-500 shrink-0" />
                                <span className="break-words">{formError}</span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setFormError('')}
                                className="text-red-400 hover:text-red-600 p-1 shrink-0 cursor-pointer"
                            >
                                <ClearIcon className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    )}

                    {/* Banner Mode Edit */}
                    {editingId && (
                        <div className="mb-5 px-4 py-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs sm:text-sm font-medium animate-fadeIn">
                            <span>
                                Sedang mengedit rekam medis pasien terpilih. Ubah data di bawah dan klik &quot;Simpan Perubahan&quot;.
                            </span>
                        </div>
                    )}

                    <form onSubmit={handlePreSubmit} className="space-y-4">
                        {/* Baris 1: Pilih Pasien, Tanggal Pemeriksaan, Dokter Pemeriksa */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
                            {/* Pilih Pasien (Bisa Ketik / Search) */}
                            <div ref={pasienFormRef} className="relative sm:col-span-2 lg:col-span-1">
                                <label className="text-xs sm:text-sm font-medium text-gray-800 mb-1.5 flex items-center justify-between gap-2">
                                    <span>Pilih Pasien</span>
                                    <span className="text-[11px] text-gray-400 font-normal">Ketik / cari nama</span>
                                </label>
                                <div className="relative flex items-center">
                                    <input
                                        type="text"
                                        value={inputPasien}
                                        disabled={Boolean(editingId)}
                                        onChange={(e) => {
                                            setInputPasien(e.target.value)
                                            setIsPasienFormOpen(true)
                                        }}
                                        onFocus={() => !editingId && setIsPasienFormOpen(true)}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Escape') {
                                                setIsPasienFormOpen(false)
                                            } else if (e.key === 'Tab') {
                                                setIsPasienFormOpen(false)
                                            } else if (e.key === 'Enter') {
                                                if (isPasienFormOpen && filteredPasienForm.length > 0) {
                                                    const firstAvailable = filteredPasienForm.find((p) => !p.isRescheduled)
                                                    if (firstAvailable) {
                                                        e.preventDefault()
                                                        handleSelectPatient(firstAvailable)
                                                    }
                                                }
                                            }
                                        }}
                                        onBlur={() => {
                                            if (editingId) return
                                            setTimeout(() => {
                                                const exactMatch = formPasienList.find(
                                                    (p) => p.nama.toLowerCase() === inputPasien.trim().toLowerCase()
                                                )
                                                if (exactMatch && !exactMatch.isRescheduled) {
                                                    if (exactMatch.tanggal && !inputTanggal) {
                                                        setInputTanggal(exactMatch.tanggal)
                                                    }
                                                    if (exactMatch.dokter && !inputDokter) {
                                                        setDokterOptions((prev) => (prev.includes(exactMatch.dokter) ? prev : [...prev, exactMatch.dokter]))
                                                        setInputDokter(exactMatch.dokter)
                                                    }
                                                }
                                            }, 200)
                                        }}
                                        placeholder="Ketik atau pilih nama pasien..."
                                        className={`w-full pl-4 pr-16 py-2.5 rounded-xl border text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm transition-all ${editingId
                                            ? 'border-gray-200 bg-gray-50 text-gray-500 cursor-not-allowed select-none'
                                            : 'border-gray-300 text-gray-800 placeholder-gray-400 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none'
                                            }`}
                                    />

                                    {/* Action Buttons di dalam input: Clear + Chevron */}
                                    {!editingId && (
                                        <div className="absolute right-2.5 flex items-center gap-1 text-gray-400">
                                            {inputPasien && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setInputPasien('')
                                                        setIsPasienFormOpen(true)
                                                        setIsPatientLocked(false)
                                                        setInputTanggal('')
                                                        setInputDokter('')
                                                    }}
                                                    title="Hapus nama pasien"
                                                    className="p-1 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                                                >
                                                    <ClearIcon className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setIsPasienFormOpen((prev) => !prev)}
                                                title="Buka / tutup daftar pasien"
                                                className="p-1 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer"
                                            >
                                                <ChevronDownIcon
                                                    className={`w-4 h-4 transition-transform duration-200 ${isPasienFormOpen ? 'rotate-180' : ''
                                                        }`}
                                                />
                                            </button>
                                        </div>
                                    )}
                                </div>

                                {/* Dropdown Menu Pasien untuk Form Input */}
                                {!editingId && isPasienFormOpen && (
                                    <div className="absolute left-0 right-0 top-full mt-1.5 bg-white rounded-xl shadow-xl border border-gray-200 z-50 overflow-hidden text-xs sm:text-sm animate-fadeIn">
                                        <div className="px-3 py-1.5 bg-gray-50/80 border-b border-gray-100 flex items-center justify-between text-[11px] text-gray-500 font-medium">
                                            <span>
                                                {inputPasien.trim()
                                                    ? `Hasil pencarian (${filteredPasienForm.length})`
                                                    : `Daftar Pasien (${formPasienList.length})`}
                                            </span>
                                            <span className="text-[10px] text-gray-400">Klik / Tap</span>
                                        </div>
                                        <div className="max-h-52 overflow-y-auto divide-y divide-gray-50">
                                            {filteredPasienForm.length > 0 ? (
                                                filteredPasienForm.map((p, idx) => {
                                                    const isSelected =
                                                        inputPasien.trim().toLowerCase() === p.nama.toLowerCase()
                                                    const isRescheduled = Boolean(p.isRescheduled)

                                                    return (
                                                        <button
                                                            key={idx}
                                                            type="button"
                                                            disabled={isRescheduled}
                                                            onClick={() => handleSelectPatient(p)}
                                                            className={`w-full px-4 py-3 sm:py-2.5 text-left flex items-center justify-between transition-colors ${isRescheduled
                                                                ? 'bg-gray-50/80 text-gray-400 cursor-not-allowed opacity-75'
                                                                : isSelected
                                                                    ? 'bg-blue-50 text-[#1e88e5] font-semibold cursor-pointer'
                                                                    : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900 cursor-pointer'
                                                                }`}
                                                        >
                                                            <div className="flex items-center gap-2 min-w-0">
                                                                <span className={isRescheduled ? 'text-gray-400' : ''}>
                                                                    {p.nama}
                                                                </span>
                                                                {isRescheduled && (
                                                                    <span className="text-[10px] px-1.5 py-0.5 rounded font-semibold bg-amber-50 text-amber-600 border border-amber-200 shrink-0">
                                                                        Reschedule
                                                                    </span>
                                                                )}
                                                            </div>
                                                            {isSelected && !isRescheduled && (
                                                                <CheckIcon className="w-4 h-4 text-[#1e88e5] shrink-0" />
                                                            )}
                                                        </button>
                                                    )
                                                })
                                            ) : (
                                                <div className="p-3 text-center">
                                                    <p className="text-gray-500 text-xs">
                                                        Tidak ada pasien bernama "{inputPasien}" di daftar.
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Tanggal Pemeriksaan */}
                            <div>
                                <label className="block text-xs sm:text-sm font-medium text-gray-800 mb-1.5">
                                    Tanggal Pemeriksaan
                                </label>
                                <div className="relative flex items-center">
                                    <input
                                        type="date"
                                        value={inputTanggal}
                                        onChange={(e) => setInputTanggal(e.target.value)}
                                        onClick={(e) => !editingId && !isPatientLocked && e.target.showPicker?.()}
                                        disabled={Boolean(editingId) || isPatientLocked}
                                        readOnly={Boolean(editingId) || isPatientLocked}
                                        className={`w-full pl-4 pr-10 py-2.5 rounded-xl border text-xs sm:text-sm transition-all ${editingId || isPatientLocked
                                            ? 'border-gray-200 bg-gray-50 text-gray-500 cursor-not-allowed pointer-events-none'
                                            : 'border-gray-300 text-gray-800 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none cursor-pointer'
                                            }`}
                                    />
                                    <div
                                        className={`absolute right-3.5 pointer-events-none ${editingId || isPatientLocked ? 'text-gray-300' : 'text-gray-500'}`}
                                    >
                                        <CalendarOutlineIcon className="w-4 h-4" />
                                    </div>
                                </div>
                            </div>

                            {/* Dokter Pemeriksa */}
                            <div>
                                <label className="block text-xs sm:text-sm font-medium text-gray-800 mb-1.5">
                                    Dokter Pemeriksa
                                </label>
                                <div className="relative flex items-center">
                                    <select
                                        value={inputDokter}
                                        onChange={(e) => setInputDokter(e.target.value)}
                                        disabled={Boolean(editingId) || isPatientLocked}
                                        className={`w-full px-4 py-2.5 rounded-xl border text-xs sm:text-sm appearance-none pr-10 transition-all ${editingId || isPatientLocked
                                            ? 'border-gray-200 bg-gray-50 text-gray-500 cursor-not-allowed'
                                            : 'border-gray-300 text-gray-800 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none cursor-pointer'
                                            }`}
                                    >
                                        <option value="" disabled>Pilih Dokter</option>
                                        {dokterOptions.map((doc, idx) => (
                                            <option key={idx} value={doc}>{doc}</option>
                                        ))}
                                    </select>
                                    <div className="absolute right-3.5 text-gray-400 pointer-events-none">
                                        <ChevronDownIcon className="w-4 h-4" />
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Baris 2: Regio (Gigi) */}
                        <div className="w-full sm:w-2/3 md:w-1/2 lg:w-1/3">
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="block text-xs sm:text-sm font-medium text-gray-800">
                                    Regio (Gigi)
                                </label>
                            </div>
                            <input
                                type="text"
                                value={inputRegio}
                                onChange={(e) => setInputRegio(e.target.value)}
                                placeholder="Contoh: 16, 21"
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-300 text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm text-gray-800 placeholder-gray-400 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none transition-all"
                            />
                            <p className="text-[11px] text-gray-500 mt-1 font-medium">
                                *Jika regio gigi lebih dari 1 yang diinput, pisahkan dengan tanda koma (contoh: 16, 21)
                            </p>
                        </div>

                        {/* Baris 3: Anamnesa (Diagnosa) & Tindakan Pelayanan */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                            <div>
                                <label className="block text-xs sm:text-sm font-medium text-gray-800 mb-1.5">
                                    Anamnesa (Diagnosa)
                                </label>
                                <textarea
                                    rows="3"
                                    value={inputAnamnesa}
                                    onChange={(e) => setInputAnamnesa(e.target.value)}
                                    placeholder="Diagnosa Utama"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-300 text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm text-gray-800 placeholder-gray-400 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none resize-none transition-all"
                                ></textarea>
                            </div>
                            <div>
                                <label className="block text-xs sm:text-sm font-medium text-gray-800 mb-1.5">
                                    Tindakan Pelayanan
                                </label>
                                <textarea
                                    rows="3"
                                    value={inputTindakan}
                                    onChange={(e) => setInputTindakan(e.target.value)}
                                    placeholder="Masukkan Detail Tindakan"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-300 text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm text-gray-800 placeholder-gray-400 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none resize-none transition-all"
                                ></textarea>
                            </div>
                        </div>

                        {/* Baris 4: PF (Resep) & Terapi (Prosedur) */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
                            <div>
                                <label className="block text-xs sm:text-sm font-medium text-gray-800 mb-1.5">
                                    PF (Resep)
                                </label>
                                <textarea
                                    rows="3"
                                    value={inputResep}
                                    onChange={(e) => setInputResep(e.target.value)}
                                    placeholder="Masukkan Resep Obat"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-300 text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm text-gray-800 placeholder-gray-400 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none resize-none transition-all"
                                ></textarea>
                            </div>
                            <div>
                                <label className="block text-xs sm:text-sm font-medium text-gray-800 mb-1.5">
                                    Terapi (Prosedur)
                                </label>
                                <textarea
                                    rows="3"
                                    value={inputTerapi}
                                    onChange={(e) => setInputTerapi(e.target.value)}
                                    placeholder="Masukkan Rencana Prosedur Terapi"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-300 text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm text-gray-800 placeholder-gray-400 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none resize-none transition-all"
                                ></textarea>
                            </div>
                        </div>

                        {/* Tombol Aksi Form EMR (Batal & Simpan) */}
                        <div className="pt-2 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3">
                            <button
                                type="button"
                                onClick={handleResetForm}
                                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#e62e2e] hover:bg-[#cf2525] active:scale-[0.99] text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer shadow-sm flex items-center justify-center"
                            >
                                Batal
                            </button>
                            <button
                                type="submit"
                                disabled={isSubmitting}
                                className="w-full sm:w-auto px-8 py-2.5 rounded-xl bg-[#49baff] hover:bg-[#38a9ee] active:scale-[0.99] text-white font-semibold text-xs sm:text-sm shadow-md shadow-[#49baff]/30 transition-all duration-200 cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                                {isSubmitting && <SpinnerIcon className="w-4 h-4 animate-spin" />}
                                <span>{isSubmitting ? 'Menyimpan...' : (editingId ? 'Simpan Perubahan' : 'Simpan EMR +')}</span>
                            </button>
                        </div>
                    </form>
                </div>
            </div>

            {/* Banner Error jika API gagal */}
            {apiError && (
                <div className="p-3.5 sm:p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-2.5">
                        <ErrorIcon className="w-5 h-5 text-red-500 shrink-0" />
                        <span>{apiError}</span>
                    </div>
                    <button
                        type="button"
                        onClick={fetchEmr}
                        className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-medium text-xs hover:bg-red-700 transition-colors cursor-pointer self-start sm:self-auto shrink-0"
                    >
                        Coba Lagi
                    </button>
                </div>
            )}

            {/* ====================================================
                2. BAGIAN BAWAH: RIWAYAT REKAM MEDIS (EMR)
               ==================================================== */}
            <div ref={tableSectionRef} className="scroll-mt-18 sm:scroll-mt-20 lg:scroll-mt-4 flex flex-col gap-4">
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

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
                    <div>
                        <h2 className="text-base sm:text-lg font-semibold text-slate-800 tracking-tight">
                            Riwayat Rekam Medis (EMR)
                        </h2>
                        <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                            Rekapitulasi seluruh rekam medis pasien klinik secara terpusat.
                        </p>
                    </div>

                    {/* Tombol Unduh Excel */}
                    <button
                        type="button"
                        onClick={handleExportExcel}
                        disabled={filteredEmrList.length === 0}
                        className={`w-full sm:w-auto px-4 py-2.5 rounded-xl font-semibold text-xs sm:text-sm transition-all duration-200 cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm ${filteredEmrList.length === 0
                            ? 'bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed opacity-60'
                            : 'bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white shadow-emerald-600/25'
                            }`}
                        title={
                            filteredEmrList.length === 0
                                ? 'Tidak ada data rekam medis untuk diunduh'
                                : 'Unduh data rekam medis ke file Excel (.xlsx)'
                        }
                    >
                        <ExcelIcon className="w-4 h-4 shrink-0" />
                        <span>Unduh Excel</span>
                    </button>
                </div>

                {/* Tabel & Filter Riwayat EMR (Card Mandiri di HP, Card Pembungkus di Tablet/Desktop) */}
                <div className="md:bg-white md:rounded-2xl md:p-6 lg:p-7 md:shadow-sm md:border md:border-slate-100 flex flex-col gap-4 sm:gap-5">
                    {/* Filter Bar Responsif untuk HP, Tablet, dan Desktop */}
                    <div className="bg-white rounded-2xl p-4 shadow-sm border border-slate-100 md:bg-transparent md:rounded-none md:p-0 md:shadow-none md:border-0 flex flex-col xl:flex-row items-stretch xl:items-center justify-between gap-3">
                        {/* Input Search */}
                        <div className="relative w-full xl:w-72 flex items-center shrink-0">
                            <div className="absolute left-3.5 text-gray-400 pointer-events-none">
                                <SearchIcon className="w-4 h-4" />
                            </div>
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => applyFilter(setSearchQuery, e.target.value)}
                                placeholder="Cari data rekam medis"
                                className="w-full pl-9 pr-3 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm placeholder:text-xs sm:placeholder:text-sm text-gray-800 placeholder-gray-400 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-2 focus:ring-[#49baff]/20 focus:outline-none transition-all"
                            />
                        </div>

                        {/* Filter Rentang Tanggal & Dropdown */}
                        <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full xl:w-auto xl:justify-end">
                            {/* Rentang Tanggal */}
                            <div className="grid grid-cols-1 min-[420px]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 sm:flex sm:items-center sm:gap-2">
                                <div className="relative flex items-center min-w-0 sm:w-36">
                                    <input
                                        type="date"
                                        value={startDate}
                                        onChange={(e) => applyFilter(setStartDate, e.target.value)}
                                        onClick={(e) => e.target.showPicker?.()}
                                        aria-label="Tanggal mulai"
                                        className="w-full pl-2.5 sm:pl-3 pr-8 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-700 bg-white hover:border-gray-400 focus:border-[#49baff] focus:outline-none cursor-pointer"
                                    />
                                    <div className="absolute right-2.5 text-gray-400 pointer-events-none">
                                        <CalendarOutlineIcon className="w-4 h-4" />
                                    </div>
                                </div>

                                <span className="hidden min-[420px]:inline text-gray-400 text-xs text-center">-</span>

                                <div className="relative flex items-center min-w-0 sm:w-36">
                                    <input
                                        type="date"
                                        value={endDate}
                                        onChange={(e) => applyFilter(setEndDate, e.target.value)}
                                        onClick={(e) => e.target.showPicker?.()}
                                        aria-label="Tanggal selesai"
                                        className="w-full pl-2.5 sm:pl-3 pr-8 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-700 bg-white hover:border-gray-400 focus:border-[#49baff] focus:outline-none cursor-pointer"
                                    />
                                    <div className="absolute right-2.5 text-gray-400 pointer-events-none">
                                        <CalendarOutlineIcon className="w-4 h-4" />
                                    </div>
                                </div>
                            </div>

                            {/* Dropdown Pasien, Dokter & Reset */}
                            <div className="grid grid-cols-1 min-[380px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:flex items-center gap-2">
                                {/* Dropdown Filter Pasien (Bisa Search / Ketik Nama) */}
                                <div ref={pasienFilterRef} className="relative min-w-0 sm:w-44 md:w-48">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsPasienFilterOpen((prev) => !prev)
                                            setPasienFilterSearch('')
                                        }}
                                        className={`w-full px-3 py-2 rounded-xl border text-xs sm:text-sm flex items-center justify-between gap-1.5 transition-all cursor-pointer ${selectedPasienFilter !== 'Semua Pasien'
                                            ? 'bg-blue-50/70 border-[#49baff] text-[#1e88e5] font-semibold'
                                            : 'bg-white border-gray-300 text-gray-700 hover:border-gray-400'
                                            }`}
                                        title={selectedPasienFilter}
                                    >
                                        <span className="truncate">
                                            {selectedPasienFilter === 'Semua Pasien' ? 'Semua Pasien' : selectedPasienFilter}
                                        </span>
                                        <div className="flex items-center gap-1 shrink-0">
                                            {selectedPasienFilter !== 'Semua Pasien' && (
                                                <span
                                                    role="button"
                                                    tabIndex={0}
                                                    onClick={(e) => {
                                                        e.stopPropagation()
                                                        applyFilter(setSelectedPasienFilter, 'Semua Pasien')
                                                    }}
                                                    title="Hapus filter pasien"
                                                    className="p-0.5 rounded-full hover:bg-blue-200/60 text-blue-600 cursor-pointer"
                                                >
                                                    <ClearIcon className="w-3 h-3" />
                                                </span>
                                            )}
                                            <ChevronDownIcon
                                                className={`w-3.5 h-3.5 text-gray-400 transition-transform duration-200 ${isPasienFilterOpen ? 'rotate-180' : ''
                                                    }`}
                                            />
                                        </div>
                                    </button>

                                    {/* Dropdown Menu Filter Pasien */}
                                    {isPasienFilterOpen && (
                                        <div className="absolute left-0 mt-1.5 w-64 max-w-[calc(100vw-3rem)] bg-white rounded-xl shadow-xl border border-gray-200 z-50 overflow-hidden text-xs sm:text-sm animate-fadeIn">
                                            {/* Input Pencarian Pasien */}
                                            <div className="p-2 border-b border-gray-100 bg-gray-50/60">
                                                <div className="relative flex items-center">
                                                    <div className="absolute left-2.5 text-gray-400 pointer-events-none">
                                                        <SearchIcon className="w-3.5 h-3.5" />
                                                    </div>
                                                    <input
                                                        ref={filterSearchInputRef}
                                                        type="text"
                                                        value={pasienFilterSearch}
                                                        onChange={(e) => setPasienFilterSearch(e.target.value)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Escape') {
                                                                setIsPasienFilterOpen(false)
                                                            } else if (e.key === 'Enter') {
                                                                if (filteredPasienFilter.length > 0) {
                                                                    applyFilter(setSelectedPasienFilter, filteredPasienFilter[0].nama)
                                                                    setIsPasienFilterOpen(false)
                                                                    setPasienFilterSearch('')
                                                                }
                                                            }
                                                        }}
                                                        placeholder="Cari / ketik nama pasien..."
                                                        className="w-full pl-8 pr-7 py-1.5 rounded-lg border border-gray-300 text-xs text-gray-800 placeholder-gray-400 bg-white hover:border-gray-400 focus:border-[#49baff] focus:ring-1 focus:ring-[#49baff]/30 focus:outline-none"
                                                    />
                                                    {pasienFilterSearch && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setPasienFilterSearch('')}
                                                            title="Hapus kata kunci"
                                                            className="absolute right-2 text-gray-400 hover:text-gray-600 cursor-pointer"
                                                        >
                                                            <ClearIcon className="w-3 h-3" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>

                                            {/* List Pilihan Pasien */}
                                            <div className="max-h-56 overflow-y-auto divide-y divide-gray-50">
                                                {!pasienFilterSearch.trim() && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            applyFilter(setSelectedPasienFilter, 'Semua Pasien')
                                                            setIsPasienFilterOpen(false)
                                                        }}
                                                        className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between transition-colors cursor-pointer ${selectedPasienFilter === 'Semua Pasien'
                                                            ? 'bg-blue-50 text-[#1e88e5] font-semibold'
                                                            : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'
                                                            }`}
                                                    >
                                                        <span>Semua Pasien</span>
                                                        {selectedPasienFilter === 'Semua Pasien' && (
                                                            <CheckIcon className="w-3.5 h-3.5 text-[#1e88e5]" />
                                                        )}
                                                    </button>
                                                )}

                                                {filteredPasienFilter.length > 0 ? (
                                                    filteredPasienFilter.map((p, idx) => {
                                                        const isSelected =
                                                            selectedPasienFilter.trim().toLowerCase() === p.nama.trim().toLowerCase()
                                                        return (
                                                            <button
                                                                key={idx}
                                                                type="button"
                                                                onClick={() => {
                                                                    applyFilter(setSelectedPasienFilter, p.nama)
                                                                    setIsPasienFilterOpen(false)
                                                                    setPasienFilterSearch('')
                                                                }}
                                                                className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between transition-colors cursor-pointer ${isSelected
                                                                    ? 'bg-blue-50 text-[#1e88e5] font-semibold'
                                                                    : 'text-gray-700 hover:bg-gray-50 hover:text-gray-900'
                                                                    }`}
                                                            >
                                                                <span className="truncate">{p.nama}</span>
                                                                {isSelected && (
                                                                    <CheckIcon className="w-3.5 h-3.5 text-[#1e88e5] shrink-0" />
                                                                )}
                                                            </button>
                                                        )
                                                    })
                                                ) : (
                                                    <div className="px-3 py-4 text-center text-xs text-gray-400">
                                                        Tidak ada pasien yang cocok dengan "{pasienFilterSearch}".
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Dropdown Semua Dokter */}
                                <div className="relative flex items-center min-w-0 sm:w-40">
                                    <select
                                        value={selectedDokterFilter}
                                        onChange={(e) => applyFilter(setSelectedDokterFilter, e.target.value)}
                                        className="w-full pl-3 pr-7 py-2 rounded-xl border border-gray-300 text-xs sm:text-sm text-gray-700 bg-white hover:border-gray-400 focus:border-[#49baff] focus:outline-none appearance-none cursor-pointer truncate"
                                    >
                                        <option value="Semua Dokter">Semua Dokter</option>
                                        {dokterOptions.map((d, idx) => (
                                            <option key={idx} value={d}>{d}</option>
                                        ))}
                                    </select>
                                    <div className="absolute right-2.5 text-gray-400 pointer-events-none">
                                        <ChevronDownIcon className="w-3.5 h-3.5" />
                                    </div>
                                </div>

                                {/* Tombol Reset Filter */}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setStartDate('')
                                        setEndDate('')
                                        setSelectedPasienFilter('Semua Pasien')
                                        setSelectedDokterFilter('Semua Dokter')
                                        setSearchQuery('')
                                        setPasienFilterSearch('')
                                        setIsPasienFilterOpen(false)
                                        setCurrentPage(1)
                                    }}
                                    title="Reset semua filter"
                                    aria-label="Reset semua filter"
                                    className="flex items-center justify-center p-2.5 sm:p-2 rounded-xl border border-gray-300 bg-white text-gray-500 hover:border-gray-400 hover:text-gray-700 active:scale-95 transition-all cursor-pointer shrink-0"
                                >
                                    <FilterResetIcon className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Status Loading */}
                    {isLoading && (
                        <div className="bg-white rounded-2xl md:bg-transparent md:rounded-none md:shadow-none md:border-0 shadow-sm border border-slate-100 flex flex-col items-center justify-center py-16 gap-3">
                            <SpinnerIcon className="w-8 h-8 text-[#49baff] animate-spin" />
                            <span className="text-xs sm:text-sm text-gray-500">Memuat riwayat rekam medis pasien...</span>
                        </div>
                    )}

                    {/* Tampilan Card Rekam Medis Mandiri khusus HP (< 768px) */}
                    {!isLoading && (
                        <div className="md:hidden space-y-3">
                            {filteredEmrList.length > 0 ? (
                                paginatedEmrList.map((item) => {
                                    const isSelected = editingId === item.id

                                    return (
                                        <div
                                            key={item.id}
                                            className={`rounded-2xl border p-4 shadow-sm space-y-3 transition-colors ${isSelected
                                                ? 'bg-blue-50/80 border-[#49baff]'
                                                : 'bg-white border-slate-100'
                                                }`}
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <div className="min-w-0">
                                                    <h3 className="text-sm font-semibold text-slate-800 leading-snug">
                                                        {item.namaPasien}
                                                    </h3>
                                                    <p className="text-[11px] text-gray-500 mt-0.5">
                                                        {toDisplayDate(item.tanggalPemeriksaan || item.tanggal_pemeriksaan || item.tanggal || item.tanggalIso)} &bull; {item.dokter}
                                                    </p>
                                                </div>
                                                <span className="inline-block px-2.5 py-0.5 text-[11px] font-semibold rounded-full bg-sky-50 text-[#0584bc] border border-sky-200 shrink-0">
                                                    Gigi {item.regio || '-'}
                                                </span>
                                            </div>

                                            <div className="grid grid-cols-1 gap-2 pt-2 border-t border-gray-200/70 text-xs">
                                                <div>
                                                    <span className="block text-[10.5px] text-gray-400 font-medium">Anamnesa (Diagnosa)</span>
                                                    <p className="text-slate-700 leading-relaxed break-words">{item.anamnesa || '-'}</p>
                                                </div>
                                                <div>
                                                    <span className="block text-[10.5px] text-gray-400 font-medium">Tindakan Pelayanan</span>
                                                    <p className="text-slate-700 leading-relaxed break-words">{item.tindakan || '-'}</p>
                                                </div>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <div>
                                                        <span className="block text-[10.5px] text-gray-400 font-medium">PF (Resep)</span>
                                                        <p className="text-slate-700 leading-relaxed break-words">{item.resep || '-'}</p>
                                                    </div>
                                                    <div>
                                                        <span className="block text-[10.5px] text-gray-400 font-medium">Terapi (Prosedur)</span>
                                                        <p className="text-slate-700 leading-relaxed break-words">{item.terapi || '-'}</p>
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-200/70">
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation()
                                                        handleSelectRowToUpdate(item)
                                                    }}
                                                    className="flex-1 h-9 px-3.5 rounded-lg bg-[#adc91f] hover:bg-[#98c51a] active:scale-95 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                                                    aria-label="Edit Rekam Medis"
                                                >
                                                    <EditIcon className="w-3.5 h-3.5" />
                                                    <span>Edit</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation()
                                                        handleDeleteEmr(item.id, item.namaPasien)
                                                    }}
                                                    className="flex-1 h-9 px-3.5 rounded-lg bg-[#e62e2e] hover:bg-[#cf2525] active:scale-95 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                                                    aria-label="Hapus Rekam Medis"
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
                                    {emrList.length === 0 ? (
                                        <EmptyState
                                            icon={EMRIcon}
                                            title="Belum ada data rekam medis"
                                            description="Silakan masukkan data rekam medis pasien melalui formulir di atas."
                                        />
                                    ) : (
                                        <EmptyState
                                            icon={SearchIcon}
                                            title="Data tidak ditemukan"
                                            description="Tidak ada rekam medis yang sesuai dengan kriteria filter atau pencarian."
                                        />
                                    )}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Tabel Riwayat EMR untuk Tablet & Desktop (>= 768px) */}
                    {!isLoading && (
                        <div className="hidden md:block rounded-xl border border-gray-200 overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left border-collapse">
                                    <thead>
                                        <tr className="border-b border-gray-200 text-xs sm:text-sm font-semibold text-slate-800 bg-white">
                                            <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 whitespace-nowrap">Nama Pasien</th>
                                            <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 whitespace-nowrap text-center">Tanggal Pemeriksaan</th>
                                            <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 whitespace-nowrap text-center">Regio</th>
                                            <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 min-w-[150px] lg:min-w-[180px]">Anamnesa (Diagnosa)</th>
                                            <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 min-w-[150px] lg:min-w-[180px]">Tindakan Pelayanan</th>
                                            <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 min-w-[140px] lg:min-w-[160px]">PF (Resep)</th>
                                            <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 min-w-[140px] lg:min-w-[160px]">Terapi (Prosedur)</th>
                                            <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 whitespace-nowrap">Dokter</th>
                                            <th className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 whitespace-nowrap text-center">Aksi</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100 text-xs sm:text-sm font-medium text-slate-700">
                                        {filteredEmrList.length > 0 ? (
                                            paginatedEmrList.map((item) => {
                                                const isSelected = editingId === item.id

                                                return (
                                                    <tr
                                                        key={item.id}
                                                        className={`transition-colors ${isSelected
                                                            ? 'bg-blue-50/80 text-blue-900 font-semibold'
                                                            : 'hover:bg-gray-50/80'
                                                            }`}
                                                    >
                                                        <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-slate-800 whitespace-nowrap">
                                                            {item.namaPasien}
                                                        </td>
                                                        <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center whitespace-nowrap text-slate-800">
                                                            {toDisplayDate(item.tanggalPemeriksaan || item.tanggal_pemeriksaan || item.tanggal || item.tanggalIso)}
                                                        </td>
                                                        <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center whitespace-nowrap text-slate-800">
                                                            {item.regio}
                                                        </td>
                                                        <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-slate-700">
                                                            {item.anamnesa}
                                                        </td>
                                                        <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-slate-700">
                                                            {item.tindakan}
                                                        </td>
                                                        <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-slate-700">
                                                            {item.resep}
                                                        </td>
                                                        <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-slate-700">
                                                            {item.terapi}
                                                        </td>
                                                        <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-slate-800 whitespace-nowrap font-normal">
                                                            {item.dokter}
                                                        </td>
                                                        {/* Kolom 9: Aksi (Edit & Hapus) */}
                                                        <td className="px-3 lg:px-4 xl:px-5 py-3 lg:py-3.5 text-center whitespace-nowrap">
                                                            <div className="flex items-center justify-center gap-2">
                                                                {/* Tombol Edit */}
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation()
                                                                        handleSelectRowToUpdate(item)
                                                                    }}
                                                                    className="w-8 h-8 rounded-lg bg-[#adc91f] hover:bg-[#98c51a] active:scale-95 text-white flex items-center justify-center shadow-xs transition-all cursor-pointer"
                                                                    title="Edit Rekam Medis"
                                                                    aria-label="Edit Rekam Medis"
                                                                >
                                                                    <EditIcon className="w-4 h-4" />
                                                                </button>

                                                                {/* Tombol Hapus */}
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation()
                                                                        handleDeleteEmr(item.id, item.namaPasien)
                                                                    }}
                                                                    className="w-8 h-8 rounded-lg bg-[#e62e2e] hover:bg-[#cf2525] active:scale-95 text-white flex items-center justify-center shadow-xs transition-all cursor-pointer"
                                                                    title="Hapus Rekam Medis"
                                                                    aria-label="Hapus Rekam Medis"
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
                                                <td colSpan="9" className="px-4 py-12 text-center">
                                                    {emrList.length === 0 ? (
                                                        <EmptyState
                                                            icon={EMRIcon}
                                                            title="Belum ada data rekam medis"
                                                            description="Silakan masukkan data rekam medis pasien melalui formulir di atas."
                                                        />
                                                    ) : (
                                                        <EmptyState
                                                            icon={SearchIcon}
                                                            title="Data tidak ditemukan"
                                                            description="Tidak ada rekam medis yang sesuai dengan kriteria filter atau pencarian."
                                                        />
                                                    )}
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* Pagination jika data lebih dari itemsPerPage */}
                    {filteredEmrList.length > 0 && (
                        <Pagination
                            currentPage={currentPage}
                            totalItems={filteredEmrList.length}
                            itemsPerPage={itemsPerPage}
                            onPageChange={setCurrentPage}
                        />
                    )}
                </div>
            </div>

            {/* Modal Konfirmasi Hapus Rekam Medis */}
            <ConfirmModal
                isOpen={deleteConfirm.isOpen}
                type="danger"
                title="Konfirmasi Hapus Rekam Medis"
                message={`Apakah Anda yakin ingin menghapus catatan rekam medis pasien "${deleteConfirm.nama}"? Tindakan ini tidak dapat dibatalkan.`}
                confirmText="Ya, Hapus"
                cancelText="Batal"
                onClose={() => setDeleteConfirm({ isOpen: false, id: null, nama: '' })}
                onConfirm={handleConfirmDeleteEmr}
            />

            {/* Modal Konfirmasi Simpan / Perbarui Rekam Medis */}
            <ConfirmModal
                isOpen={submitConfirm.isOpen}
                type="info"
                title={submitConfirm.isEdit ? 'Konfirmasi Perbarui Rekam Medis' : 'Konfirmasi Simpan Rekam Medis'}
                message={
                    submitConfirm.isEdit
                        ? 'Apakah Anda yakin ingin memperbarui data rekam medis ini? Pastikan semua informasi sudah benar sebelum menyimpan.'
                        : 'Apakah Anda yakin ingin menyimpan data rekam medis baru ini? Pastikan semua informasi sudah benar sebelum menyimpan.'
                }
                confirmText={submitConfirm.isEdit ? 'Ya, Perbarui' : 'Ya, Simpan'}
                cancelText="Batal"
                onClose={() => setSubmitConfirm({ isOpen: false, isEdit: false })}
                onConfirm={() => {
                    setSubmitConfirm({ isOpen: false, isEdit: false })
                    if (pendingPayload) {
                        handleSaveEmr(pendingPayload)
                        setPendingPayload(null)
                    }
                }}
            />
        </DashboardLayout>
    )
}
