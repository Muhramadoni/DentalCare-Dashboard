-- AlterTable dokter: hapus kolom status statis karena status dokter dihitung real-time dari jadwal_json
ALTER TABLE "dokter" DROP COLUMN IF EXISTS "status";
