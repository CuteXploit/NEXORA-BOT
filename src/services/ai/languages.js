// Kode/nama bahasa umum -> nama bahasa (untuk instruksi terjemahan).
const L = {
  id: 'Indonesian', indonesia: 'Indonesian', indo: 'Indonesian',
  en: 'English', inggris: 'English', english: 'English',
  ar: 'Arabic', arab: 'Arabic', zh: 'Chinese', mandarin: 'Chinese', cn: 'Chinese',
  ja: 'Japanese', jp: 'Japanese', jepang: 'Japanese',
  ko: 'Korean', korea: 'Korean',
  es: 'Spanish', spanyol: 'Spanish', fr: 'French', prancis: 'French',
  de: 'German', jerman: 'German', ru: 'Russian', rusia: 'Russian',
  pt: 'Portuguese', portugis: 'Portuguese', it: 'Italian', italia: 'Italian',
  nl: 'Dutch', belanda: 'Dutch', tr: 'Turkish', turki: 'Turkish',
  hi: 'Hindi', th: 'Thai', thai: 'Thai', vi: 'Vietnamese', vietnam: 'Vietnamese',
  ms: 'Malay', melayu: 'Malay', jv: 'Javanese', jawa: 'Javanese', su: 'Sundanese', sunda: 'Sundanese',
};

export function resolveLanguage(token) {
  return L[String(token ?? '').toLowerCase()] ?? null;
}
