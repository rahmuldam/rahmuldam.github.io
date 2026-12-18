/**
 * Konfigurasi Kelas, Autentikasi Google, Instrumen (B1-B8), & Vignettes (V1-V3)
 * =============================================================================
 * Daftar nama & email mahasiswa disimpan secara privat di tab `roster` pada
 * Google Sheets (tidak ditulis di file publik ini).
 *
 * Cara memperbarui untuk semester/kelas baru:
 * 1. Isi `googleClientId` dengan OAuth 2.0 Client ID dari Google Cloud Console.
 * 2. Tambahkan atau edit objek di dalam array `CLASSES`.
 * 3. Set `active: true` untuk membuka kelas, atau `active: false` untuk menutup.
 * 4. Sesuaikan `accessCode` (harus sama dengan ACCESS_CODE di Google Apps Script)
 *    dan `appsScriptUrl` (URL Web App hasil deploy Code.gs).
 */

window.PEER_ASSESSMENT_CONFIG = {
  siteTitle: "Peer Assessment",
  siteSubtitle: "Penilaian Kontribusi Anggota Kelompok",

  // Tempel Google OAuth 2.0 Client ID (akhiran .apps.googleusercontent.com)
  // Jika masih kosong (atau appsScriptUrl kelas masih kosong), form berjalan dalam Mode Pratinjau Lokal
  googleClientId: "329753221285-a5onnsdvpbutfpr61l840nsg51c4abq7.apps.googleusercontent.com",

  // Daftar kelas/mata kuliah yang muncul pada menu halaman awal
  CLASSES: [
    {
      id: "2026-s2-pengukuran",
      label: "2026 — S2 — Pengukuran dalam Psikologi",
      semester: "2026",
      program: "S2",
      course: "Pengukuran dalam Psikologi",
      active: true,
      askThesisScale: true,
      projectLabel: "proyek adaptasi alat ukur",
      groupDetailLabel: "Alat Ukur Kelompok",
      counterbalanceMode: "cyclic3",
      // Ganti kode akses ini sesuai kesepakatan kelas (samakan dengan ACCESS_CODE di Code.gs)
      accessCode: "S2-PENGUKURAN-2026",
      // Tempel URL Web App Google Apps Script setelah deploy (akhiran /exec)
      appsScriptUrl: "https://script.google.com/macros/s/AKfycby280zC9xsW4T6Tlz-m9SSkBy8bv1KQ27rmNd3lhrIiS3ZDXCoRORWhTsy7ywLppjvQxw/exec",
      mfdpm: {
        enabled: true,
        includeSelf: true,
        // "all_items" memakai 8 butir B1-B8 (3 pasangan x 8 = 24 klik untuk S2).
        // Untuk S1 (4-5 orang/kelompok), dapat diganti array klaster 3-4 dimensi agar ringkas.
        dimensions: "all_items"
      },
      csa: {
        enabled: true,
        pointsPerMember: 10,
        includeSelf: true,
        allowEqualSplit: false
      },
      vignetteClusters: [
        {
          id: "K1",
          title: "Klaster 1 — Persiapan &amp; Adaptasi (B1–B3: Penerjemahan, Review Ahli/CVI, Cognitive Interview)",
          plainTitle: "Klaster 1 — Persiapan & Adaptasi (B1–B3: Penerjemahan, Review Ahli/CVI, Cognitive Interview)"
        },
        {
          id: "K2",
          title: "Klaster 2 — Laporan UTS, Pengumpulan &amp; Analisis Data (B4–B6)",
          plainTitle: "Klaster 2 — Laporan UTS, Pengumpulan & Analisis Data (B4–B6)"
        },
        {
          id: "K3",
          title: "Klaster 3 — Presentasi Progres, Revisi Dosen &amp; Draf Artikel Akhir (B7–B8)",
          plainTitle: "Klaster 3 — Presentasi Progres, Revisi Dosen & Draf Artikel Akhir (B7–B8)"
        }
      ],
      // Hanya dipakai saat Mode Pratinjau Lokal (ketika googleClientId / appsScriptUrl masih kosong).
      // Pada mode live, daftar kelompok & mahasiswa diambil otomatis dari tab `roster` Google Sheets.
      previewGroups: [
        {
          id: "Kelompok Uji",
          scale: "Contoh Skala Uji Coba (Pratinjau Lokal)",
          members: [
            "Mahasiswa Uji A",
            "Mahasiswa Uji B",
            "Mahasiswa Uji C"
          ]
        }
      ]
    },
    {
      id: "2026-s1-eksperimen",
      label: "2026 — S1 — Psikologi Eksperimen",
      semester: "2026",
      program: "S1",
      course: "Psikologi Eksperimen",
      active: true,
      askThesisScale: false,
      projectLabel: "proyek penelitian eksperimen",
      groupDetailLabel: "Topik Eksperimen",
      counterbalanceMode: "cyclic3",
      mfdpm: {
        enabled: true,
        includeSelf: true,
        dimensions: [
          {
            id: "K1",
            title: "Klaster 1 — Perancangan &amp; Persiapan Eksperimen (B1–B3)",
            plainTitle: "Klaster 1 — Perancangan & Persiapan Eksperimen (B1–B3)"
          },
          {
            id: "K2",
            title: "Klaster 2 — Pengambilan &amp; Analisis Data (B4–B5)",
            plainTitle: "Klaster 2 — Pengambilan & Analisis Data (B4–B5)"
          },
          {
            id: "K3",
            title: "Klaster 3 — Presentasi Responsi &amp; Pelaporan (B6–B7)",
            plainTitle: "Klaster 3 — Presentasi Responsi & Pelaporan (B6–B7)"
          }
        ]
      },
      csa: {
        enabled: true,
        pointsPerMember: 10,
        includeSelf: true,
        allowEqualSplit: false
      },
      vignetteClusters: [
        {
          id: "K1",
          title: "Klaster 1 — Perancangan &amp; Persiapan Eksperimen (B1–B3)",
          plainTitle: "Klaster 1 — Perancangan & Persiapan Eksperimen (B1–B3)"
        },
        {
          id: "K2",
          title: "Klaster 2 — Pengambilan &amp; Analisis Data (B4–B5)",
          plainTitle: "Klaster 2 — Pengambilan & Analisis Data (B4–B5)"
        },
        {
          id: "K3",
          title: "Klaster 3 — Presentasi Responsi &amp; Pelaporan (B6–B7)",
          plainTitle: "Klaster 3 — Presentasi Responsi & Pelaporan (B6–B7)"
        }
      ],
      vignetteContext:
        "<strong>Bayangkan Anda berada dalam satu kelompok penelitian eksperimen bersama tiga rekan: Dimas, Nadia, dan Fajar.</strong> Sejak awal semester, kelompok Anda sepakat membagi tugas secara merata di setiap tahap—mulai dari eksplorasi topik, penyusunan proposal UTS, pengembangan material dan uji coba prosedur, pengambilan data partisipan, analisis data, responsi, hingga penulisan laporan akhir dan manuskrip jurnal.",
      vignettes: [
        {
          id: "V1",
          name: "Dimas",
          title: 'Profil Kasus 1 — "Dimas"',
          paragraphs: [
            "Sejak pertemuan awal, Dimas aktif membantu mempertajam rumusan masalah dan merangkai kerangka pemikiran dari literatur yang dikumpulkan kelompok, lalu menyatukan seluruh bagian proposal UTS agar alurnya konsisten. Pada tahap persiapan, ia menyusun protokol eksperimen dan memimpin <em>pilot testing</em>, bahkan langsung memperbaiki instruksi yang sempat membingungkan partisipan uji coba.",
            "Saat pengambilan data, Dimas ikut mengatur jadwal dan logistik sesi eksperimen serta hadir di hampir semua sesi untuk memastikan prosedur berjalan seragam. Ketika masuk tahap analisis, ia memimpin pembersihan data mentah, menjalankan uji statistik dan pengecekan asumsi, serta menjelaskan kembali hasil dan tabelnya agar anggota lain ikut memahami sebelum responsi.",
            "Saat responsi di hadapan dosen dan penanggap, Dimas membantu menjawab pertanyaan teknis terkait kontrol variabel dan analisis dengan tetap memberi ruang bagi rekan lain, kemudian mengoordinasikan tindak lanjut masukan dosen dan penanggap. Menjelang UAS, selain menyelesaikan bagiannya sendiri, ia juga menyunting laporan akhir dan manuskrip jurnal agar sistematika dan format sitasinya rapi sebelum dikumpulkan."
          ]
        },
        {
          id: "V2",
          name: "Nadia",
          title: 'Profil Kasus 2 — "Nadia"',
          paragraphs: [
            "Pada paruh awal semester, Nadia mengerjakan bagian tinjauan teoritis dan proposal UTS sesuai pembagian kelompok dengan cukup rapi dan tepat waktu. Saat pengembangan material dan uji coba, ia membantu menyiapkan lembar persetujuan serta kuesioner pendukung, dan hadir saat <em>pilot testing</em> berlangsung.",
            "Saat pengambilan data eksperimen, Nadia cukup bisa diandalkan: ia ikut mencari partisipan sesuai porsinya dan menjalankan peran sebagai <em>experimenter</em> pada jadwal yang menjadi gilirannya. Namun, ketika masuk tahap pengolahan dan analisis data, Nadia cenderung pasif dan menyerahkan prosesnya kepada rekan lain karena merasa kurang percaya diri dengan statistik.",
            "Saat presentasi responsi, Nadia menyampaikan bagian yang ditugaskan kepadanya secara wajar, meski belum banyak terlibat menjawab pertanyaan di luar porsinya. Untuk laporan akhir dan manuskrip jurnal, ia menyelesaikan bagiannya mendekati tenggat sehingga perlu sedikit penyelarasan ulang oleh rekan lain agar menyatu dengan bagian lain."
          ]
        },
        {
          id: "V3",
          name: "Fajar",
          title: 'Profil Kasus 3 — "Fajar"',
          paragraphs: [
            "Di pertemuan awal, Fajar sempat ikut mengusulkan ide topik penelitian, namun setelah itu ia sering sulit dihubungi dan beberapa kali tidak hadir saat diskusi penyusunan proposal UTS. Bagian tinjauan teoritis dan metodologi yang menjadi porsinya dikirim sangat singkat dan melewati kesepakatan waktu, sehingga rekan lain harus melengkapinya agar proposal tetap layak dikumpulkan.",
            "Pada tahap persiapan material dan <em>pilot testing</em>, Fajar tidak ikut terlibat dengan alasan bentrok jadwal, dan saat pengambilan data ia hanya membantu mencari sedikit partisipan serta hadir satu kali secara pasif. Pada tahap pengolahan dan analisis data, ia tidak berpartisipasi sama sekali dan baru menanyakan hasilnya menjelang responsi.",
            "Saat responsi, Fajar terlihat kurang menguasai detail prosedur penelitian kelompoknya sendiri sehingga rekan lain harus mengambil alih jawaban atas pertanyaan dosen dan penanggap. Menjelang pengumpulan laporan akhir dan manuskrip jurnal, ia hanya membantu merapikan sebagian daftar pustaka tanpa ikut menulis atau merevisi substansi naskah."
          ]
        }
      ],
      items: [
        {
          id: "B1",
          title: "Eksplorasi Topik, Perumusan Masalah &amp; Tinjauan Teoritis",
          plainTitle: "Eksplorasi Topik, Perumusan Masalah & Tinjauan Teoritis",
          options: [
            {
              score: 0,
              label: "Tidak berkontribusi",
              desc: "Misalnya: Tidak terlibat sama sekali dalam diskusi penentuan topik, pencarian literatur, maupun penyusunan latar belakang dan kerangka pemikiran."
            },
            {
              score: 1,
              label: "Kontribusi terbatas",
              desc: "Misalnya: Hanya mengumpulkan 1–2 artikel atau menyalin ringkasan tanpa mengaitkannya dengan rumusan masalah dan kerangka pemikiran kelompok."
            },
            {
              score: 2,
              label: "Kontribusi sesuai porsi",
              desc: "Misalnya: Aktif berdiskusi menentukan topik, mencari literatur yang relevan, dan menyusun bagian latar belakang/tinjauan teoritis sesuai pembagian tugas."
            },
            {
              score: 3,
              label: "Kontribusi melampaui porsi",
              desc: "Misalnya: Mengarahkan penajaman masalah penelitian, menyintesis literatur kunci menjadi kerangka pemikiran yang runtut, serta membantu merapikan tulisan rekan lain."
            }
          ]
        },
        {
          id: "B2",
          title: "Penyusunan Proposal UTS &amp; Rancangan Metodologi Penelitian",
          plainTitle: "Penyusunan Proposal UTS & Rancangan Metodologi Penelitian",
          options: [
            {
              score: 0,
              label: "Tidak berkontribusi",
              desc: "Misalnya: Tidak berkontribusi dalam perancangan metode (variabel, desain eksperimen, partisipan) maupun penulisan proposal UTS."
            },
            {
              score: 1,
              label: "Kontribusi terbatas",
              desc: "Misalnya: Menulis bagian proposal secara singkat atau mendekati tenggat tanpa mengecek kesesuaian dengan rancangan eksperimen kelompok."
            },
            {
              score: 2,
              label: "Kontribusi sesuai porsi",
              desc: "Misalnya: Menyusun bagian metodologi/proposal sesuai pembagian tugas dengan rapi dan tepat waktu."
            },
            {
              score: 3,
              label: "Kontribusi melampaui porsi",
              desc: "Misalnya: Merancang detail desain eksperimen dan kontrol variabel secara cermat, mengintegrasikan seluruh bagian proposal UTS, serta memastikan konsistensi format sebelum dikumpulkan."
            }
          ]
        },
        {
          id: "B3",
          title: "Pengembangan Material, Prosedur, Instrumen &amp; Uji Coba (<em>Pilot Testing</em>)",
          plainTitle: "Pengembangan Material, Prosedur, Instrumen & Uji Coba (Pilot Testing)",
          options: [
            {
              score: 0,
              label: "Tidak berkontribusi",
              desc: "Misalnya: Tidak ikut menyiapkan stimulus/material eksperimen, instrumen, maupun pelaksanaan uji coba prosedur."
            },
            {
              score: 1,
              label: "Kontribusi terbatas",
              desc: "Misalnya: Hanya membantu tugas teknis ringan (seperti mencetak lembar atau merapikan berkas) tanpa terlibat menyusun stimulus, instrumen, atau mengevaluasi hasil uji coba."
            },
            {
              score: 2,
              label: "Kontribusi sesuai porsi",
              desc: "Misalnya: Menyiapkan bagian material atau instrumen yang ditugaskan (seperti menulis item/soal, membuat video/stimulus, atau menyusun lembar prosedur) serta ikut hadir dan mencatat jalannya uji coba (<em>pilot testing</em>) sesuai pembagian kelompok."
            },
            {
              score: 3,
              label: "Kontribusi melampaui porsi",
              desc: "Misalnya: Merancang keseluruhan protokol, stimulus/video, atau instrumen eksperimen hingga siap pakai, mengoordinasikan pelaksanaan <em>pilot testing</em>, serta menemukan celah prosedural dan langsung memperbaikinya sebelum pengambilan data utama."
            }
          ]
        },
        {
          id: "B4",
          title: "Pengambilan Data Penelitian Eksperimen",
          plainTitle: "Pengambilan Data Penelitian Eksperimen",
          options: [
            {
              score: 0,
              label: "Tidak berkontribusi",
              desc: "Misalnya: Tidak ikut merekrut partisipan maupun hadir/terlibat dalam pelaksanaan pengambilan data eksperimen (baik luring maupun daring)."
            },
            {
              score: 1,
              label: "Kontribusi terbatas",
              desc: "Misalnya: Hanya membantu merekrut sedikit partisipan atau hadir pasif tanpa peran jelas saat pengambilan data berlangsung."
            },
            {
              score: 2,
              label: "Kontribusi sesuai porsi",
              desc: "Misalnya: Memenuhi porsi rekrutmen partisipan dan menjalankan peran sebagai <em>experimenter</em>/pengumpul data sesuai pembagian tugas kelompok (baik saat pengambilan data serentak, bertahap per sesi, maupun daring)."
            },
            {
              score: 3,
              label: "Kontribusi melampaui porsi",
              desc: "Misalnya: Mengoordinasikan logistik, perizinan/lokasi (sekolah, kampus, atau daring), dan jadwal partisipan, siap mengambil alih peran saat rekan berhalangan atau kekurangan partisipan, serta menjaga konsistensi prosedur agar kualitas data tetap terjaga."
            }
          ]
        },
        {
          id: "B5",
          title: "Pengolahan &amp; Analisis Data Penelitian",
          plainTitle: "Pengolahan & Analisis Data Penelitian",
          options: [
            {
              score: 0,
              label: "Tidak berkontribusi",
              desc: "Misalnya: Tidak terlibat sama sekali dalam pengecekan data mentah, skoring, maupun analisis statistik."
            },
            {
              score: 1,
              label: "Kontribusi terbatas",
              desc: "Misalnya: Hanya melihat hasil akhir atau membantu merapikan sebagian kecil data tanpa memahami maupun mengecek proses analisisnya."
            },
            {
              score: 2,
              label: "Kontribusi sesuai porsi",
              desc: "Misalnya: Mengerjakan porsi pengolahan data (seperti <em>input</em>, pengecekan data, atau menjalankan sebagian uji statistik) sesuai pembagian yang disepakati kelompok."
            },
            {
              score: 3,
              label: "Kontribusi melampaui porsi",
              desc: "Misalnya: Memimpin pembersihan data secara menyeluruh, melakukan pengecekan asumsi dan uji statistik utama (termasuk menangani anomali data), serta menyusun ringkasan/interpretasi hasil agar dipahami seluruh anggota kelompok."
            }
          ]
        },
        {
          id: "B6",
          title: "Presentasi Responsi &amp; Tindak Lanjut Masukan",
          plainTitle: "Presentasi Responsi & Tindak Lanjut Masukan",
          options: [
            {
              score: 0,
              label: "Tidak berkontribusi",
              desc: "Misalnya: Tidak membantu menyiapkan bahan responsi, tidak hadir/tidak berperan saat responsi, serta tidak ikut menindaklanjuti masukan dosen/penanggap."
            },
            {
              score: 1,
              label: "Kontribusi terbatas",
              desc: "Misalnya: Menyusun sebagian kecil salindia (<em>slide</em>) seadanya dan saat responsi hanya membaca teks tanpa mampu menjelaskan prosedur atau menindaklanjuti revisi."
            },
            {
              score: 2,
              label: "Kontribusi sesuai porsi",
              desc: "Misalnya: Ikut menyiapkan materi responsi, mempresentasikan bagiannya dengan baik, dan mengerjakan revisi berdasarkan masukan dosen/penanggap sesuai pembagian (termasuk jika aktif berbicara/menjawab namun cenderung mendominasi waktu tanpa memberi ruang cukup bagi rekan lain)."
            },
            {
              score: 3,
              label: "Kontribusi melampaui porsi",
              desc: "Misalnya: Menyusun alur presentasi yang jelas, aktif menjawab pertanyaan kritis dari dosen maupun penanggap dengan tetap memberi ruang dan mendukung rekan sekelompok, serta mengoordinasikan perbaikan menyeluruh berdasarkan masukan yang diterima."
            }
          ]
        },
        {
          id: "B7",
          title: "Penulisan Laporan Akhir &amp; Manuskrip Jurnal (UAS)",
          plainTitle: "Penulisan Laporan Akhir & Manuskrip Jurnal (UAS)",
          options: [
            {
              score: 0,
              label: "Tidak berkontribusi",
              desc: "Misalnya: Tidak berkontribusi dalam penulisan maupun penyuntingan laporan akhir dan manuskrip jurnal."
            },
            {
              score: 1,
              label: "Kontribusi terbatas",
              desc: "Misalnya: Hanya menyetor tulisan mentah yang belum selaras dengan bagian lain atau sekadar membantu merapikan hal minor (misalnya daftar pustaka) di akhir."
            },
            {
              score: 2,
              label: "Kontribusi sesuai porsi",
              desc: "Misalnya: Menulis dan merevisi bagian laporan akhir serta manuskrip jurnal sesuai pembagian tugas, sistematika, dan tenggat kelompok."
            },
            {
              score: 3,
              label: "Kontribusi melampaui porsi",
              desc: "Misalnya: Menulis bagian utama secara mendalam, menyelaraskan bahasa dan gaya penulisan (APA) di seluruh laporan dan manuskrip, serta melakukan pemeriksaan akhir sebelum pengumpulan."
            }
          ]
        }
      ],
      sections: [
        {
          id: "A",
          label: "Kelas A — Prof. Dr. Wilis Srisayekti, Psikolog.",
          shortLabel: "Kelas A",
          lecturer: "Prof. Dr. Wilis Srisayekti, Psikolog.",
          active: false,
          inactiveMessage: "Formulir untuk Kelas A (Prof. Dr. Wilis Srisayekti, Psikolog.) belum dibuka."
        },
        {
          id: "B",
          label: "Kelas B — Rahmad Muliadi, S.Psi, M.Psi.",
          shortLabel: "Kelas B",
          lecturer: "Rahmad Muliadi, S.Psi, M.Psi.",
          active: true,
          accessCode: "S1-EKSPERIMEN-B-2026",
          appsScriptUrl: "https://script.google.com/macros/s/AKfycbwh0yH-6Ac522x7kEjf2KFhxQZFaksBAJOLLR8K5J_gtfOczIPrL3iGyoQKc0fm7nmU4A/exec",
          previewGroups: [
            {
              id: "Kelompok Uji Kelas B",
              scale: "Contoh Topik Eksperimen Kelas B (Pratinjau Lokal)",
              members: [
                "Mahasiswa B1",
                "Mahasiswa B2",
                "Mahasiswa B3",
                "Mahasiswa B4",
                "Mahasiswa B5"
              ]
            }
          ]
        },
        {
          id: "C",
          label: "Kelas C — Drs. Sunggoro Trirahardjo, M.Si., Psikolog.",
          shortLabel: "Kelas C",
          lecturer: "Drs. Sunggoro Trirahardjo, M.Si., Psikolog.",
          active: false,
          inactiveMessage: "Formulir untuk Kelas C (Drs. Sunggoro Trirahardjo, M.Si., Psikolog.) belum dibuka."
        },
        {
          id: "D",
          label: "Kelas D — Prof. Dr. Ratna Jatnika, MT",
          shortLabel: "Kelas D",
          lecturer: "Prof. Dr. Ratna Jatnika, MT",
          active: false,
          inactiveMessage: "Formulir untuk Kelas D (Prof. Dr. Ratna Jatnika, MT) belum dibuka."
        },
        {
          id: "E",
          label: "Kelas E — Prof. Dr. Fitri Ariyanti Abidin, M.Psi., Psikolog.",
          shortLabel: "Kelas E",
          lecturer: "Prof. Dr. Fitri Ariyanti Abidin, M.Psi., Psikolog.",
          active: false,
          inactiveMessage: "Formulir untuk Kelas E (Prof. Dr. Fitri Ariyanti Abidin, M.Psi., Psikolog.) belum dibuka."
        },
        {
          id: "F",
          label: "Kelas F — Dr. Nurul Wardhani, M.Pd., Psikolog.",
          shortLabel: "Kelas F",
          lecturer: "Dr. Nurul Wardhani, M.Pd., Psikolog.",
          active: false,
          inactiveMessage: "Formulir untuk Kelas F (Dr. Nurul Wardhani, M.Pd., Psikolog.) belum dibuka."
        },
        {
          id: "G",
          label: "Kelas G — Dr. Yanti Rubiyanti, M.Psi., Psikolog.",
          shortLabel: "Kelas G",
          lecturer: "Dr. Yanti Rubiyanti, M.Psi., Psikolog.",
          active: false,
          inactiveMessage: "Formulir untuk Kelas G (Dr. Yanti Rubiyanti, M.Psi., Psikolog.) belum dibuka."
        },
        {
          id: "H",
          label: "Kelas H — Julian Amriwijaya, M.Psi., Psikolog.",
          shortLabel: "Kelas H",
          lecturer: "Julian Amriwijaya, M.Psi., Psikolog.",
          active: false,
          inactiveMessage: "Formulir untuk Kelas H (Julian Amriwijaya, M.Psi., Psikolog.) belum dibuka."
        }
      ]
    },
    {
      id: "2027-s1-konstruksi-tes",
      label: "2027 — S1 — Konstruksi Tes dan Penyusunan Skala Psikologi",
      semester: "2027",
      program: "S1",
      course: "Konstruksi Tes dan Penyusunan Skala Psikologi",
      active: false,
      inactiveMessage: "Formulir untuk kelas ini belum dibuka.",
      counterbalanceMode: "cyclic3",
      accessCode: "S1-KONSTRUKSI-2027",
      appsScriptUrl: "",
      mfdpm: {
        enabled: true,
        includeSelf: true,
        dimensions: [
          { id: "D1", title: "Tahap Persiapan &amp; Adaptasi (Penerjemahan, Review Ahli/CVI, Cognitive Interview)", plainTitle: "Tahap Persiapan & Adaptasi (Penerjemahan, Review Ahli/CVI, Cognitive Interview)" },
          { id: "D2", title: "Pengumpulan &amp; Analisis Data (Data Lapangan &amp; CFA)", plainTitle: "Pengumpulan & Analisis Data (Data Lapangan & CFA)" },
          { id: "D3", title: "Presentasi, Revisi Dosen, &amp; Penulisan Laporan/Artikel", plainTitle: "Presentasi, Revisi Dosen, & Penulisan Laporan/Artikel" }
        ]
      },
      previewGroups: [
        {
          id: "Kelompok Uji S1",
          scale: "Contoh Skala Uji Coba S1",
          members: [
            "Mahasiswa S1 A",
            "Mahasiswa S1 B",
            "Mahasiswa S1 C",
            "Mahasiswa S1 D"
          ]
        }
      ]
    }
  ],

  // Konteks bersama untuk 3 Anchoring Vignettes (Rina, Budi, Sari dalam 1 kelompok bersama penilai)
  VIGNETTE_CONTEXT:
    "<strong>Bayangkan Anda berada dalam satu kelompok proyek adaptasi alat ukur bersama tiga rekan: Rina, Budi, dan Sari.</strong> Pada awal semester, kelompok Anda berdiskusi menentukan alat ukur yang akan diadaptasi. Rina sebenarnya sangat berharap alat ukur rencana tesisnya yang dipilih, tetapi karena kendala tertentu, kelompok akhirnya sepakat mengadaptasi <strong>alat ukur untuk rencana tesis Sari</strong> dengan pembagian kerja yang merata dan jelas bagi semua anggota sejak awal.",

  // 3 Anchoring Vignettes yang saling terhubung dalam satu kelompok bersama penilai
  VIGNETTES: [
    {
      id: "V1",
      name: "Rina",
      title: 'Profil Kasus 1 — "Rina"',
      paragraphs: [
        "Setelah alat ukurnya tidak jadi dipilih kelompok, keterlibatan Rina sejak tahap awal cenderung setengah hati. Pada tahap penerjemahan, ia hanya meneruskan berkas ke penerjemah sekadarnya dan jarang memberi masukan saat sesi sintesis bersama Anda, Budi, dan Sari. Pada tahap <em>review</em> ahli, ia hanya membantu mengirim berkas ke satu orang ahli setelah diingatkan, tanpa ikut menelaah masukan ahli maupun menghitung CVI. Saat <em>cognitive interview</em>, jumlah responden yang ia wawancarai berada di bawah jatah yang disepakati dengan catatan yang minim, dan ia cenderung pasif ketika temuan wawancara dibahas. Menjelang UTS, bagian laporan yang ia kirimkan masih berupa draf mentah yang kurang rapi sehingga harus banyak diperbaiki rekan lain.",
        "Pada tahap pengumpulan data lapangan, Rina hanya menyebarkan kuesioner secara terbatas sehingga baru memenuhi sebagian kecil dari kuota respondennya. Memasuki tahap analisis data, rekan-rekan sekelompok tahu bahwa Rina paling cakap dalam analisis CFA sehingga kelompok cukup bergantung padanya. Rina memang menjalankan analisis CFA—bahkan sempat mencoba beberapa modifikasi dan model alternatif—tetapi model tidak kunjung <em>fit</em>. Kesulitan tersebut membuatnya semakin malas dan akhirnya mengerjakan tahap ini seadanya (terkesan kurang ikhlas) sambil meminta anggota kelompok lain ikut belajar sendiri tentang CFA.",
        "Saat presentasi progres di kelas, Rina menyusun bahan presentasi bagiannya seadanya. Ketika dosen mempertanyakan hasil analisis di depan kelas, Rina yang menjelaskan bagian CFA justru ikut mempertanyakan kelayakan alat ukur yang sedang diadaptasi kelompok. Solusi dan titik terang perbaikan model baru mulai terlihat setelah dosen memberikan arahan pada sesi presentasi tersebut. Setelahnya, Rina tetap menganalisis ulang CFA sesuai arahan revisi dosen serta menyusun interpretasi psikometri hasilnya untuk seluruh kelompok, namun tetap dikerjakan seadanya. Pada tahap penulisan draf artikel akhir, ia hanya menulis sebagian kecil dari porsinya dan membantu perapian teknis minor menjelang tenggat."
      ]
    },
    {
      id: "V2",
      name: "Budi",
      title: 'Profil Kasus 2 — "Budi"',
      paragraphs: [
        "Sama seperti Rina, alat ukur yang diadaptasi kelompok bukanlah alat ukur untuk tesis Budi. Namun sejak keputusan kelompok diambil, Budi tetap kooperatif dan menjalankan seluruh porsi tugasnya dengan tertib. Ia mengoordinasikan penerjemah yang dibagi kepadanya dan aktif memeriksa serta menyepakati hasil sintesis pada butir bagiannya. Pada tahap <em>review</em> ahli, ia menuntaskan pengurusan ahli bagiannya, membaca masukan ahli, dan ikut mengecek perhitungan CVI bersama tim. Saat <em>cognitive interview</em>, ia mewawancarai responden sesuai jatahnya dengan catatan yang lengkap serta menyampaikan temuannya dalam diskusi kelompok. Bagian laporan UTS yang menjadi jatahnya juga ia tulis secara rapi, lengkap, dan tepat waktu.",
        "Pada tahap pengumpulan data lapangan, Budi aktif menyebarkan alat ukur, namun belum memenuhi seluruh kuota responden yang menjadi bagiannya hingga tenggat waktu. Memasuki tahap analisis data, Budi memang kurang tertarik pada teknis pemodelan CFA sehingga ia lebih memilih berkontribusi dengan memeriksa dan merapikan data mentah sebelum dianalisis, lalu tetap hadir dan berdiskusi saat kelompok membahas <em>output</em> serta arahan perbaikan analisis dari dosen.",
        "Saat presentasi progres di kelas, Budi menyiapkan dan menyampaikan bagian presentasinya sendiri dengan jelas serta menuntaskan revisi dosen untuk bagian yang menjadi tanggung jawabnya saja. Pada tahap akhir, ia menulis seluruh bagian draf artikel akhir yang menjadi jatahnya secara memadai dan tepat waktu sesuai kesepakatan tim."
      ]
    },
    {
      id: "V3",
      name: "Sari",
      title: 'Profil Kasus 3 — "Sari"',
      paragraphs: [
        "Karena alat ukur yang diadaptasi adalah alat ukur untuk rencana tesisnya, Sari merasa bertanggung jawab penuh agar proyek berjalan baik bagi seluruh anggota kelompok. Sejak tahap penerjemahan, ia mengawal kelancaran seluruh proses <em>forward/backward translation</em> dan memimpin pemeriksaan kritis padanan konstruk serta budaya untuk seluruh butir. Pada tahap <em>review</em> ahli, Sari mengoordinasikan keseluruhan <em>expert panel</em>, menghitung sekaligus memverifikasi CVI, dan merumuskan daftar revisi butir menyeluruh dari semua masukan ahli. Saat <em>cognitive interview</em>, selain menuntaskan jatahnya, ia membantu mengambil tambahan responden ketika ada rekan yang kesulitan dan menyintesis seluruh temuan kelompok menjadi daftar perbaikan butir yang konkret. Setelah menuntaskan bagian laporan UTS-nya dengan rapi, ia juga menyunting dan menyatukan gaya bahasa keseluruhan naskah tim.",
        "Memasuki pengumpulan data lapangan, Sari memenuhi kuota respondennya lebih awal dan ikut menutup kekurangan kuota kelompok. Pada tahap analisis data, ketika model CFA yang dijalankan Rina tidak kunjung <em>fit</em>, Sari bersama Anda ikut mencoba mengutak-atik analisis untuk mencari jalan keluar meski tetap belum menemukan solusinya. Sari kemudian merangkum kendala analisis tersebut agar bisa dikonsultasikan di kelas, dan setelah Rina menjalankan ulang CFA serta menyusun interpretasinya berdasarkan arahan dosen, Sari ikut mengecek kesesuaian hasil akhirnya dengan keseluruhan laporan tim.",
        "Menjelang presentasi progres, Sari menyusun kerangka presentasi kelompok, aktif menjawab pertanyaan kritis dosen dan kelas dengan tenang—termasuk ketika muncul perdebatan soal kelayakan alat ukur di kelas—serta mengoordinasikan penuntasan seluruh revisi substantif dari dosen. Pada akhir semester, selain menuntaskan porsi penulisannya, Sari menyunting keseluruhan draf artikel akhir (abstrak, metode, hasil, diskusi, hingga sitasi) agar padu dan siap dikumpulkan sebagai satu naskah utuh."
      ]
    }
  ],

  // 4 Aspek Penilaian Secara Umum (0-5 Bintang)
  GENERAL_ASPECTS: [
    {
      id: "kontribusi",
      label: "Kontribusi (Contribution)",
      desc: "Besarnya sumbangan pekerjaan yang diberikan individu terhadap penyelesaian tugas kelompok."
    },
    {
      id: "kualitas",
      label: "Kualitas Pekerjaan (Quality of Work)",
      desc: "Mutu hasil pekerjaan individu berdasarkan ketelitian, kelengkapan, dan kesesuaiannya dengan tuntutan tugas."
    },
    {
      id: "ketepatan_waktu",
      label: "Ketepatan Waktu (Timeliness)",
      desc: "Konsistensi individu dalam menyelesaikan bagian pekerjaannya sesuai dengan tenggat yang disepakati."
    },
    {
      id: "kolaborasi",
      label: "Kolaborasi (Collaboration)",
      desc: "Kemampuan individu untuk berkoordinasi, mempertimbangkan masukan, dan bekerja secara konstruktif dengan anggota kelompok lainnya."
    }
  ],

  STAR_LABELS: {
    0: "Tidak Memadai / Nol",
    1: "Sangat Kurang",
    2: "Kurang",
    3: "Cukup",
    4: "Baik",
    5: "Sangat Baik"
  },

  // 8 Butir Rubrik Perilaku Spesifik (B1-B8, Skor 0-3, dengan awalan "Misalnya:")
  ITEMS: [
    {
      id: "B1",
      title: "Koordinasi Penerjemahan &amp; Sintesis",
      plainTitle: "Koordinasi Penerjemahan & Sintesis",
      options: [
        {
          score: 0,
          label: "Tidak berkontribusi",
          desc: "Misalnya: Tidak terlibat sama sekali dalam koordinasi penerjemah independen (<em>forward/backward</em>) maupun sintesis terjemahan."
        },
        {
          score: 1,
          label: "Kontribusi terbatas",
          desc: "Misalnya: Hadir saat diskusi sintesis atau meneruskan pesan penerjemah sekadarnya, tetapi tidak ikut memeriksa/membandingkan butir terjemahan."
        },
        {
          score: 2,
          label: "Kontribusi sesuai porsi",
          desc: "Misalnya: Menjalankan porsi koordinasi penerjemah yang dibagi kepadanya dan aktif memeriksa serta menyepakati hasil sintesis pada butir bagiannya."
        },
        {
          score: 3,
          label: "Kontribusi melampaui porsi",
          desc: "Misalnya: Mengawal kelancaran seluruh proses <em>forward/backward translation</em> serta memimpin pemeriksaan kritis padanan konstruk &amp; budaya untuk <strong>seluruh</strong> butir alat ukur."
        }
      ]
    },
    {
      id: "B2",
      title: "<em>Review</em> Ahli &amp; Perhitungan <em>Agreement</em> (CVI)",
      plainTitle: "Review Ahli & Perhitungan Agreement (CVI)",
      options: [
        {
          score: 0,
          label: "Tidak berkontribusi",
          desc: "Misalnya: Tidak terlibat dalam pengurusan <em>review</em> ahli, penelaahan masukan ahli, maupun perhitungan CVI."
        },
        {
          score: 1,
          label: "Kontribusi terbatas",
          desc: "Misalnya: Hanya ikut sebagian kecil tugas administratif (seperti mengirim berkas ke 1 ahli), tanpa ikut menelaah masukan ahli atau menghitung CVI."
        },
        {
          score: 2,
          label: "Kontribusi sesuai porsi",
          desc: "Misalnya: Menuntaskan bagiannya dalam mengurus <em>review</em> ahli, membaca masukan ahli, dan ikut mengecek perhitungan nilai kesepakatan (CVI)."
        },
        {
          score: 3,
          label: "Kontribusi melampaui porsi",
          desc: "Misalnya: Mengoordinasikan seluruh proses <em>expert panel</em>, menghitung &amp; memverifikasi CVI secara penuh, serta merumuskan revisi butir menyeluruh berdasarkan masukan semua ahli."
        }
      ]
    },
    {
      id: "B3",
      title: "<em>Cognitive Interview</em> &amp; Penelaahannya",
      plainTitle: "Cognitive Interview & Penelaahannya",
      options: [
        {
          score: 0,
          label: "Tidak berkontribusi",
          desc: "Misalnya: Tidak melakukan wawancara kognitif maupun ikut menelaah hasil wawancara kelompok."
        },
        {
          score: 1,
          label: "Kontribusi terbatas",
          desc: "Misalnya: Melakukan wawancara di bawah jatah yang disepakati (atau catatan sangat minim) dan pasif saat diskusi penelaahan hasil."
        },
        {
          score: 2,
          label: "Kontribusi sesuai porsi",
          desc: "Misalnya: Melakukan wawancara kognitif sesuai jatah respondennya dengan catatan lengkap, serta menyampaikan temuannya saat diskusi tim."
        },
        {
          score: 3,
          label: "Kontribusi melampaui porsi",
          desc: "Misalnya: Melakukan wawancara melebihi jatah (atau membantu rekan yang kesulitan responden) dan menyintesis seluruh temuan <em>cognitive interview</em> tim menjadi daftar perbaikan butir yang konkret."
        }
      ]
    },
    {
      id: "B4",
      title: "Penulisan Laporan UTS",
      plainTitle: "Penulisan Laporan UTS",
      options: [
        {
          score: 0,
          label: "Tidak berkontribusi",
          desc: "Misalnya: Tidak menulis bagian apa pun pada laporan tengah semester (UTS)."
        },
        {
          score: 1,
          label: "Kontribusi terbatas",
          desc: "Misalnya: Hanya menulis sebagian kecil dari porsinya atau menyerahkan draf mentah yang masih harus banyak diperbaiki rekan lain."
        },
        {
          score: 2,
          label: "Kontribusi sesuai porsi",
          desc: "Misalnya: Menulis seluruh bagian laporan UTS yang menjadi jatahnya secara rapi, lengkap, dan tepat waktu."
        },
        {
          score: 3,
          label: "Kontribusi melampaui porsi",
          desc: "Misalnya: Menuntaskan bagiannya dengan rapi <strong>sekaligus</strong> menyunting, menyatukan gaya bahasa, dan memfinalisasi keseluruhan naskah laporan UTS tim."
        }
      ]
    },
    {
      id: "B5",
      title: "Pengumpulan Data Lapangan",
      plainTitle: "Pengumpulan Data Lapangan",
      options: [
        {
          score: 0,
          label: "Tidak berkontribusi",
          desc: "Misalnya: Tidak ikut menyebarkan alat ukur dan tidak menyumbang responden sama sekali."
        },
        {
          score: 1,
          label: "Kontribusi terbatas",
          desc: "Misalnya: Menyebarkan alat ukur secara terbatas sehingga hanya memenuhi sebagian kecil dari kuota responden yang menjadi jatahnya."
        },
        {
          score: 2,
          label: "Kontribusi sesuai porsi",
          desc: "Misalnya: Aktif menyebarkan alat ukur hingga memenuhi seluruh kuota responden yang menjadi jatahnya tepat waktu."
        },
        {
          score: 3,
          label: "Kontribusi melampaui porsi",
          desc: "Misalnya: Memenuhi kuota responden melebihi jatahnya (menutup kekurangan rekan lain) <strong>atau</strong> sekaligus memeriksa dan membersihkan (<em>data cleaning</em>) keseluruhan data mentah kelompok."
        }
      ]
    },
    {
      id: "B6",
      title: "Analisis Statistik dan Model Pengukuran (CTT, Analisis Faktor, dan/atau Rasch model)",
      plainTitle: "Analisis Statistik dan Model Pengukuran (CTT, Analisis Faktor, dan/atau Rasch model)",
      options: [
        {
          score: 0,
          label: "Tidak berkontribusi",
          desc: "Misalnya: Tidak terlibat sama sekali dalam persiapan data, analisis model pengukuran, maupun diskusi hasilnya."
        },
        {
          score: 1,
          label: "Kontribusi terbatas",
          desc: "Misalnya: Hanya menyimak hasil akhir analisis model pengukuran (seperti CFA, ESEM, Rasch, atau IRT) yang dikerjakan teman tanpa ikut mengecek data atau memberi masukan saat interpretasi."
        },
        {
          score: 2,
          label: "Kontribusi sesuai porsi",
          desc: "Misalnya: Ikut menyiapkan/mengecek data dan aktif berdiskusi memaknai <em>output</em> analisis model pengukuran (<em>fit indices</em>, <em>loading</em>, atau parameter butir) pada bagian yang relevan."
        },
        {
          score: 3,
          label: "Kontribusi melampaui porsi",
          desc: "Misalnya: Menjalankan/memverifikasi langsung analisis model pengukuran (CFA, ESEM, Rasch model, dan/atau IRT, termasuk mengecek modifikasi/model alternatif) <strong>dan</strong> menyusun interpretasi psikometri lengkap untuk seluruh kelompok."
        }
      ]
    },
    {
      id: "B7",
      title: "Presentasi Progres Adaptasi &amp; Revisi Dosen",
      plainTitle: "Presentasi Progres Adaptasi & Revisi Dosen",
      options: [
        {
          score: 0,
          label: "Tidak berkontribusi",
          desc: "Misalnya: Tidak ikut menyiapkan presentasi progres, pasif/absen saat sesi kelas, dan tidak mengerjakan revisi dosen."
        },
        {
          score: 1,
          label: "Kontribusi terbatas",
          desc: "Misalnya: Hanya membacakan bagian salindia yang dibuat rekan lain atau hanya mengerjakan revisi teknis sangat minor."
        },
        {
          score: 2,
          label: "Kontribusi sesuai porsi",
          desc: "Misalnya: Menyiapkan dan menyampaikan bagian presentasinya sendiri dengan jelas serta menuntaskan revisi dosen untuk bagiannya."
        },
        {
          score: 3,
          label: "Kontribusi melampaui porsi",
          desc: "Misalnya: Menyusun kerangka presentasi tim, aktif menjawab pertanyaan kritis dosen/kelas untuk keseluruhan proyek, dan mengoordinasikan penuntasan seluruh revisi substantif dari dosen."
        }
      ]
    },
    {
      id: "B8",
      title: "Penulisan Draf Artikel Akhir",
      plainTitle: "Penulisan Draf Artikel Akhir",
      options: [
        {
          score: 0,
          label: "Tidak berkontribusi",
          desc: "Misalnya: Tidak menulis bagian apa pun pada draf artikel akhir kelompok."
        },
        {
          score: 1,
          label: "Kontribusi terbatas",
          desc: "Misalnya: Hanya menulis sebagian kecil dari jatahnya atau baru membantu perapian teknis minor (seperti daftar pustaka) menjelang tenggat."
        },
        {
          score: 2,
          label: "Kontribusi sesuai porsi",
          desc: "Misalnya: Menulis seluruh bagian draf artikel akhir yang menjadi jatahnya secara memadai dan tepat waktu."
        },
        {
          score: 3,
          label: "Kontribusi melampaui porsi",
          desc: "Misalnya: Menuntaskan bagiannya <strong>sekaligus</strong> menyunting keseluruhan draf artikel (keterpaduan abstrak–metode–hasil–diskusi dan sitasi) hingga siap dikumpulkan sebagai naskah utuh."
        }
      ]
    }
  ]
};
