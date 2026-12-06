// IndicTrans2 language codes for the 22 scheduled languages, plus English.
export const LANGUAGES = [
  { code: 'eng_Latn', name: 'English', native: 'English', speech: 'en-IN' },
  { code: 'asm_Beng', name: 'Assamese', native: 'অসমীয়া', speech: 'as-IN' },
  { code: 'ben_Beng', name: 'Bengali', native: 'বাংলা', speech: 'bn-IN' },
  { code: 'brx_Deva', name: 'Bodo', native: 'बड़ो', speech: 'hi-IN' },
  { code: 'doi_Deva', name: 'Dogri', native: 'डोगरी', speech: 'hi-IN' },
  { code: 'guj_Gujr', name: 'Gujarati', native: 'ગુજરાતી', speech: 'gu-IN' },
  { code: 'hin_Deva', name: 'Hindi', native: 'हिन्दी', speech: 'hi-IN' },
  { code: 'kan_Knda', name: 'Kannada', native: 'ಕನ್ನಡ', speech: 'kn-IN' },
  { code: 'kas_Arab', name: 'Kashmiri', native: 'کٲشُر', speech: 'ur-IN' },
  { code: 'kok_Deva', name: 'Konkani', native: 'कोंकणी', speech: 'mr-IN' },
  { code: 'mai_Deva', name: 'Maithili', native: 'मैथिली', speech: 'hi-IN' },
  { code: 'mal_Mlym', name: 'Malayalam', native: 'മലയാളം', speech: 'ml-IN' },
  { code: 'mni_Mtei', name: 'Manipuri', native: 'ꯃꯩꯇꯩꯂꯣꯟ', speech: 'en-IN' },
  { code: 'mar_Deva', name: 'Marathi', native: 'मराठी', speech: 'mr-IN' },
  { code: 'npi_Deva', name: 'Nepali', native: 'नेपाली', speech: 'ne-NP' },
  { code: 'ory_Orya', name: 'Odia', native: 'ଓଡ଼ିଆ', speech: 'or-IN' },
  { code: 'pan_Guru', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', speech: 'pa-IN' },
  { code: 'san_Deva', name: 'Sanskrit', native: 'संस्कृतम्', speech: 'hi-IN' },
  { code: 'sat_Olck', name: 'Santali', native: 'ᱥᱟᱱᱛᱟᱲᱤ', speech: 'en-IN' },
  { code: 'snd_Deva', name: 'Sindhi', native: 'सिन्धी', speech: 'hi-IN' },
  { code: 'tam_Taml', name: 'Tamil', native: 'தமிழ்', speech: 'ta-IN' },
  { code: 'tel_Telu', name: 'Telugu', native: 'తెలుగు', speech: 'te-IN' },
  { code: 'urd_Arab', name: 'Urdu', native: 'اردو', speech: 'ur-IN' }
];
export const langByCode = (c) => LANGUAGES.find((l) => l.code === c) ?? LANGUAGES[0];
