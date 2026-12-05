import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Award, Medal, Printer, FileBarChart } from 'lucide-react';
import { useData } from '../../context/DataContext';
import { useLanguage } from '../../context/LanguageContext';
import { findById } from '../../utils/scope';
import { apiFetch } from '../../config/api';
import Modal from '../../components/ui/Modal';
import Badge from '../../components/ui/Badge';
import EmptyState from '../../components/ui/EmptyState';

// Laporan — rekap penempatan & sertifikat. Skor yang ditampilkan memakai Match
// Score (kecocokan profil siswa terhadap perusahaan tempat ia ditempatkan),
// sesuai konsep Matching Engine pada Dokumen Perancangan/Analisis Sistem.
// Halaman ini hanya untuk Administrator (5.10 Dokumen Perancangan Sistem).
// Skor dihitung backend (Matching Engine PHP, task #16) per siswa unik yang
// muncul di daftar penempatan, lalu dicocokkan ke perusahaan tempat ia
// ditempatkan (bukan lagi dihitung client-side).

// Fix TC-SET-01 (QA Rizky, 6 Okt 2026): sertifikat PKL sebelumnya hanya
// menampilkan tanggalMulai s.d. tanggalSelesai TANPA keterangan lama kegiatan
// (mis. "selama 3 bulan 28 hari") -- dihitung dari tanggal placement itu
// sendiri (certTarget.p.tanggalMulai/tanggalSelesai), BUKAN dari setting
// global "Periode PKL" di Pengaturan (periodePklMulai/Selesai di
// DataContext/Pengaturan.jsx tidak pernah dipakai di mana pun -- itu field
// terpisah/informasi sekolah umum, bukan sumber tanggal sertifikat per siswa).
// 1 bulan dihitung 30 hari (pembulatan umum dokumen administrasi PKL/magang).
// Dua penandatangan tetap Sertifikat PKL, sesuai keputusan Fashich (5 Des 2026)
// saat mengadaptasi desain template Canva "Sertifikat Kelulusan PKL Modern
// Minimalis Biru Putih": template aslinya pakai label "Pimpinan Perusahaan" +
// "Pembimbing PKL" yang dinamis per-penempatan (datanya sebenarnya SUDAH ada
// di sistem: perusahaan.penanggungJawab & penempatan.guruPembimbing), TAPI
// Fashich memilih 2 penandatangan TETAP (sama untuk semua sertifikat, mirip
// pola settings.kepalaSekolah yang lama) -- bukan per-siswa/per-perusahaan.
// TTD kedua (Fashich) sudah ada -- diambil dari tanda tangan yang ditempel
// Fashich sendiri di dokumen Canva (bukan upload file biasa), di-screenshot
// zoom lalu diproses dgn pola sama (background dihapus jadi transparan, warna
// ink navy solid, upscale) -> public/ttd-pembimbing-pkl.png.
const PENANDATANGAN = [
  { nama: 'Wahyu Ika Kurniawan S.Kom.', jabatan: 'Kepala Jurusan TKJ', ttd: '/ttd-kepala-jurusan.png' },
  { nama: 'Ahmad Fashich Azzuhri Ramadhani', jabatan: 'Project Management - Team EDUPKL', ttd: '/ttd-pembimbing-pkl.png' },
];

// Nomor sertifikat otomatis dari ID penempatan (bukan field tersendiri di DB --
// skema ini belum punya kolom nomor_sertifikat) + bulan romawi & tahun dari
// tanggal selesai, format meniru template Canva ("001/PKL/PFAJ/IX/2035").
const BULAN_ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const generateNomorSertifikat = (placementId, tanggalSelesai) => {
  const d = tanggalSelesai ? new Date(tanggalSelesai) : null;
  const bulan = d && !Number.isNaN(d.getTime()) ? BULAN_ROMAWI[d.getMonth()] : '-';
  const tahun = d && !Number.isNaN(d.getTime()) ? d.getFullYear() : '-';
  const nomorUrut = String(placementId ?? 0).padStart(3, '0');
  return `${nomorUrut}/PKL/EDUPKL/${bulan}/${tahun}`;
};

