// Kosakata untuk Acak Kata dan Hangman: { w: kata (huruf kecil a-z, tanpa spasi), c: kategori (petunjuk) }.
const w = (c, ...words) => words.map((x) => ({ w: x, c }));

export const WORDS = [
  ...w('hewan', 'harimau', 'gajah', 'jerapah', 'kelinci', 'kucing', 'kambing', 'buaya', 'penguin', 'bebek', 'monyet', 'burung', 'kerbau', 'kancil'),
  ...w('buah', 'pisang', 'mangga', 'durian', 'semangka', 'jeruk', 'nanas', 'kelapa', 'pepaya', 'rambutan', 'manggis', 'salak', 'anggur', 'stroberi', 'alpukat'),
  ...w('makanan', 'rendang', 'bakso', 'martabak', 'lontong', 'ketupat', 'sambal', 'kerupuk', 'tempe', 'siomay', 'batagor', 'gorengan', 'pempek'),
  ...w('benda', 'televisi', 'kulkas', 'payung', 'sepatu', 'jendela', 'lemari', 'kacamata', 'sepeda', 'komputer', 'telepon', 'gitar', 'bantal', 'sendok', 'gunting', 'penggaris', 'pensil'),
  ...w('tempat', 'sekolah', 'pasar', 'bandara', 'stasiun', 'pelabuhan', 'perpustakaan', 'museum', 'pantai', 'gunung', 'sungai', 'hutan', 'danau'),
  ...w('profesi', 'dokter', 'petani', 'nelayan', 'polisi', 'pilot', 'arsitek', 'pelukis', 'penyanyi', 'tentara', 'pedagang'),
  ...w('alam', 'pelangi', 'matahari', 'bintang', 'petir', 'gempa', 'banjir', 'badai', 'hujan', 'embun', 'kabut'),
  ...w('teknologi', 'internet', 'laptop', 'keyboard', 'aplikasi', 'baterai', 'password', 'website', 'printer', 'ponsel', 'jaringan'),
];

// Tebakan 5 huruf untuk Wordle.
export const WORDLE_WORDS = [
  'bunga', 'kursi', 'jalan', 'rumah', 'pagar', 'batik', 'mobil', 'motor', 'kapal', 'sawah', 'hutan', 'danau', 'pulau',
  'hujan', 'angin', 'petir', 'bulan', 'malam', 'siang', 'minum', 'makan', 'tempe', 'cabai', 'tomat', 'jeruk', 'nanas',
  'papan', 'kelas', 'murid', 'siswa', 'sains', 'buaya', 'gajah', 'singa', 'bebek', 'tikus', 'domba', 'angsa', 'semut',
  'lebah', 'garam', 'tinta', 'musik', 'piano', 'gitar', 'radio', 'layar', 'kabel', 'pulsa', 'pesan', 'surat',
  'pintu', 'dapur', 'kamar', 'garpu', 'gelas', 'panci', 'wajan', 'jaket', 'sabun', 'sikat', 'kasur', 'lampu', 'kipas',
  'cinta', 'sedih', 'marah', 'takut', 'bodoh', 'lemah', 'cepat', 'besar', 'kecil', 'panas', 'basah', 'kotor', 'indah',
  'benar', 'salah', 'mudah', 'sulit', 'murah', 'mahal', 'ramai', 'dekat', 'depan', 'kanan', 'bawah', 'merah', 'putih',
  'hitam', 'hijau', 'tujuh', 'bukan', 'tidak', 'wajah', 'telur',
];
