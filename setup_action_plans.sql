-- ===========================================================================
-- SIP-KOMPETENSI: TABEL RENCANA AKSI & BUKTI FISIK HASIL KERJA (CLOUD SYNC)
-- Jalankan SEKALI di: Supabase Dashboard -> SQL Editor -> Run
-- ===========================================================================

CREATE TABLE IF NOT EXISTS public.action_plans (
    id BIGINT PRIMARY KEY,
    nip TEXT NOT NULL,
    pegawai TEXT DEFAULT '',
    unit_kerja TEXT DEFAULT '',
    tahun INT DEFAULT 2026,
    program TEXT DEFAULT '',
    rencana_aksi TEXT NOT NULL,
    output_konkret TEXT DEFAULT '',
    target_waktu TEXT DEFAULT '',
    status TEXT DEFAULT 'Sedang Berjalan',
    bukti_tindak_lanjut TEXT DEFAULT '',
    bukti_url TEXT DEFAULT '',
    nama_file_bukti TEXT,
    tipe_bukti TEXT DEFAULT 'file',
    keterangan_bukti TEXT DEFAULT '',
    tanggal_unggah TEXT,
    status_pengesahan TEXT DEFAULT 'Menunggu Pengesahan Atasan',
    evaluasi_atasan TEXT DEFAULT '',
    nilai_dampak INT DEFAULT 5,
    nama_verifikator TEXT,
    jabatan_verifikator TEXT,
    tanggal_pengesahan TEXT,
    tanggal_selesai TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_action_plans_nip ON public.action_plans(nip);
CREATE INDEX IF NOT EXISTS idx_action_plans_tahun ON public.action_plans(tahun);

-- Aktifkan RLS & Kebijakan Akses Kompatibel dengan Aplikasi Web
ALTER TABLE public.action_plans ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow all anon on action_plans" ON public.action_plans;
CREATE POLICY "Allow all anon on action_plans"
ON public.action_plans FOR ALL
USING (true)
WITH CHECK (true);

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON TABLE public.action_plans TO anon, authenticated, service_role;

-- Aktifkan Realtime Sinkronisasi Antar Perangkat
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'action_plans') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.action_plans;
  END IF;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Realtime notice: %', SQLERRM;
END $$;

SELECT 'TABEL action_plans BERHASIL DIKONFIGURASI UNTUK SINKRONISASI CLOUD BUKTI FISIK' AS status;

