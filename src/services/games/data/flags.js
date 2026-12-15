// [kode ISO, ...jawaban yang diterima]. Emoji bendera dibuat dari kode negara.
export const flagEmoji = (iso) => [...iso.toUpperCase()].map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65)).join('');

export const FLAGS = [
  ['ID', 'indonesia'], ['MY', 'malaysia'], ['SG', 'singapura', 'singapore'], ['TH', 'thailand'], ['VN', 'vietnam'],
  ['PH', 'filipina', 'philippines'], ['JP', 'jepang', 'japan'], ['KR', 'korea selatan', 'korea', 'south korea'],
  ['CN', 'tiongkok', 'china', 'cina'], ['IN', 'india'], ['AU', 'australia'], ['NZ', 'selandia baru', 'new zealand'],
  ['US', 'amerika serikat', 'amerika', 'usa', 'as', 'united states'], ['GB', 'inggris', 'britania raya', 'united kingdom', 'uk'],
  ['FR', 'prancis', 'perancis', 'france'], ['DE', 'jerman', 'germany'], ['IT', 'italia', 'italy'], ['ES', 'spanyol', 'spain'],
  ['PT', 'portugal'], ['NL', 'belanda', 'netherlands', 'holland'], ['BR', 'brasil', 'brazil'], ['AR', 'argentina'],
  ['MX', 'meksiko', 'mexico'], ['CA', 'kanada', 'canada'], ['RU', 'rusia', 'russia'], ['TR', 'turki', 'turkiye', 'turkey'],
  ['SA', 'arab saudi', 'saudi arabia'], ['EG', 'mesir', 'egypt'], ['ZA', 'afrika selatan', 'south africa'],
  ['NG', 'nigeria'], ['KE', 'kenya'], ['MA', 'maroko', 'morocco'], ['PK', 'pakistan'], ['BD', 'bangladesh'],
  ['SE', 'swedia', 'sweden'], ['NO', 'norwegia', 'norway'], ['CH', 'swiss', 'switzerland'], ['BE', 'belgia', 'belgium'],
  ['GR', 'yunani', 'greece'], ['PL', 'polandia', 'poland'], ['UA', 'ukraina', 'ukraine'], ['IE', 'irlandia', 'ireland'],
  ['CU', 'kuba', 'cuba'], ['CL', 'cile', 'chile'], ['CO', 'kolombia', 'colombia'], ['PE', 'peru'],
  ['TL', 'timor leste', 'east timor'], ['BN', 'brunei', 'brunei darussalam'], ['KH', 'kamboja', 'cambodia'],
  ['LA', 'laos'], ['MM', 'myanmar', 'burma'], ['NP', 'nepal'], ['LK', 'sri lanka'], ['AE', 'uni emirat arab', 'uea', 'uae'],
  ['QA', 'qatar', 'katar'], ['IR', 'iran'], ['IQ', 'irak', 'iraq'],
].map(([iso, name, ...alt]) => ({ flag: flagEmoji(iso), name, answers: [name, ...alt] }));
