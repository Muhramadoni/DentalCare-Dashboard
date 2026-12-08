import { useState } from 'react'
import Sidebar from './sidebar'
import PageHeader from './PageHeader'
import { CalendarOutlineIcon } from './icon'

/**
 * Shell layout responsif terpadu untuk seluruh halaman dashboard.
 * - Desktop (>= 1024px): Sidebar tetap di kiri + PageHeader lengkap.
 * - HP & Tablet (< 1024px): Navbar mobile ringkas (logo di kiri, hamburger di kanan)
 *   + drawer sidebar slide-over berisi menu navigasi & akun Admin.
 */
export default function DashboardLayout({
    activeTab,
    onTabChange,
    onLogout,
    title,
    subtitle,
    actions,
    mainRef,
    mainClassName = 'gap-4 sm:gap-6',
    children,
}) {
    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

    const todayLabel = new Date().toLocaleDateString('id-ID', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    })

    return (
        <div className="flex min-h-[100dvh] lg:h-[100dvh] w-full bg-[#f9f8ff] font-['Poppins'] select-none lg:overflow-hidden">
            {/* Sidebar Desktop & Drawer HP/Tablet (dengan Akun Admin di dalam Drawer) */}
            <Sidebar
                activeTab={activeTab}
                onTabChange={onTabChange}
                isMobileOpen={isMobileMenuOpen}
                onMobileClose={() => setIsMobileMenuOpen(false)}
                onLogout={onLogout}
            />

            <div className="flex-1 min-w-0 flex flex-col lg:h-[100dvh]">
                <PageHeader
                    title={title}
                    subtitle={subtitle}
                    actions={actions}
                    onLogout={onLogout}
                    onMenuOpen={() => setIsMobileMenuOpen(true)}
                    onLogoClick={() => {
                        setIsMobileMenuOpen(false)
                        if (onTabChange) onTabChange('ringkasan')
                    }}
                />

                {/* Area Konten Utama (Offset atas pada HP/Tablet agar tidak tertutup navbar fixed) */}
                <main
                    ref={mainRef}
                    className={`flex-1 min-w-0 lg:overflow-y-auto pt-[calc(4.5rem+env(safe-area-inset-top)+0.75rem)] sm:pt-[calc(5rem+env(safe-area-inset-top)+1rem)] lg:pt-7 xl:pt-10 px-3.5 sm:px-6 lg:px-8 xl:px-10 pb-5 sm:pb-8 flex flex-col ${mainClassName}`}
                >
                    {/* Judul Halaman & Tanggal khusus HP/Tablet (< 1024px) */}
                    <div className="lg:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-4 pb-0.5">
                        <div className="min-w-0">
                            <h1 className="text-[clamp(1.0625rem,3.5vw,1.375rem)] font-semibold text-slate-800 tracking-tight leading-snug">
                                {title}
                            </h1>
                            {subtitle ? (
                                <p className="text-xs sm:text-[13px] text-gray-500 mt-1 font-normal leading-relaxed">
                                    {subtitle}
                                </p>
                            ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
                            <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-slate-500 bg-white border border-slate-200/70 rounded-xl px-2.5 sm:px-3 py-1.5 shadow-2xs">
                                <CalendarOutlineIcon className="w-3.5 h-3.5 text-[#49baff] shrink-0" />
                                <span className="whitespace-nowrap capitalize">{todayLabel}</span>
                            </div>
                            {actions}
                        </div>
                    </div>

                    {children}
                </main>
            </div>
        </div>
    )
}