const hitungLamaPkl = (tanggalMulai, tanggalSelesai) => {
  if (!tanggalMulai || !tanggalSelesai) return null;
  const mulai = new Date(tanggalMulai);
  const selesai = new Date(tanggalSelesai);
  if (Number.isNaN(mulai.getTime()) || Number.isNaN(selesai.getTime()) || selesai < mulai) return null;

  const totalHari = Math.floor((selesai - mulai) / (1000 * 60 * 60 * 24)) + 1; // inklusif tanggal mulai & selesai
  const bulan = Math.floor(totalHari / 30);
  const hari = totalHari % 30;

  const parts = [];
  if (bulan > 0) parts.push(`${bulan} bulan`);
  if (hari > 0 || bulan === 0) parts.push(`${hari} hari`);
  return parts.join(' ');
};

// Kartu sertifikat -- diekstrak jadi komponen tersendiri karena dirender DUA
// KALI: (1) di dalam Modal untuk pratinjau di layar, (2) lewat React Portal
// langsung ke <body> KHUSUS saat cetak (lihat pemanggilan createPortal di
// bawah). Alasan portal: sebelumnya window.print() ikut mewarisi posisi
// fixed/flex-center/max-h-[90vh] dari Modal pembungkusnya, sehingga hasil
// cetak sertifikat jadi tidak center & melorot ke bawah (bug dilaporkan
// Fashich 5 Des 2026). Dengan portal, versi cetak sama sekali tidak lagi jadi
// turunan Modal -- murni elemen mandiri yang mengalir normal di halaman
// kertas, sehingga otomatis center & menyesuaikan baik dipilih Portrait
// maupun Landscape di dialog print browser (lihat aturan @media print di
// src/index.css, yang disederhanakan jadi "sembunyikan seluruh app, tampilkan
// cuma #certificate-print-output").
const CertificateCard = ({ certTarget, t, settings }) => (
  <div
    id="certificate-print"
    className="relative overflow-hidden rounded-xl bg-white p-10 md:p-12 text-center border border-gray-200"
  >
    {/* Dekorasi pojok navy+emas, meniru template Canva -- murni CSS/SVG,
        tidak ada aset gambar dari Canva yang diunduh/dipakai. */}
    <svg
      className="pointer-events-none absolute top-0 right-0 w-36 h-36 md:w-48 md:h-48 z-0"
      viewBox="0 0 200 200"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d="M200,0 L200,135 L65,0 Z" fill="#0f2747" />
      <path d="M200,0 L200,95 L105,0 Z" fill="none" stroke="#c9a449" strokeWidth="3" />
    </svg>
    <svg
      className="pointer-events-none absolute bottom-0 left-0 w-36 h-36 md:w-48 md:h-48 z-0"
      viewBox="0 0 200 200"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path d="M0,200 L0,65 L135,200 Z" fill="#0f2747" />
      <path d="M0,200 L0,105 L95,200 Z" fill="none" stroke="#c9a449" strokeWidth="3" />
    </svg>

    <div className="relative z-10">
      <div className="flex items-center gap-2 text-left absolute top-0 left-0">
        <img src="/logo-rajasa-192.png" alt="Logo SMKS Rajasa Surabaya" className="w-9 h-9 rounded shrink-0" />
        <div className="leading-tight">
          <p className="text-[10px] font-bold text-[#0f2747] uppercase tracking-wide">{settings.namaSekolah}</p>
          <p className="text-[9px] text-gray-400">Surabaya</p>
        </div>
      </div>

      <h2 className="text-3xl md:text-4xl font-extrabold tracking-wide text-[#0f2747] pt-2">
        {t('laporan', 'certTitle')}
      </h2>
      <p className="text-[11px] font-medium tracking-wide text-[#b8893a] mt-1">
        {t('laporan', 'certNumberPrefix')}: {generateNomorSertifikat(certTarget.p.id, certTarget.p.tanggalSelesai)}
      </p>

      <p className="text-sm text-gray-500 mt-6">{t('laporan', 'certGivenTo')}</p>
      <h3
        className="mt-1 text-4xl md:text-5xl text-[#1d3f72] leading-tight"
        style={{ fontFamily: "'Great Vibes', cursive" }}
      >
        {certTarget.s?.nama}
      </h3>
      <div className="w-36 h-px bg-[#c9a449] mx-auto mt-1" />
      <p className="text-xs text-gray-400 mt-1">NISN {certTarget.s?.nisn} · {certTarget.s?.kelas}</p>

      <p className="text-sm text-gray-600 mt-5">{t('laporan', 'certProgramIntro')}</p>
      <p className="text-base font-bold text-[#0f2747] uppercase tracking-wide mt-0.5">
        {t('laporan', 'certProgramName')}
      </p>

      <p className="text-sm text-gray-600 mt-3 leading-relaxed max-w-md mx-auto">
        {t('laporan', 'certAtCompany')}{' '}
        <span className="font-semibold text-gray-800">{certTarget.c?.nama}</span>.{' '}
        {t('laporan', 'certDuringInternship')}{' '}
        <span className="font-semibold text-gray-800">
          {certTarget.match ? `${certTarget.match.kategori} (${certTarget.match.total}%)` : '—'}
        </span>
        {hitungLamaPkl(certTarget.p.tanggalMulai, certTarget.p.tanggalSelesai) && (
          <>
            {' '}({t('laporan', 'certDurationPrefix')}{' '}
            <span className="font-semibold text-gray-800">
              {hitungLamaPkl(certTarget.p.tanggalMulai, certTarget.p.tanggalSelesai)}
            </span>)
          </>
        )}. {t('laporan', 'certIssuedNote')}
      </p>

      {/* Medali -- diganti dari ikon Award (pita generik) jadi ikon Medal
          (medali bulat asli) sesuai permintaan Fashich. `print-color-adjust`
          dipaksa exact di CSS supaya gradasi emas di belakangnya TETAP ikut
          tercetak meskipun opsi "Background graphics" di dialog print browser
          dalam keadaan tidak dicentang (default) -- sebelumnya ini sebab
          medali "hilang" saat dicetak: gradasi emasnya didrop browser,
          menyisakan ikon putih polos di atas kertas putih (jadi tak terlihat). */}
      <div className="mx-auto mt-6 w-14 h-14 rounded-full bg-gradient-to-b from-[#f2d27e] to-[#b8893a] flex items-center justify-center shadow-sm">
        <Medal size={26} className="text-white" />
      </div>

      <p className="text-xs text-gray-400 mt-6">
        {settings.alamatSekolah?.split(',').slice(-1)[0]?.trim()}, {certTarget.p.tanggalSelesai}
      </p>

      <div className="flex items-start justify-center gap-10 md:gap-16 mt-3 text-sm text-gray-700">
        {PENANDATANGAN.map((sig) => (
          <div key={sig.jabatan} className="w-36 md:w-44">
            {sig.ttd ? (
              <img src={sig.ttd} alt={`Tanda tangan ${sig.nama}`} className="h-14 w-auto mx-auto mb-1 select-none" draggable={false} />
            ) : (
              <div className="h-14" />
            )}
            <div className="border-t border-gray-300 pt-1">
              <p className="font-semibold text-gray-800 text-xs">{sig.nama}</p>
              <p className="text-[10px] text-gray-400">{sig.jabatan}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
);

const Laporan = () => {
  const { siswa, perusahaan, penempatan, settings } = useData();
  const { t } = useLanguage();
  const [certTarget, setCertTarget] = useState(null);
  const [matchByStudent, setMatchByStudent] = useState({}); // { [studentId]: [{company_id, total_score, category}] }

  useEffect(() => {
    const uniqueStudentIds = Array.from(new Set(penempatan.map((p) => p.siswaId)));
    uniqueStudentIds.forEach((studentId) => {
      if (matchByStudent[studentId]) return;
      apiFetch('/api/matching/calculate', { method: 'POST', body: { student_id: studentId } })
        .then((results) => setMatchByStudent((prev) => ({ ...prev, [studentId]: results })))
        .catch(() => setMatchByStudent((prev) => ({ ...prev, [studentId]: [] })));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [penempatan]);

  const matchFor = (studentId, companyId) => {
    const list = matchByStudent[studentId];
    if (!list) return null;
    const found = list.find((r) => r.company_id === companyId);
    return found ? { total: found.total_score, kategori: found.category } : null;
  };

  const handlePrint = () => window.print();

  return (
    <div className="max-w-6xl mx-auto space-y-4 text-gray-900 dark:text-slate-100">
      <div>
        <h1 className="text-xl font-bold text-gray-800 dark:text-slate-100">{t('laporan', 'pageTitle')}</h1>
        <p className="text-sm text-gray-500 dark:text-slate-400 mt-0.5">{t('laporan', 'pageDesc')}</p>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-sm border border-gray-100 dark:border-slate-800 overflow-hidden">
        {penempatan.length === 0 ? (
          <EmptyState icon={<FileBarChart size={28} />} title={t('laporan', 'emptyTitle')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 dark:bg-slate-800 text-gray-600 dark:text-slate-400 font-medium border-b border-gray-100 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-6">{t('laporan', 'colSiswa')}</th>
                  <th className="py-3 px-6">{t('laporan', 'colPerusahaan')}</th>
                  <th className="py-3 px-6">{t('laporan', 'colPeriode')}</th>
                  <th className="py-3 px-6">{t('common', 'colStatus')}</th>
                  <th className="py-3 px-6">{t('laporan', 'colMatchScore')}</th>
                  <th className="py-3 px-6 text-center">{t('laporan', 'colSertifikat')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-slate-800">
                {penempatan.map((p) => {
                  const s = findById(siswa, p.siswaId);
                  const c = findById(perusahaan, p.perusahaanId);
                  const match = matchFor(p.siswaId, p.perusahaanId);
                  return (
                    <tr key={p.id} className="hover:bg-gray-50 dark:hover:bg-slate-800/50 transition">
                      <td className="py-3 px-6">
                        <p className="text-gray-800 dark:text-slate-100 font-medium">{s?.nama}</p>
                        <p className="text-xs text-gray-400 dark:text-slate-500">{s?.kelas}</p>
                      </td>
                      <td className="py-3 px-6 text-gray-600 dark:text-slate-400">{c?.nama}</td>
                      <td className="py-3 px-6 text-gray-500 dark:text-slate-400 whitespace-nowrap">{p.tanggalMulai} {t('common', 'sd')} {p.tanggalSelesai}</td>
                      <td className="py-3 px-6"><Badge status={p.status} /></td>
                      <td className="py-3 px-6">
                        {match ? (
                          <span className="text-gray-700 dark:text-slate-300 font-medium">{match.total}% <Badge status={match.kategori} /></span>
                        ) : '—'}
                      </td>
                      <td className="py-3 px-6 text-center">
                        <button
                          onClick={() => setCertTarget({ p, s, c, match })}
                          disabled={p.status !== 'Selesai'}
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 px-3 py-1.5 rounded-lg border border-blue-100 dark:border-blue-500/20 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                          title={p.status !== 'Selesai' ? t('laporan', 'tooltipSertifikat') : undefined}
                        >
                          <Award size={14} />
                          {t('laporan', 'btnLihatSertifikat')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={!!certTarget} onClose={() => setCertTarget(null)} title={t('laporan', 'modalSertifikatTitle')} size="xl">
        {certTarget && (
          <div>
            <CertificateCard certTarget={certTarget} t={t} settings={settings} />
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setCertTarget(null)} className="px-4 py-2 rounded-lg text-sm font-medium text-gray-700 dark:text-slate-300 border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800 transition">
                {t('laporan', 'btnTutup')}
              </button>
              <button onClick={handlePrint} className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 transition">
                <Printer size={16} />
                {t('laporan', 'btnCetak')}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Salinan KHUSUS cetak, di-portal langsung ke <body> -- lihat komentar
          panjang di definisi CertificateCard di atas untuk alasannya. Tidak
          pernah terlihat di layar (ditutup `display:none` secara default di
          src/index.css), baru dimunculkan browser saat window.print()/dialog
          print terbuka. */}
      {certTarget && createPortal(
        <div id="certificate-print-output">
          <CertificateCard certTarget={certTarget} t={t} settings={settings} />
        </div>,
        document.body
      )}
    </div>
  );
};

export default Laporan;
