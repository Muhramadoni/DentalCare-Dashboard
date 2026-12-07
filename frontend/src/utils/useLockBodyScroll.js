import { useEffect } from 'react'

let activeLockCount = 0
let savedScrollY = 0
let savedStyles = null

/**
 * Mengunci scroll halaman di belakang modal, dialog konfirmasi, atau drawer
 * tanpa mengubah posisi scroll pengguna saat ditutup (aman untuk iOS Safari, Android, & Desktop).
 * Mendukung pemanggilan bertingkat (nested modal) menggunakan lock counter.
 * @param {boolean} isLocked - Status apakah scroll halaman harus dikunci.
 */
export function useLockBodyScroll(isLocked) {
    useEffect(() => {
        if (!isLocked || typeof window === 'undefined') return

        const html = document.documentElement
        const body = document.body

        if (activeLockCount === 0) {
            savedScrollY = window.scrollY
            savedStyles = {
                htmlOverflow: html.style.overflow,
                bodyOverflow: body.style.overflow,
                bodyPosition: body.style.position,
                bodyTop: body.style.top,
                bodyWidth: body.style.width,
            }

            html.style.overflow = 'hidden'
            body.style.overflow = 'hidden'
            body.style.position = 'fixed'
            body.style.top = `-${savedScrollY}px`
            body.style.width = '100%'
        }

        activeLockCount += 1

        return () => {
            activeLockCount = Math.max(0, activeLockCount - 1)
            if (activeLockCount === 0 && savedStyles) {
                html.style.overflow = savedStyles.htmlOverflow
                body.style.overflow = savedStyles.bodyOverflow
                body.style.position = savedStyles.bodyPosition
                body.style.top = savedStyles.bodyTop
                body.style.width = savedStyles.bodyWidth
                window.scrollTo(0, savedScrollY)
                savedStyles = null
            }
        }
    }, [isLocked])
}
