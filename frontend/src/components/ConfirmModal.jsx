import { ClearIcon, TrashIcon, LogoutIcon, ErrorIcon } from './icon'
import { useLockBodyScroll } from '../utils/useLockBodyScroll'

/**
 * Komponen Modal Dialog Konfirmasi & Alert Sistem
 * Bergaya konsisten dengan modal konfirmasi hapus data klinik.
 */
export default function ConfirmModal({
    isOpen,
    title = 'Konfirmasi',
    message = 'Apakah Anda yakin ingin melanjutkan tindakan ini?',
    confirmText = 'Ya, Lanjutkan',
    cancelText = 'Batal',
    type = 'danger', // 'danger' | 'logout' | 'primary' | 'warning'
    isAlert = false, // Jika true, berfungsi sebagai alert modal (1 tombol 'Mengerti' / Tutup)
    isLoading = false,
    onConfirm,
    onClose,
}) {
    useLockBodyScroll(isOpen)

    if (!isOpen) return null

    const isDanger = type === 'danger'
    const isLogout = type === 'logout'
    const isWarning = type === 'warning'

    const handleConfirm = () => {
        if (onConfirm) onConfirm()
        else if (onClose) onClose()
    }

    return (
        <div className="fixed top-0 inset-x-0 h-[100dvh] z-[60] flex items-center justify-center px-3.5 py-4 sm:px-6 sm:py-8 bg-slate-900/40 backdrop-blur-xs font-['Poppins'] animate-fadeIn overflow-y-auto overscroll-contain">
            <div className="bg-white rounded-2xl sm:rounded-3xl w-full max-w-md shadow-2xl border border-slate-100 relative my-auto max-h-[84dvh] sm:max-h-[86dvh] overflow-y-auto overscroll-contain">
                <div className="p-4 sm:p-7 flex flex-col">
                    {/* Header Icon & Close Button */}
                <div className="flex items-start justify-between">
                    <div
                        className={`w-10 h-10 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl flex items-center justify-center shadow-xs ${
                            isLogout || isDanger
                                ? 'bg-red-50 text-red-600 border border-red-200'
                                : isWarning
                                    ? 'bg-amber-50 text-amber-600 border border-amber-200'
                                    : 'bg-[#e6f7ff] text-[#49baff] border border-[#b8e5ff]'
                        }`}
                    >
                        {isLogout ? (
                            <LogoutIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                        ) : isWarning ? (
                            <ErrorIcon className="w-5 h-5 sm:w-6 sm:h-6 text-amber-600" />
                        ) : isDanger ? (
                            isAlert ? (
                                <ErrorIcon className="w-5 h-5 sm:w-6 sm:h-6 text-red-600" />
                            ) : (
                                <TrashIcon className="w-5 h-5 sm:w-6 sm:h-6 text-red-600" />
                            )
                        ) : (
                            <ErrorIcon className="w-5 h-5 sm:w-6 sm:h-6" />
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isLoading}
                        className="text-gray-400 hover:text-gray-600 p-1 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
                        aria-label="Tutup modal"
                    >
                        <ClearIcon className="w-4 h-4" />
                    </button>
                </div>

                {/* Content */}
                <div className="mt-4">
                    <h3 className="text-base sm:text-lg font-semibold text-slate-800 tracking-tight">
                        {title}
                    </h3>
                    <p className="text-xs sm:text-sm text-gray-600 mt-2 leading-relaxed">
                        {message}
                    </p>
                </div>

                {/* Actions */}
                <div className="mt-6 pt-4 border-t border-gray-100 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 sm:gap-3">
                    {!isAlert && (
                        <button
                            type="button"
                            onClick={onClose}
                            disabled={isLoading}
                            className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 active:scale-[0.99] text-gray-700 text-xs sm:text-sm font-semibold transition-all cursor-pointer flex items-center justify-center"
                        >
                            {cancelText}
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleConfirm}
                        disabled={isLoading}
                        className={`w-full sm:w-auto px-6 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold transition-all cursor-pointer shadow-md flex items-center justify-center gap-2 ${
                            isLogout || isDanger
                                ? 'bg-[#e31e1e] hover:bg-[#cf1b1b] shadow-red-500/20 active:scale-[0.99]'
                                : isWarning
                                    ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20 active:scale-[0.99]'
                                    : 'bg-[#49baff] hover:bg-[#38a9ee] shadow-[#49baff]/30 active:scale-[0.99]'
                        }`}
                    >
                        {isLoading ? 'Memproses...' : confirmText}
                    </button>
                </div>
                </div>
            </div>
        </div>
    )
}

