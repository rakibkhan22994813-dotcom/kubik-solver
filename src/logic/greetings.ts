import { ReligionType } from '../types/kubik';

export interface LanguageOption {
  name: string;
  nativeName: string;
  code: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { name: 'English', nativeName: 'English', code: 'en' },
  { name: 'Bengali', nativeName: 'বাংলা', code: 'bn' },
  { name: 'Banglish', nativeName: 'Banglish (Roman Bangla)', code: 'bn-BD' },
  { name: 'Arabic', nativeName: 'العربية', code: 'ar' },
  { name: 'Hindi', nativeName: 'हिन्दी', code: 'hi' },
  { name: 'Urdu', nativeName: 'اردو', code: 'ur' },
  { name: 'Indonesian', nativeName: 'Bahasa Indonesia', code: 'id' },
  { name: 'Malay', nativeName: 'Bahasa Melayu', code: 'ms' },
  { name: 'Turkish', nativeName: 'Türkçe', code: 'tr' },
  { name: 'Spanish', nativeName: 'Español', code: 'es' },
  { name: 'French', nativeName: 'Français', code: 'fr' },
  { name: 'German', nativeName: 'Deutsch', code: 'de' },
  { name: 'Italian', nativeName: 'Italiano', code: 'it' },
  { name: 'Portuguese', nativeName: 'Português', code: 'pt' },
  { name: 'Russian', nativeName: 'Русский', code: 'ru' },
  { name: 'Japanese', nativeName: '日本語', code: 'ja' },
  { name: 'Korean', nativeName: '한국어', code: 'ko' },
  { name: 'Chinese (Simplified)', nativeName: '简体中文', code: 'zh-CN' },
  { name: 'Chinese (Traditional)', nativeName: '繁體中文', code: 'zh-TW' },
  { name: 'Persian', nativeName: 'فارسی', code: 'fa' },
  { name: 'Pashto', nativeName: 'پښتو', code: 'ps' },
  { name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', code: 'pa' },
  { name: 'Tamil', nativeName: 'தமிழ்', code: 'ta' },
  { name: 'Telugu', nativeName: 'తెలుగు', code: 'te' },
  { name: 'Marathi', nativeName: 'मराठी', code: 'mr' },
  { name: 'Gujarati', nativeName: 'ગુજરાતી', code: 'gu' },
  { name: 'Kannada', nativeName: 'ಕನ್ನಡ', code: 'kn' },
  { name: 'Malayalam', nativeName: 'മലയാളം', code: 'ml' },
  { name: 'Odia', nativeName: 'ଓଡ଼ିଆ', code: 'or' },
  { name: 'Assamese', nativeName: 'অসমীয়া', code: 'as' },
  { name: 'Nepali', nativeName: 'नेपाली', code: 'ne' },
  { name: 'Sinhala', nativeName: 'සිංහල', code: 'si' },
  { name: 'Thai', nativeName: 'ไทย', code: 'th' },
  { name: 'Vietnamese', nativeName: 'Tiếng Việt', code: 'vi' },
  { name: 'Filipino', nativeName: 'Tagalog', code: 'fil' },
  { name: 'Swahili', nativeName: 'Kiswahili', code: 'sw' },
  { name: 'Dutch', nativeName: 'Nederlands', code: 'nl' },
  { name: 'Polish', nativeName: 'Polski', code: 'pl' },
  { name: 'Ukrainian', nativeName: 'Українська', code: 'uk' },
  { name: 'Greek', nativeName: 'Ελληνικά', code: 'el' },
  { name: 'Swedish', nativeName: 'Svenska', code: 'sv' },
  { name: 'Norwegian', nativeName: 'Norsk', code: 'nb' },
  { name: 'Danish', nativeName: 'Dansk', code: 'da' },
  { name: 'Finnish', nativeName: 'Suomi', code: 'fi' },
  { name: 'Hebrew', nativeName: 'עברית', code: 'he' },
  { name: 'Afrikaans', nativeName: 'Afrikaans', code: 'af' },
  { name: 'Albanian', nativeName: 'Shqip', code: 'sq' },
  { name: 'Amharic', nativeName: 'አማርኛ', code: 'am' },
  { name: 'Armenian', nativeName: 'Հայերեն', code: 'hy' },
  { name: 'Azerbaijani', nativeName: 'Azərbaycan dili', code: 'az' },
  { name: 'Basque', nativeName: 'Euskara', code: 'eu' },
  { name: 'Belarusian', nativeName: 'Беларуская', code: 'be' },
  { name: 'Bosnian', nativeName: 'Bosanski', code: 'bs' },
  { name: 'Bulgarian', nativeName: 'Български', code: 'bg' },
  { name: 'Burmese', nativeName: 'မြန်မာဘာသာ', code: 'my' },
  { name: 'Catalan', nativeName: 'Català', code: 'ca' },
  { name: 'Cebuano', nativeName: 'Sinugboanon', code: 'ceb' },
  { name: 'Croatian', nativeName: 'Hrvatski', code: 'hr' },
  { name: 'Czech', nativeName: 'Čeština', code: 'cs' },
  { name: 'Estonian', nativeName: 'Eesti', code: 'et' },
  { name: 'Galician', nativeName: 'Galego', code: 'gl' },
  { name: 'Georgian', nativeName: 'ქართული', code: 'ka' },
  { name: 'Hausa', nativeName: 'Hausa', code: 'ha' },
  { name: 'Hungarian', nativeName: 'Magyar', code: 'hu' },
  { name: 'Icelandic', nativeName: 'Íslenska', code: 'is' },
  { name: 'Igbo', nativeName: 'Asụsụ Igbo', code: 'ig' },
  { name: 'Irish', nativeName: 'Gaeilge', code: 'ga' },
  { name: 'Javanese', nativeName: 'Basa Jawa', code: 'jv' },
  { name: 'Kazakh', nativeName: 'Қазақ тілі', code: 'kk' },
  { name: 'Khmer', nativeName: 'ភាសាខ្មែរ', code: 'km' },
  { name: 'Kurdish', nativeName: 'Kurdî', code: 'ku' },
  { name: 'Kyrgyz', nativeName: 'Кыргызча', code: 'ky' },
  { name: 'Lao', nativeName: 'ພາສາລາວ', code: 'lo' },
  { name: 'Latvian', nativeName: 'Latviešu', code: 'lv' },
  { name: 'Lithuanian', nativeName: 'Lietuvių', code: 'lt' },
  { name: 'Luxembourgish', nativeName: 'Lëtzebuergesch', code: 'lb' },
  { name: 'Macedonian', nativeName: 'Македонски', code: 'mk' },
  { name: 'Malagasy', nativeName: 'Malagasy', code: 'mg' },
  { name: 'Maltese', nativeName: 'Malti', code: 'mt' },
  { name: 'Maori', nativeName: 'Te Reo Māori', code: 'mi' },
  { name: 'Mongolian', nativeName: 'Монгол', code: 'mn' },
  { name: 'Romanian', nativeName: 'Română', code: 'ro' },
  { name: 'Serbian', nativeName: 'Српски', code: 'sr' },
  { name: 'Sindhi', nativeName: 'سنڌي', code: 'sd' },
  { name: 'Slovak', nativeName: 'Slovenčina', code: 'sk' },
  { name: 'Slovenian', nativeName: 'Slovenščina', code: 'sl' },
  { name: 'Somali', nativeName: 'Soomaali', code: 'so' },
  { name: 'Sundanese', nativeName: 'Basa Sunda', code: 'su' },
  { name: 'Tajik', nativeName: 'Тоҷикӣ', code: 'tg' },
  { name: 'Tatar', nativeName: 'Татарча', code: 'tt' },
  { name: 'Turkmen', nativeName: 'Türkmençe', code: 'tk' },
  { name: 'Uzbek', nativeName: 'Oʻzbekcha', code: 'uz' },
  { name: 'Welsh', nativeName: 'Cymraeg', code: 'cy' },
  { name: 'Xhosa', nativeName: 'isiXhosa', code: 'xh' },
  { name: 'Yoruba', nativeName: 'Èdè Yorùbá', code: 'yo' },
  { name: 'Zulu', nativeName: 'isiZulu', code: 'zu' },
  { name: 'Sylheti', nativeName: 'ꠍꠤꠟꠐꠤ / সিলেটি', code: 'syl' },
  { name: 'Chittagonian', nativeName: 'চাঁটগাঁইয়া', code: 'ctg' },
  { name: 'Rohingya', nativeName: 'Ruáingga', code: 'rhg' },
  { name: 'Bhojpuri', nativeName: 'भोजपुरी', code: 'bho' },
  { name: 'Maithili', nativeName: 'मैथिली', code: 'mai' },
  { name: 'Magahi', nativeName: 'मगही', code: 'mag' },
  { name: 'Rajasthani', nativeName: 'राजस्थानी', code: 'raj' },
  { name: 'Santali', nativeName: 'ᱥᱟᱱᱛᱟᱲᱤ', code: 'sat' },
  { name: 'Dogri', nativeName: 'डोगरी', code: 'doi' },
  { name: 'Konkani', nativeName: 'कोंकणी', code: 'kok' },
  { name: 'Manipuri (Meitei)', nativeName: 'মৈতৈলোন্', code: 'mni' },
  { name: 'Kashmiri', nativeName: 'कॉशुर / کٲشُر', code: 'ks' },
  { name: 'Sanskrit', nativeName: 'संस्कृतम्', code: 'sa' },
  { name: 'Divehi', nativeName: 'ދިވެހި', code: 'dv' },
  { name: 'Dzongkha', nativeName: 'རྫོང་ཁ', code: 'dz' },
  { name: 'Tibetan', nativeName: 'བོད་སྐད', code: 'bo' },
  { name: 'Uyghur', nativeName: 'ئۇيغۇرچە', code: 'ug' },
  { name: 'Tigrinya', nativeName: 'ትግርኛ', code: 'ti' },
  { name: 'Oromo', nativeName: 'Afaan Oromoo', code: 'om' },
  { name: 'Kinyarwanda', nativeName: 'Ikinyarwanda', code: 'rw' },
  { name: 'Kirundi', nativeName: 'Ikirundi', code: 'rn' },
  { name: 'Shona', nativeName: 'chiShona', code: 'sn' },
  { name: 'Chichewa', nativeName: 'Chichewa', code: 'ny' },
  { name: 'Luganda', nativeName: 'Oluganda', code: 'lg' },
  { name: 'Wolof', nativeName: 'Wolof', code: 'wo' },
  { name: 'Fulah', nativeName: 'Fulfulde', code: 'ff' },
  { name: 'Bambara', nativeName: 'Bamanankan', code: 'bm' },
  { name: 'Akan (Twi)', nativeName: 'Twi', code: 'ak' },
  { name: 'Lingala', nativeName: 'Lingála', code: 'ln' },
  { name: 'Tsonga', nativeName: 'Xitsonga', code: 'ts' },
  { name: 'Tswana', nativeName: 'Setswana', code: 'tn' },
  { name: 'Sesotho', nativeName: 'Sesotho', code: 'st' },
  { name: 'Sepedi', nativeName: 'Sepedi', code: 'nso' },
  { name: 'Quechua', nativeName: 'Runa Simi', code: 'qu' },
  { name: 'Guarani', nativeName: 'Avañeʼẽ', code: 'gn' },
  { name: 'Aymara', nativeName: 'Aymar Aru', code: 'ay' },
  { name: 'Haitian Creole', nativeName: 'Kreyòl Ayisyen', code: 'ht' },
  { name: 'Samoan', nativeName: 'Gagana Sāmoa', code: 'sm' },
  { name: 'Tongan', nativeName: 'Lea Fakatonga', code: 'to' },
  { name: 'Fijian', nativeName: 'Vosa Vakaviti', code: 'fj' },
  { name: 'Hawaiian', nativeName: 'ʻŌlelo Hawaiʻi', code: 'haw' },
  { name: 'Scots Gaelic', nativeName: 'Gàidhlig', code: 'gd' },
  { name: 'Corsican', nativeName: 'Corsu', code: 'co' },
  { name: 'Frisian', nativeName: 'Frysk', code: 'fy' },
  { name: 'Esperanto', nativeName: 'Esperanto', code: 'eo' },
  { name: 'Latin', nativeName: 'Latina', code: 'la' },
];

export const COUNTRIES: string[] = [
  'Bangladesh',
  'United States',
  'United Kingdom',
  'Saudi Arabia',
  'United Arab Emirates',
  'India',
  'Pakistan',
  'Indonesia',
  'Malaysia',
  'Turkey',
  'Egypt',
  'Canada',
  'Germany',
  'France',
  'Spain',
  'Italy',
  'Japan',
  'South Korea',
  'China',
  'Australia',
  'Brazil',
  'Mexico',
  'Argentina',
  'Russia',
  'Ukraine',
  'Poland',
  'Netherlands',
  'Sweden',
  'Norway',
  'Switzerland',
  'Singapore',
  'Nepal',
  'Sri Lanka',
  'Thailand',
  'Vietnam',
  'Philippines',
  'Nigeria',
  'Kenya',
  'South Africa',
  'Morocco',
  'Iran',
  'Afghanistan',
  'Kazakhstan',
  'Uzbekistan',
  'Other',
];

export const MONTH_NAMES: Array<{ value: number; name: string; short: string }> = [
  { value: 1, name: 'January', short: 'Jan' },
  { value: 2, name: 'February', short: 'Feb' },
  { value: 3, name: 'March', short: 'Mar' },
  { value: 4, name: 'April', short: 'Apr' },
  { value: 5, name: 'May', short: 'May' },
  { value: 6, name: 'June', short: 'Jun' },
  { value: 7, name: 'July', short: 'Jul' },
  { value: 8, name: 'August', short: 'Aug' },
  { value: 9, name: 'September', short: 'Sep' },
  { value: 10, name: 'October', short: 'Oct' },
  { value: 11, name: 'November', short: 'Nov' },
  { value: 12, name: 'December', short: 'Dec' },
];

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getDaysInMonth(month: number, year?: number): number {
  if (month === 2) {
    if (year && Number.isFinite(year) && year >= 1900) {
      return isLeapYear(year) ? 29 : 28;
    }
    return 29;
  }
  if (month === 4 || month === 6 || month === 9 || month === 11) {
    return 30;
  }
  return 31;
}

export function parseDdMmYyyyParts(dobIso: string): {
  day: string;
  month: string;
  year: string;
} {
  if (!dobIso || !/^\d{4}-\d{1,2}-\d{1,2}$/.test(dobIso)) {
    return { day: '', month: '', year: '' };
  }
  const [y, m, d] = dobIso.split('-');
  return {
    day: String(Number(d)),
    month: String(Number(m)),
    year: y,
  };
}

export function buildIsoDateFromParts(
  dayStr: string,
  monthStr: string,
  yearStr: string,
  referenceDate: Date = new Date()
): { iso: string | null; error: string } {
  const yClean = yearStr.trim();
  if (!dayStr || !monthStr || !yClean) {
    return { iso: null, error: '' };
  }
  if (!/^\d{4}$/.test(yClean)) {
    return { iso: null, error: 'Enter a 4-digit birth year (e.g. 2002).' };
  }
  const day = Number(dayStr);
  const month = Number(monthStr);
  const year = Number(yClean);
  const currentYear = referenceDate.getFullYear();

  if (year < 1905 || year > currentYear) {
    return { iso: null, error: `Birth year must be between 1905 and ${currentYear}.` };
  }
  if (month < 1 || month > 12) {
    return { iso: null, error: 'Select a valid month (January–December).' };
  }
  const maxDay = getDaysInMonth(month, year);
  if (day < 1 || day > maxDay) {
    const monthLabel = MONTH_NAMES[month - 1]?.name ?? 'Selected month';
    return { iso: null, error: `${monthLabel} ${year} has only ${maxDay} days.` };
  }
  const iso = `${String(year)}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const candidate = new Date(year, month - 1, day);
  if (candidate.getTime() > referenceDate.getTime()) {
    return { iso: null, error: 'Birth date cannot be in the future.' };
  }
  return { iso, error: '' };
}

const MUSLIM_GREETINGS: Record<string, string> = {
  English: 'Assalamu Alaikum',
  Bengali: 'আসসালামু আলাইকুম',
  Banglish: 'Assalamu Alaikum',
  Arabic: 'السلام عليكم',
  Hindi: 'अस्सलामु अलैकुम',
  Urdu: 'السلام علیکم',
  Indonesian: 'Assalamualaikum',
  Malay: 'Assalamualaikum',
  Turkish: 'Selamün Aleyküm',
  Spanish: 'As-salamu alaykum',
  French: 'As-salamu alaykum',
  German: 'As-salamu alaykum',
  Italian: 'As-salamu alaykum',
  Portuguese: 'As-salamu alaykum',
  Russian: 'Ассаляму алейкум',
  Japanese: 'アッサラーム・アライクム',
  Korean: '아살라무 알라이쿰',
  'Chinese (Simplified)': '赛俩目',
  'Chinese (Traditional)': '賽倆目',
  Persian: 'سلام علیکم',
  Pashto: 'السلام علیکم',
  Punjabi: 'ਅੱਸਲਾਮੁ ਅਲੈਕੁਮ',
  Tamil: 'அஸ்ஸலாமு அலைக்கும்',
  Telugu: 'అస్సలాము అలైకుమ్',
  Marathi: 'अस्सलामु अलैकुम',
  Gujarati: 'અસ્સલામુ અલૈકુમ',
  Kannada: 'ಅಸ್ಸಲಾಮು ಅಲೈಕುಮ್',
  Malayalam: 'അസ്സലാമു അലൈക്കും',
  Odia: 'ଅସଲାମୁ ଆଲାଇକୁମ୍',
  Assamese: 'আসসালামু আলাইকুম',
  Nepali: 'अस्सलामु अलैकुम',
  Sinhala: 'අස්සලාමු අලෛකුම්',
  Thai: 'อัสสลามุอะลัยกุม',
  Vietnamese: 'Assalamu Alaikum',
  Filipino: 'Assalamu Alaikum',
  Swahili: 'As-salamu alaykum',
  Dutch: 'As-salamu alaykum',
  Polish: 'As-salamu alaykum',
  Ukrainian: 'Ассаляму алейкум',
  Greek: 'Ασ-σαλάμου αλέικουμ',
  Swedish: 'As-salamu alaykum',
  Norwegian: 'As-salamu alaykum',
  Danish: 'As-salamu alaykum',
  Finnish: 'As-salamu alaykum',
  Hebrew: 'א-סלאם עליכום',
  Azerbaijani: 'Əssəlamu əleykum',
  Bosnian: 'Selam alejkum',
  Albanian: 'Selam alejkum',
  Hausa: 'Assalamu Alaikum',
  Kazakh: 'Ассалаумағалейкум',
  Kurdish: 'Silav û rêz',
  Kyrgyz: 'Ассалоому алейкум',
  Sindhi: 'اسلام عليڪم',
  Somali: 'Assalamu Calaykum',
  Tajik: 'Ассалому алайкум',
  Tatar: 'Әссәламү галәйкүм',
  Turkmen: 'Essalawmaleýkim',
  Uzbek: 'Assalomu alaykum',
};

const NAMASKAR_GREETINGS: Record<string, string> = {
  English: 'Namaskar',
  Bengali: 'নমস্কার',
  Arabic: 'ناماسكار',
  Hindi: 'नमस्कार',
  Urdu: 'نمسکار',
  Indonesian: 'Namaskar',
  Malay: 'Namaskar',
  Turkish: 'Namaskar',
  Spanish: 'Namaskar',
  French: 'Namaskar',
  German: 'Namaskar',
  Italian: 'Namaskar',
  Portuguese: 'Namaskar',
  Russian: 'Намаскар',
  Japanese: 'ナマスカー',
  Korean: '나마스카르',
  'Chinese (Simplified)': '合十礼 (Namaskar)',
  'Chinese (Traditional)': '合十禮 (Namaskar)',
  Persian: 'ناماسکار',
  Pashto: 'نمسکار',
  Punjabi: 'ਨਮਸਕਾਰ',
  Tamil: 'நமஸ்காரம்',
  Telugu: 'నమస్కారం',
  Marathi: 'नमस्कार',
  Gujarati: 'નમસ્કાર',
  Kannada: 'ನಮಸ್ಕಾರ',
  Malayalam: 'നമസ്കാരം',
  Odia: 'ନମସ୍କାର',
  Assamese: 'নমস্কাৰ',
  Nepali: 'नमस्कार',
  Sinhala: 'ආයුබෝවන් / නමස්කාර',
  Thai: 'สวัสดี (Namaskar)',
  Vietnamese: 'Namaskar',
  Filipino: 'Namaskar',
  Swahili: 'Namaskar',
  Dutch: 'Namaskar',
  Polish: 'Namaskar',
  Ukrainian: 'Намаскар',
  Greek: 'Ναμασκάρ',
  Swedish: 'Namaskar',
  Norwegian: 'Namaskar',
  Danish: 'Namaskar',
  Finnish: 'Namaskar',
  Hebrew: 'נמסקר',
  Burmese: 'မင်္ဂလာပါ',
  Khmer: 'សួស្តី',
  Lao: 'ສະບາຍດີ',
  Mongolian: 'Сайн байна уу',
};

const HELLO_GREETINGS: Record<string, string> = {
  English: 'Hello',
  Bengali: 'হ্যালো',
  Arabic: 'مرحباً',
  Hindi: 'हैलो',
  Urdu: 'ہیلو',
  Indonesian: 'Halo',
  Malay: 'Hai',
  Turkish: 'Merhaba',
  Spanish: 'Hola',
  French: 'Bonjour',
  German: 'Hallo',
  Italian: 'Ciao',
  Portuguese: 'Olá',
  Russian: 'Привет',
  Japanese: 'こんにちは',
  Korean: '안녕하세요',
  'Chinese (Simplified)': '你好',
  'Chinese (Traditional)': '你好',
  Persian: 'سلام',
  Pashto: 'سلام',
  Punjabi: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ',
  Tamil: 'வணக்கம்',
  Telugu: 'హలో',
  Marathi: 'हॅलो',
  Gujarati: 'નમસ્તે',
  Kannada: 'ನಮಸ್ಕಾರ',
  Malayalam: 'ഹലോ',
  Odia: 'ନମସ୍କାର',
  Assamese: 'নমস্কাৰ',
  Nepali: 'नमस्ते',
  Sinhala: 'ආයුබෝවන්',
  Thai: 'สวัสดี',
  Vietnamese: 'Xin chào',
  Filipino: 'Kumusta',
  Swahili: 'Jambo',
  Dutch: 'Hallo',
  Polish: 'Cześć',
  Ukrainian: 'Привіт',
  Greek: 'Γεια σας',
  Swedish: 'Hej',
  Norwegian: 'Hei',
  Danish: 'Hej',
  Finnish: 'Hei',
  Hebrew: 'שלום',
  Afrikaans: 'Hallo',
  Albanian: 'Përshëndetje',
  Amharic: 'ሰላም',
  Armenian: 'Բարև',
  Azerbaijani: 'Salam',
  Basque: 'Kaixo',
  Belarusian: 'Прывітанне',
  Bosnian: 'Zdravo',
  Bulgarian: 'Здравейте',
  Burmese: 'မင်္ဂလာပါ',
  Catalan: 'Hola',
  Cebuano: 'Kumusta',
  Croatian: 'Bok',
  Czech: 'Ahoj',
  Estonian: 'Tere',
  Galician: 'Ola',
  Georgian: 'გამარჯობა',
  Hausa: 'Sannu',
  Hungarian: 'Szia',
  Icelandic: 'Halló',
  Igbo: 'Ndewo',
  Irish: 'Dia dhuit',
  Javanese: 'Halo',
  Kazakh: 'Сәлем',
  Khmer: 'សួស្តី',
  Kurdish: 'Silav',
  Kyrgyz: 'Салам',
  Lao: 'ສະບາຍດີ',
  Latvian: 'Sveiki',
  Lithuanian: 'Labas',
  Luxembourgish: 'Moien',
  Macedonian: 'Здраво',
  Malagasy: 'Salama',
  Maltese: 'Bongu',
  Maori: 'Kia ora',
  Mongolian: 'Сайн уу',
  Romanian: 'Salut',
  Serbian: 'Здраво',
  Sindhi: 'سلام',
  Slovak: 'Ahoj',
  Slovenian: 'Živjo',
  Somali: 'Salaam',
  Sundanese: 'Halo',
  Tajik: 'Салом',
  Tatar: 'Сәлам',
  Turkmen: 'Salam',
  Uzbek: 'Salom',
  Welsh: 'Helo',
  Xhosa: 'Molo',
  Yoruba: 'Pẹlẹ o',
  Zulu: 'Sawubona',
};

const WELCOME_PHRASES: Record<string, string> = {
  English: 'Welcome to KUBIK Arena',
  Bengali: 'কুবিক এরিনায় স্বাগতম',
  Banglish: 'KUBIK Arena-te Shagotom',
  Arabic: 'أهلاً بك في ساحة كيوبيك',
  Hindi: 'क्यूबिक एरीना में आपका स्वागत है',
  Urdu: 'کیوبک ایرینا میں خوش آمدید',
  Indonesian: 'Selamat datang di Arena KUBIK',
  Malay: 'Selamat datang ke Arena KUBIK',
  Turkish: 'KUBIK Arenasına Hoş Geldiniz',
  Spanish: 'Bienvenido a la Arena KUBIK',
  French: 'Bienvenue dans l’arène KUBIK',
  German: 'Willkommen in der KUBIK Arena',
  Italian: 'Benvenuto nell’Arena KUBIK',
  Portuguese: 'Bem-vindo à Arena KUBIK',
  Russian: 'Добро пожаловать на арену KUBIK',
  Japanese: 'KUBIKアリーナへようこそ',
  Korean: 'KUBIK 아레나에 오신 것을 환영합니다',
  'Chinese (Simplified)': '欢迎来到 KUBIK 竞技场',
  'Chinese (Traditional)': '歡迎來到 KUBIK 競技場',
  Persian: 'به میدان کوبیک خوش آمدید',
  Pashto: 'کوبیک ارینا ته ښه راغلاست',
  Punjabi: 'KUBIK ਅਰੀਨਾ ਵਿੱਚ ਜੀ ਆਇਆਂ ਨੂੰ',
  Tamil: 'KUBIK அரங்கத்திற்கு வரவேற்கிறோம்',
  Telugu: 'KUBIK అరీనాకు స్వాగతం',
  Marathi: 'KUBIK अरीनामध्ये आपले स्वागत आहे',
  Gujarati: 'KUBIK એરેનામાં આપનું સ્વાગત છે',
  Kannada: 'KUBIK ಅರೇನಾಗೆ ಸ್ವಾಗತ',
  Malayalam: 'KUBIK അരീനയിലേക്ക് സ്വാഗതം',
  Odia: 'KUBIK ଏରିନାକୁ ସ୍ୱାଗତ',
  Assamese: 'KUBIK এৰিনালৈ স্বাগতম',
  Nepali: 'KUBIK एरिनामा स्वागत छ',
  Sinhala: 'KUBIK ක්‍රීඩාංගනයට සාදරයෙන් පිළිගනිමු',
  Thai: 'ยินดีต้อนรับสู่สนาม KUBIK',
  Vietnamese: 'Chào mừng đến với Đấu trường KUBIK',
  Filipino: 'Maligayang pagdating sa KUBIK Arena',
  Swahili: 'Karibu kwenye Uwanja wa KUBIK',
  Dutch: 'Welkom in de KUBIK Arena',
  Polish: 'Witamy na Arenie KUBIK',
  Ukrainian: 'Ласкаво просимо на арену KUBIK',
  Greek: 'Καλώς ήρθατε στην Αρένα KUBIK',
  Swedish: 'Välkommen till KUBIK Arena',
  Norwegian: 'Velkommen til KUBIK Arena',
  Danish: 'Velkommen til KUBIK Arena',
  Finnish: 'Tervetuloa KUBIK Areenalle',
  Hebrew: 'ברוכים הבאים לזירת KUBIK',
  Czech: 'Vítejte v KUBIK Aréně',
  Hungarian: 'Üdvözlünk a KUBIK Arénában',
  Romanian: 'Bun venit în Arena KUBIK',
  Azerbaijani: 'KUBIK Arenasına xoş gəlmisiniz',
  Kazakh: 'KUBIK аренасына қош келдіңіз',
  Uzbek: 'KUBIK Arenasiga xush kelibsiz',
  Georgian: 'კეთილი იყოს თქვენი მობრძანება KUBIK არენაზე',
  Armenian: 'Բարի գալուստ KUBIK արենա',
  Maori: 'Nau mai ki te KUBIK Arena',
  Welsh: 'Croeso i Arena KUBIK',
  Zulu: 'Siyakwamukela e-KUBIK Arena',
};

export function calculateAgeFromDob(dobString: string, referenceDate: Date = new Date()): number {
  if (!dobString) return 0;
  const parts = dobString.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return 0;
  const [year, month, day] = parts;
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) return 0;

  let age = referenceDate.getFullYear() - year;
  const refMonth = referenceDate.getMonth() + 1;
  const refDay = referenceDate.getDate();
  if (refMonth < month || (refMonth === month && refDay < day)) {
    age--;
  }
  return Math.max(0, Math.min(130, age));
}

export function getReligiousGreeting(
  religion: ReligionType,
  language: string,
  playerName: string
): { salutation: string; fullGreeting: string; welcomeLine: string } {
  let salutation: string;
  if (religion === 'Islam') {
    salutation = MUSLIM_GREETINGS[language] ?? MUSLIM_GREETINGS.English;
  } else if (religion === 'Hinduism' || religion === 'Buddhism') {
    salutation = NAMASKAR_GREETINGS[language] ?? NAMASKAR_GREETINGS.English;
  } else {
    salutation = HELLO_GREETINGS[language] ?? HELLO_GREETINGS.English;
  }

  const safeName = playerName.trim() || 'Solver';
  const welcomeLine = WELCOME_PHRASES[language] ?? WELCOME_PHRASES.English;

  return {
    salutation,
    fullGreeting: `${salutation}, ${safeName}`,
    welcomeLine,
  };
}
