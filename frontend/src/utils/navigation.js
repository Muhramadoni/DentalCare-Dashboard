import {
    DashboardIcon,
    ReservationIcon,
    DoctorIcon,
    EMRIcon,
} from '../components/icon'

/**
 * Konfigurasi menu navigasi utama pada Sidebar.
 */
export const NAV_MENU_ITEMS = [
    {
        id: 'ringkasan',
        label: 'Ringkasan Utama',
        icon: DashboardIcon,
    },
    {
        id: 'reservasi',
        label: 'Kelola Reservasi',
        icon: ReservationIcon,
    },
    {
        id: 'dokter',
        label: 'Kelola Dokter',
        icon: DoctorIcon,
    },
    {
        id: 'emr',
        label: 'EMR',
        icon: EMRIcon,
    },
]
