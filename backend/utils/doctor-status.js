// backend/utils/doctor-status.js
// Helper perhitungan status aktif/tidak aktif dokter secara real-time berdasarkan hari, jam mulai, dan jam akhir praktik

const DAYS_INDO = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];

/**
 * Mengambil daftar jadwal praktik dari objek dokter (mendukung jadwal_json kanonis maupun bentuk array lama)
 * @param {Object} doctor
 * @returns {Array}
 */
function getDoctorSchedules(doctor) {
  if (!doctor) return [];
  if (Array.isArray(doctor.jadwalMuchtar) && doctor.jadwalMuchtar.length > 0) {
    return doctor.jadwalMuchtar;
  }
  if (Array.isArray(doctor.jadwal) && doctor.jadwal.length > 0) {
    return doctor.jadwal;
  }
  const json = doctor.jadwal_json;
  if (json && typeof json === 'object') {
    if (Array.isArray(json.jadwalMuchtar) && json.jadwalMuchtar.length > 0) {
      return json.jadwalMuchtar;
    }
    if (Array.isArray(json.jadwal) && json.jadwal.length > 0) {
      return json.jadwal;
    }
    if (Array.isArray(json)) {
      return json;
    }
  }
  return [];
}

/**
 * Mengurai string waktu "09.00" atau "09:00" menjadi total menit sejak 00:00
 * @param {string} timeStr
 * @returns {number|null}
 */
function parseTimeToMinutes(timeStr) {
  if (!timeStr) return null;
  const normalized = String(timeStr).trim().replace('.', ':');
  const parts = normalized.split(':');
  const hours = parseInt(parts[0], 10);
  const minutes = parts[1] ? parseInt(parts[1], 10) : 0;
  if (isNaN(hours) || hours < 0 || hours > 23) return null;
  const safeMinutes = isNaN(minutes) || minutes < 0 || minutes > 59 ? 0 : minutes;
  return hours * 60 + safeMinutes;
}

/**
 * Menghitung status dokter ('Aktif' / 'Tidak Aktif') secara real-time
 * berdasarkan hari ini, jam mulai, dan jam akhir praktik pada jadwal_json.
 *
 * @param {Object} doctor
 * @param {Date} [customNow]
 * @returns {{ isActive: boolean, label: string, reason: string }}
 */
function calculateDoctorStatus(doctor, customNow) {
  const now = customNow || new Date();
  const todayName = DAYS_INDO[now.getDay()];
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  const schedules = getDoctorSchedules(doctor);
  if (!schedules || schedules.length === 0) {
    return {
      isActive: false,
      label: 'Tidak Aktif',
      reason: 'Belum ada jadwal operasional',
    };
  }

  const todaySchedules = schedules.filter((s) => {
    if (!s || !s.hari) return false;
    const cleanDay = String(s.hari).replace(':', '').trim().toLowerCase();
    return cleanDay.includes(todayName) || todayName.includes(cleanDay);
  });

  if (todaySchedules.length === 0) {
    return {
      isActive: false,
      label: 'Tidak Aktif',
      reason: 'Tidak ada jadwal hari ini',
    };
  }

  const isCurrentlyActive = todaySchedules.some((s) => {
    if (!s.jam) return false;
    const parts = String(s.jam).split('-');
    if (parts.length < 2) return false;

    const totalStartMinutes = parseTimeToMinutes(parts[0]);
    const totalEndMinutes = parseTimeToMinutes(parts[1]);
    if (totalStartMinutes === null || totalEndMinutes === null) return false;

    return currentMinutes >= totalStartMinutes && currentMinutes <= totalEndMinutes;
  });

  return {
    isActive: isCurrentlyActive,
    label: isCurrentlyActive ? 'Aktif' : 'Tidak Aktif',
    reason: isCurrentlyActive ? 'Sedang dalam jam praktik' : 'Di luar jam praktik hari ini',
  };
}

module.exports = {
  getDoctorSchedules,
  parseTimeToMinutes,
  calculateDoctorStatus,
};
