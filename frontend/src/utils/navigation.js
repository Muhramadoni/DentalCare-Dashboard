import {
    DashboardIcon,
    ReservationIcon,
    DoctorIcon,
    EMRIcon,
} from '../components/icon'

/**
 * Konfigurasi menu navigasi utama (digunakan ulang di Sidebar & Bottom Nav Mobile).
 */
export const NAV_MENU_ITEMS = [
    {
        id: 'ringkasan',
        label: 'Ringkasan Utama',
        shortLabel: 'Ringkasan',
        icon: DashboardIcon,
    },
    {
        id: 'reservasi',
        label: 'Kelola Reservasi',
        shortLabel: 'Reservasi',
        icon: ReservationIcon,
    },
    {
        id: 'dokter',
        label: 'Kelola Dokter',
        shortLabel: 'Dokter',
        icon: DoctorIcon,
    },
    {
        id: 'emr',
        label: 'EMR',
        shortLabel: 'EMR',
        icon: EMRIcon,
    },
]
