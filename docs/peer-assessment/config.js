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
  siteTitle: "Peer Assessment Proyek Kelompok",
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
      id: "2027-s1-konstruksi-tes",
      label: "2027 — S1 — Konstruksi Tes dan Penyusunan Skala Psikologi",
      semester: "2027",
      program: "S1",
      course: "Konstruksi Tes dan Penyusunan Skala Psikologi",
      active: false,
      inactiveMessage: "Formulir untuk kelas ini belum dibuka.",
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
      title: "Analisis Model Pengukuran (CFA, ESEM, Rasch model, dan/atau IRT) &amp; Interpretasi",
      plainTitle: "Analisis Model Pengukuran (CFA, ESEM, Rasch model, dan/atau IRT) & Interpretasi",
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
      title: "Presentasi Progres &amp; Revisi Dosen",
      plainTitle: "Presentasi Progres & Revisi Dosen",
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
