import { useEffect, useState } from 'react'
import logoImg from '../assets/image/logo-indentalcare.png'
import { ClearIcon, LogoutIcon } from './icon'
import { NAV_MENU_ITEMS } from '../utils/navigation'
import { useLockBodyScroll } from '../utils/useLockBodyScroll'
import ConfirmModal from './ConfirmModal'

function SidebarContent({
    activeTab,
    onTabChange,
    showCloseButton = false,
    onClose,
    adminEmail,
    onRequestLogout,
}) {
    return (
        <div className="flex flex-col gap-5">
            {/* Bagian Atas: Logo, Branding & Menu Navigasi */}
            <div>
                <div className="flex items-center justify-between gap-2 px-1 sm:px-2 py-2.5 mb-4">
                    <button
                        type="button"
                        onClick={() => {
                            if (onTabChange) onTabChange('ringkasan')
                            if (onClose) onClose()
                        }}
                        className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer hover:opacity-90 active:scale-[0.98] transition-all rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#49baff]/60"
                        aria-label="Kembali ke halaman dashboard"
                        title="Kembali ke Dashboard"
                    >
                        <img
                            src={logoImg}
                            alt="Logo IN Dental Care"
                            loading="lazy"
                            decoding="async"
                            className="w-8 h-8 object-contain shrink-0"
                        />
                        <div className="flex flex-col justify-center gap-0.5 min-w-0">
                            <span className="text-[14px] sm:text-[15px] font-semibold tracking-wide leading-tight truncate">
                                <span className="text-[#0584bc]">IN DENTAL </span>
                                <span className="text-[#adc91f]">CARE</span>
                            </span>
                            <span className="text-[9px] sm:text-[9.5px] font-medium text-[#49baff] tracking-wider uppercase leading-tight truncate">
                                Care For Every Smile
                            </span>
                        </div>
                    </button>

                    {showCloseButton && (
                        <button
                            type="button"
                            onClick={onClose}
                            className="p-2 rounded-xl text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                            aria-label="Tutup menu navigasi"
                        >
                            <ClearIcon className="w-4 h-4" />
                        </button>
                    )}
                </div>

                {/* List Menu Navigasi */}
                <nav className="space-y-1.5">
                    {NAV_MENU_ITEMS.map((item) => {
                        const Icon = item.icon
                        const isActive = activeTab === item.id

                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                    if (onTabChange) onTabChange(item.id)
                                    if (onClose) onClose()
                                }}
                                className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs sm:text-sm transition-all duration-200 cursor-pointer ${
                                    isActive
                                        ? 'bg-[#0584bc] text-white font-semibold shadow-sm'
                                        : 'text-slate-300 font-medium hover:text-white hover:bg-white/5'
                                }`}
                            >
                                <Icon className="w-5 h-5 shrink-0" />
                                <span className="tracking-normal">{item.label}</span>
                            </button>
                        )
                    })}
                </nav>
            </div>

            {/* Info Akun Admin & Ikon Logout (Khusus Drawer HP & Tablet, tampil langsung di bawah menu) */}
            {onRequestLogout && (
                <div className="pt-4 border-t border-white/10">
                    <div className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-white/5 border border-white/10">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="w-9 h-9 rounded-full bg-[#49baff] text-white flex items-center justify-center font-bold text-xs sm:text-sm shrink-0 shadow-xs">
                                A
                            </div>
                            <div className="min-w-0 flex-1">
                                <p className="text-xs sm:text-sm font-semibold text-white leading-tight">Admin</p>
                                <p className="text-[11px] text-slate-400 truncate mt-0.5" title={adminEmail}>
                                    {adminEmail}
                                </p>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={onRequestLogout}
                            className="w-9 h-9 rounded-xl bg-red-500/15 text-red-300 hover:text-white hover:bg-red-500/30 active:scale-95 flex items-center justify-center transition-all cursor-pointer shrink-0"
                            title="Logout"
                            aria-label="Logout"
                        >
                            <LogoutIcon className="w-4.5 h-4.5" />
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}

export default function Sidebar({
    activeTab = 'ringkasan',
    onTabChange,
    isMobileOpen = false,
    onMobileClose,
    onLogout,
}) {
    const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)

    const adminEmail =
        (typeof window !== 'undefined' && sessionStorage.getItem('user_email')) ||
        'admindental@gmail.com'

    useLockBodyScroll(isMobileOpen)

    // Tutup drawer mobile/tablet dengan tombol Escape
    useEffect(() => {
        if (!isMobileOpen || !onMobileClose) return
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') onMobileClose()
        }
        window.addEventListener('keydown', handleKeyDown)
        return () => window.removeEventListener('keydown', handleKeyDown)
    }, [isMobileOpen, onMobileClose])

    const handleConfirmLogout = () => {
        setShowLogoutConfirm(false)
        if (onMobileClose) onMobileClose()
        if (onLogout) {
            onLogout()
        } else {
            window.location.reload()
        }
    }

    return (
        <>
            {/* Sidebar Permanen untuk Desktop (lg >= 1024px) */}
            <aside className="hidden lg:flex w-56 xl:w-[260px] h-[100dvh] bg-[#001e2f] text-white flex-col p-4 xl:p-5 select-none shrink-0 sticky top-0 overflow-y-auto z-30 font-['Poppins']">
                <SidebarContent activeTab={activeTab} onTabChange={onTabChange} />
            </aside>

            {/* Drawer Navigasi Slide-over dari Kanan untuk HP & Tablet (< 1024px) */}
            {isMobileOpen && (
                <div
                    className="fixed inset-0 z-50 lg:hidden flex justify-end overscroll-contain"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Menu navigasi utama"
                >
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs transition-opacity touch-none"
                        onClick={onMobileClose}
                    />

                    {/* Panel Drawer */}
                    <aside className="relative w-[min(17.5rem,82vw)] h-full bg-[#001e2f] text-white flex flex-col px-4 sm:px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] select-none overflow-y-auto overscroll-contain shadow-2xl z-10 font-['Poppins'] animate-fadeIn">
                        <SidebarContent
                            activeTab={activeTab}
                            onTabChange={onTabChange}
                            showCloseButton
                            onClose={onMobileClose}
                            adminEmail={adminEmail}
                            onRequestLogout={() => {
                                if (onMobileClose) onMobileClose()
                                setShowLogoutConfirm(true)
                            }}
                        />
                    </aside>
                </div>
            )}

            {/* Modal Konfirmasi Logout dari Sidebar Mobile/Tablet */}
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
