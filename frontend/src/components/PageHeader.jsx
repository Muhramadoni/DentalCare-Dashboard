import { useState, useRef, useEffect } from 'react'
import logoImg from '../assets/image/logo-indentalcare.png'
import { ChevronDownIcon, LogoutIcon, CalendarOutlineIcon, MenuIcon } from './icon'
import ConfirmModal from './ConfirmModal'

export default function PageHeader({ title, subtitle, actions, onLogout, onMenuOpen, onLogoClick }) {
    const [isDropdownOpen, setIsDropdownOpen] = useState(false)
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)
    const dropdownRef = useRef(null)

    const todayLabel = new Date().toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    })

    const adminEmail =
        (typeof window !== 'undefined' && sessionStorage.getItem('user_email')) ||
        'admindental@gmail.com'

    useEffect(() => {
        if (!isDropdownOpen) return
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsDropdownOpen(false)
            }
        }
        document.addEventListener('mousedown', handleClickOutside)
        return () => {
            document.removeEventListener('mousedown', handleClickOutside)
        }
    }, [isDropdownOpen])

    const handleConfirmLogout = () => {
        setShowLogoutConfirm(false)
        if (onLogout) {
            onLogout()
        } else {
            window.location.reload()
        }
    }

    return (
        <>
            {/* Navbar Fixed Khusus HP & Tablet (< 1024px): Logo + Brand di Kiri, Hamburger di Kanan */}
            <header className="lg:hidden fixed top-0 inset-x-0 z-30 bg-[#001e2f] text-white px-4 sm:px-6 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3.5 sm:pt-[max(1rem,env(safe-area-inset-top))] sm:pb-4 shadow-md">
                <div className="flex items-center justify-between gap-3">
                    <button
                        type="button"
                        onClick={onLogoClick}
                        className="flex items-center gap-2.5 sm:gap-3 min-w-0 text-left cursor-pointer hover:opacity-90 active:scale-[0.98] transition-all rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#49baff]/60"
                        aria-label="Kembali ke halaman dashboard"
                        title="Kembali ke Dashboard"
                    >
                        <img
                            src={logoImg}
                            alt="Logo IN Dental Care"
                            loading="lazy"
                            decoding="async"
                            className="w-9 h-9 sm:w-10 sm:h-10 object-contain shrink-0"
                        />
                        <div className="flex flex-col justify-center min-w-0">
                            <span className="text-[15px] sm:text-base font-semibold tracking-wide leading-tight truncate">
                                <span className="text-[#0584bc]">IN DENTAL </span>
                                <span className="text-[#adc91f]">CARE</span>
                            </span>
                            <span className="text-[10px] sm:text-[11px] font-medium text-[#49baff] tracking-wider uppercase leading-tight truncate">
                                Care For Every Smile
                            </span>
                        </div>
                    </button>

                    {onMenuOpen && (
                        <button
                            type="button"
                            onClick={onMenuOpen}
                            className="w-11 h-11 -mr-1.5 rounded-xl text-white hover:bg-white/10 active:scale-95 transition-all cursor-pointer shrink-0 flex items-center justify-center"
                            aria-label="Buka menu navigasi"
                            title="Menu"
                        >
                            <MenuIcon className="w-7 h-7" />
                        </button>
                    )}
                </div>
            </header>

            {/* Header Dashboard Lengkap Khusus Desktop (>= 1024px) */}
            <header className="hidden lg:flex shrink-0 bg-white border-b border-slate-200/80 px-8 xl:px-10 py-4 xl:py-5 items-center justify-between gap-3 z-20">
                <div className="min-w-0">
                    <h1 className="text-xl font-semibold text-slate-800 tracking-tight">
                        {title}
                    </h1>
                    {subtitle ? (
                        <p className="text-sm text-gray-500 mt-0.5 font-normal leading-snug">
                            {subtitle}
                        </p>
                    ) : null}
                </div>

                <div className="flex items-center gap-3 shrink-0">
                    {/* Badge Tanggal Hari Ini */}
                    <div className="flex items-center gap-2 text-xs text-slate-500 bg-[#f9f8ff] border border-slate-100 rounded-xl px-3 py-2">
                        <CalendarOutlineIcon className="w-4 h-4 text-[#49baff] shrink-0" />
                        <span className="whitespace-nowrap capitalize">{todayLabel}</span>
                    </div>

                    {/* Action Tambahan (jika ada) */}
                    {actions}

                    {/* Profil Akun Admin dengan Dropdown Logout */}
                    <div className="relative" ref={dropdownRef}>
                        <button
                            type="button"
                            onClick={() => setIsDropdownOpen((prev) => !prev)}
                            className="flex items-center gap-2 py-1 px-1.5 rounded-xl hover:bg-slate-100/70 transition-colors cursor-pointer select-none"
                            aria-expanded={isDropdownOpen}
                            title="Informasi Akun Admin"
                        >
                            <span className="text-sm font-semibold text-slate-800 tracking-tight">
                                Admin
                            </span>

                            <div className="w-8 h-8 rounded-full bg-[#49baff] text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-2xs">
                                A
                            </div>

                            <ChevronDownIcon
                                className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-200 ${
                                    isDropdownOpen ? 'rotate-180' : ''
                                }`}
                            />
                        </button>

                        {isDropdownOpen && (
                            <div className="absolute right-0 top-full mt-2 w-48 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50 animate-fadeIn">
                                <div className="px-4 py-2 border-b border-slate-100">
                                    <p className="text-xs font-semibold text-slate-800">Admin</p>
                                    <p className="text-[11px] text-slate-400 truncate mt-0.5" title={adminEmail}>
                                        {adminEmail}
                                    </p>
                                </div>

                                <div className="pt-1">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsDropdownOpen(false)
                                            setShowLogoutConfirm(true)
                                        }}
                                        className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-red-600 hover:bg-red-50/80 font-medium transition-colors cursor-pointer text-left"
                                    >
                                        <LogoutIcon className="w-4 h-4 text-red-500 shrink-0" />
                                        <span>Logout</span>
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {/* Modal Dialog Konfirmasi Logout (Desktop) */}
            <ConfirmModal
                isOpen={showLogoutConfirm}
                type="logout"
                title="Konfirmasi Logout"
                message="Apakah Anda yakin ingin keluar dari sesi admin IN DENTAL CARE?"
                confirmText="Ya, Logout"
                cancelText="Batal"
                onClose={() => setShowLogoutConfirm(false)}
                onConfirm={handleConfirmLogout}
            />
        </>
    )
}
