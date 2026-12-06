(function () {
  const WORLD_GEO_DATA = [
    {
      country: "India",
      dialCode: "+91",
      states: [
        "Andaman and Nicobar Islands", "Andhra Pradesh", "Arunachal Pradesh", "Assam",
        "Bihar", "Chandigarh", "Chhattisgarh", "Dadra and Nagar Haveli and Daman and Diu",
        "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jammu and Kashmir",
        "Jharkhand", "Karnataka", "Kerala", "Ladakh", "Lakshadweep", "Madhya Pradesh",
        "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
        "Puducherry", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
        "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal"
      ]
    },
    {
      country: "United States",
      dialCode: "+1",
      states: [
        "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado",
        "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho",
        "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana",
        "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi",
        "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey",
        "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio",
        "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina",
        "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia",
        "Washington", "West Virginia", "Wisconsin", "Wyoming"
      ]
    },
    {
      country: "United Kingdom",
      dialCode: "+44",
      states: ["England", "Scotland", "Wales", "Northern Ireland"]
    },
    {
      country: "Canada",
      dialCode: "+1",
      states: [
        "Alberta", "British Columbia", "Manitoba", "New Brunswick",
        "Newfoundland and Labrador", "Northwest Territories", "Nova Scotia",
        "Nunavut", "Ontario", "Prince Edward Island", "Quebec", "Saskatchewan", "Yukon"
      ]
    },
    {
      country: "Australia",
      dialCode: "+61",
      states: [
        "Australian Capital Territory", "New South Wales", "Northern Territory",
        "Queensland", "South Australia", "Tasmania", "Victoria", "Western Australia"
      ]
    },
    {
      country: "Germany",
      dialCode: "+49",
      states: [
        "Baden-Wuerttemberg", "Bavaria", "Berlin", "Brandenburg", "Bremen",
        "Hamburg", "Hesse", "Lower Saxony", "Mecklenburg-Vorpommern",
        "North Rhine-Westphalia", "Rhineland-Palatinate", "Saarland",
        "Saxony", "Saxony-Anhalt", "Schleswig-Holstein", "Thuringia"
      ]
    },
    {
      country: "France",
      dialCode: "+33",
      states: [
        "Auvergne-Rhone-Alpes", "Bourgogne-Franche-Comte", "Brittany",
        "Centre-Val de Loire", "Corsica", "Grand Est", "Hauts-de-France",
        "Ile-de-France", "Normandy", "Nouvelle-Aquitaine", "Occitanie",
        "Pays de la Loire", "Provence-Alpes-Cote d'Azur"
      ]
    },
    {
      country: "Japan",
      dialCode: "+81",
      states: [
        "Hokkaido", "Aomori", "Iwate", "Miyagi", "Akita", "Yamagata", "Fukushima",
        "Ibaraki", "Tochigi", "Gunma", "Saitama", "Chiba", "Tokyo", "Kanagawa",
        "Niigata", "Toyama", "Ishikawa", "Fukui", "Yamanashi", "Nagano", "Gifu",
        "Shizuoka", "Aichi", "Mie", "Shiga", "Kyoto", "Osaka", "Hyogo", "Nara",
        "Wakayama", "Tottori", "Shimane", "Okayama", "Hiroshima", "Yamaguchi",
        "Tokushima", "Kagawa", "Ehime", "Kochi", "Fukuoka", "Saga", "Nagasaki",
        "Kumamoto", "Oita", "Miyazaki", "Kagoshima", "Okinawa"
      ]
    },
    {
      country: "Singapore",
      dialCode: "+65",
      states: ["Central Region", "East Region", "North Region", "North-East Region", "West Region"]
    },
    {
      country: "United Arab Emirates",
      dialCode: "+971",
      states: ["Abu Dhabi", "Ajman", "Dubai", "Fujairah", "Ras Al Khaimah", "Sharjah", "Umm Al Quwain"]
    },
    {
      country: "Nepal",
      dialCode: "+977",
      states: ["Bagmati", "Gandaki", "Karnali", "Koshi", "Lumbini", "Madhesh", "Sudurpashchim"]
    },
    {
      country: "Bangladesh",
      dialCode: "+880",
      states: ["Barishal", "Chattogram", "Dhaka", "Khulna", "Mymensingh", "Rajshahi", "Rangpur", "Sylhet"]
    },
    {
      country: "Sri Lanka",
      dialCode: "+94",
      states: ["Central", "Eastern", "North Central", "North Western", "Northern", "Sabaragamuwa", "Southern", "Uva", "Western"]
    },
    {
      country: "Pakistan",
      dialCode: "+92",
      states: ["Balochistan", "Gilgit-Baltistan", "Islamabad Capital Territory", "Khyber Pakhtunkhwa", "Punjab", "Sindh"]
    },
    {
      country: "Brazil",
      dialCode: "+55",
      states: [
        "Acre", "Alagoas", "Amapa", "Amazonas", "Bahia", "Ceara", "Distrito Federal",
        "Espirito Santo", "Goias", "Maranhao", "Mato Grosso", "Mato Grosso do Sul",
        "Minas Gerais", "Para", "Paraiba", "Parana", "Pernambuco", "Piaui",
        "Rio de Janeiro", "Rio Grande do Norte", "Rio Grande do Sul", "Rondonia",
        "Roraima", "Santa Catarina", "Sao Paulo", "Sergipe", "Tocantins"
      ]
    },
    {
      country: "South Africa",
      dialCode: "+27",
      states: [
        "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal",
        "Limpopo", "Mpumalanga", "North West", "Northern Cape", "Western Cape"
      ]
    },
    {
      country: "Nigeria",
      dialCode: "+234",
      states: [
        "Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue",
        "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu",
        "FCT", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi",
        "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun",
        "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara"
      ]
    },
    {
      country: "Indonesia",
      dialCode: "+62",
      states: ["Bali", "Banten", "Bengkulu", "Central Java", "East Java", "Jakarta", "West Java", "Yogyakarta"]
    },
    {
      country: "Malaysia",
      dialCode: "+60",
      states: ["Johor", "Kedah", "Kelantan", "Kuala Lumpur", "Melaka", "Negeri Sembilan", "Pahang", "Penang", "Perak", "Perlis", "Putrajaya", "Sabah", "Sarawak", "Selangor", "Terengganu"]
    },
    {
      country: "Saudi Arabia",
      dialCode: "+966",
      states: ["Al Bahah", "Al Jawf", "Asir", "Eastern Province", "Ha'il", "Jazan", "Madinah", "Makkah", "Najran", "Northern Borders", "Qassim", "Riyadh", "Tabuk"]
    },
    {
      country: "Qatar",
      dialCode: "+974",
      states: ["Ad Dawhah", "Al Khor", "Al Rayyan", "Al Wakrah", "Ash Shamal", "Az Za'ayin", "Umm Salal"]
    },
    {
      country: "Italy",
      dialCode: "+39",
      states: ["Abruzzo", "Aosta Valley", "Apulia", "Basilicata", "Calabria", "Campania", "Emilia-Romagna", "Friuli-Venezia Giulia", "Lazio", "Liguria", "Lombardy", "Marche", "Molise", "Piedmont", "Sardinia", "Sicily", "Tuscany", "Trentino-Alto Adige", "Umbria", "Veneto"]
    },
    {
      country: "Spain",
      dialCode: "+34",
      states: ["Andalusia", "Aragon", "Asturias", "Balearic Islands", "Basque Country", "Canary Islands", "Cantabria", "Castilla-La Mancha", "Castilla y Leon", "Catalonia", "Extremadura", "Galicia", "Madrid", "Murcia", "Navarre", "La Rioja", "Valencia"]
    },
    {
      country: "Netherlands",
      dialCode: "+31",
      states: ["Drenthe", "Flevoland", "Friesland", "Gelderland", "Groningen", "Limburg", "North Brabant", "North Holland", "Overijssel", "South Holland", "Utrecht", "Zeeland"]
    },
    {
      country: "Switzerland",
      dialCode: "+41",
      states: ["Aargau", "Bern", "Geneva", "Lucerne", "St. Gallen", "Ticino", "Valais", "Vaud", "Zug", "Zurich"]
    },
    {
      country: "Sweden",
      dialCode: "+46",
      states: ["Blekinge", "Dalarna", "Gotland", "Gavleborg", "Halland", "Jamtland", "Jonkoping", "Kalmar", "Kronoberg", "Norrbotten", "Skane", "Stockholm", "Sodermanland", "Uppsala", "Varmland", "Vasterbotten", "Vasternorrland", "Vastmanland", "Orebro", "Ostergotland"]
    },
    {
      country: "Russia",
      dialCode: "+7",
      states: ["Moscow", "Saint Petersburg", "Republic of Tatarstan", "Sverdlovsk Oblast", "Novosibirsk Oblast", "Krasnodar Krai"]
    },
    {
      country: "China",
      dialCode: "+86",
      states: ["Beijing", "Chongqing", "Fujian", "Guangdong", "Guangxi", "Guizhou", "Hainan", "Hebei", "Heilongjiang", "Henan", "Hubei", "Hunan", "Inner Mongolia", "Jiangsu", "Jiangxi", "Jilin", "Liaoning", "Ningxia", "Qinghai", "Shaanxi", "Shandong", "Shanghai", "Shanxi", "Sichuan", "Tianjin", "Tibet", "Xinjiang", "Yunnan", "Zhejiang"]
    },
    {
      country: "South Korea",
      dialCode: "+82",
      states: ["Busan", "Daegu", "Daejeon", "Gangwon", "Gwangju", "Gyeonggi", "Incheon", "Jeju", "North Chungcheong", "North Gyeongsang", "North Jeolla", "Sejong", "Seoul", "South Chungcheong", "South Gyeongsang", "South Jeolla"]
    },
    {
      country: "Mexico",
      dialCode: "+52",
      states: ["Aguascalientes", "Baja California", "Baja California Sur", "Campeche", "Chiapas", "Chihuahua", "Mexico City", "Coahuila", "Colima", "Durango", "Guanajuato", "Guerrero", "Hidalgo", "Jalisco", "Mexico State", "Michoacan", "Morelos", "Nayarit", "Nuevo Leon", "Oaxaca", "Puebla", "Queretaro", "Quintana Roo", "San Luis Potosi", "Sinaloa", "Sonora", "Tabasco", "Tamaulipas", "Tlaxcala", "Veracruz", "Yucatan", "Zacatecas"]
    },
    {
      country: "Argentina",
      dialCode: "+54",
      states: ["Buenos Aires", "Catamarca", "Chaco", "Chubut", "Cordoba", "Corrientes", "Entre Rios", "Formosa", "Jujuy", "La Pampa", "La Rioja", "Mendoza", "Misiones", "Neuquen", "Rio Negro", "Salta", "San Juan", "San Luis", "Santa Cruz", "Santa Fe", "Santiago del Estero", "Tierra del Fuego", "Tucuman"]
    },
    {
      country: "New Zealand",
      dialCode: "+64",
      states: ["Auckland", "Bay of Plenty", "Canterbury", "Gisborne", "Hawke's Bay", "Manawatu-Whanganui", "Marlborough", "Nelson", "Northland", "Otago", "Southland", "Taranaki", "Tasman", "Waikato", "Wellington", "West Coast"]
    }
  ];

  const EXTRA_COUNTRIES = [
    ["Afghanistan", "+93"], ["Albania", "+355"], ["Algeria", "+213"], ["Andorra", "+376"],
    ["Angola", "+244"], ["Antigua and Barbuda", "+1-268"], ["Armenia", "+374"], ["Austria", "+43"],
    ["Azerbaijan", "+994"], ["Bahamas", "+1-242"], ["Bahrain", "+973"], ["Barbados", "+1-246"],
    ["Belarus", "+375"], ["Belgium", "+32"], ["Belize", "+501"], ["Benin", "+229"],
    ["Bhutan", "+975"], ["Bolivia", "+591"], ["Bosnia and Herzegovina", "+387"], ["Botswana", "+267"],
    ["Brunei", "+673"], ["Bulgaria", "+359"], ["Burkina Faso", "+226"], ["Burundi", "+257"],
    ["Cabo Verde", "+238"], ["Cambodia", "+855"], ["Cameroon", "+237"], ["Central African Republic", "+236"],
    ["Chad", "+235"], ["Chile", "+56"], ["Colombia", "+57"], ["Comoros", "+269"],
    ["Congo (Congo-Brazzaville)", "+242"], ["Costa Rica", "+506"], ["Croatia", "+385"], ["Cuba", "+53"],
    ["Cyprus", "+357"], ["Czechia", "+420"], ["Democratic Republic of the Congo", "+243"], ["Denmark", "+45"],
    ["Djibouti", "+253"], ["Dominica", "+1-767"], ["Dominican Republic", "+1-809"], ["Ecuador", "+593"],
    ["Egypt", "+20"], ["El Salvador", "+503"], ["Equatorial Guinea", "+240"], ["Eritrea", "+291"],
    ["Estonia", "+372"], ["Eswatini", "+268"], ["Ethiopia", "+251"], ["Fiji", "+679"],
    ["Finland", "+358"], ["Gabon", "+241"], ["Gambia", "+220"], ["Georgia", "+995"],
    ["Ghana", "+233"], ["Greece", "+30"], ["Grenada", "+1-473"], ["Guatemala", "+502"],
    ["Guinea", "+224"], ["Guinea-Bissau", "+245"], ["Guyana", "+592"], ["Haiti", "+509"],
    ["Honduras", "+504"], ["Hungary", "+36"], ["Iceland", "+354"], ["Iran", "+98"],
    ["Iraq", "+964"], ["Ireland", "+353"], ["Israel", "+972"], ["Jamaica", "+1-876"],
    ["Jordan", "+962"], ["Kazakhstan", "+7"], ["Kenya", "+254"], ["Kiribati", "+686"],
    ["Kuwait", "+965"], ["Kyrgyzstan", "+996"], ["Laos", "+856"], ["Latvia", "+371"],
    ["Lebanon", "+961"], ["Lesotho", "+266"], ["Liberia", "+231"], ["Libya", "+218"],
    ["Liechtenstein", "+423"], ["Lithuania", "+370"], ["Luxembourg", "+352"], ["Madagascar", "+261"],
    ["Malawi", "+265"], ["Maldives", "+960"], ["Mali", "+223"], ["Malta", "+356"],
    ["Marshall Islands", "+692"], ["Mauritania", "+222"], ["Mauritius", "+230"], ["Micronesia", "+691"],
    ["Moldova", "+373"], ["Monaco", "+377"], ["Mongolia", "+976"], ["Montenegro", "+382"],
    ["Morocco", "+212"], ["Mozambique", "+258"], ["Myanmar", "+95"], ["Namibia", "+264"],
    ["Nauru", "+674"], ["Netherlands Antilles", "+599"], ["Nicaragua", "+505"], ["Niger", "+227"],
    ["North Macedonia", "+389"], ["Norway", "+47"], ["Oman", "+968"], ["Palau", "+680"],
    ["Palestine", "+970"], ["Panama", "+507"], ["Papua New Guinea", "+675"], ["Paraguay", "+595"],
    ["Peru", "+51"], ["Philippines", "+63"], ["Poland", "+48"], ["Portugal", "+351"],
    ["Romania", "+40"], ["Rwanda", "+250"], ["Saint Kitts and Nevis", "+1-869"], ["Saint Lucia", "+1-758"],
    ["Saint Vincent and the Grenadines", "+1-784"], ["Samoa", "+685"], ["San Marino", "+378"],
    ["Sao Tome and Principe", "+239"], ["Senegal", "+221"], ["Serbia", "+381"], ["Seychelles", "+248"],
    ["Sierra Leone", "+232"], ["Slovakia", "+421"], ["Slovenia", "+386"], ["Solomon Islands", "+677"],
    ["Somalia", "+252"], ["South Sudan", "+211"], ["Sudan", "+249"], ["Suriname", "+597"],
    ["Syria", "+963"], ["Taiwan", "+886"], ["Tajikistan", "+992"], ["Tanzania", "+255"],
    ["Thailand", "+66"], ["Timor-Leste", "+670"], ["Togo", "+228"], ["Tonga", "+676"],
    ["Trinidad and Tobago", "+1-868"], ["Tunisia", "+216"], ["Turkey", "+90"], ["Turkmenistan", "+993"],
    ["Tuvalu", "+688"], ["Uganda", "+256"], ["Ukraine", "+380"], ["Uruguay", "+598"],
    ["Uzbekistan", "+998"], ["Vanuatu", "+678"], ["Vatican City", "+379"], ["Venezuela", "+58"],
    ["Vietnam", "+84"], ["Yemen", "+967"], ["Zambia", "+260"], ["Zimbabwe", "+263"]
  ];

  const existingNames = new Set(WORLD_GEO_DATA.map(x => x.country.toLowerCase()));
  for (const [country, dialCode] of EXTRA_COUNTRIES) {
    if (!existingNames.has(country.toLowerCase())) {
      WORLD_GEO_DATA.push({
        country,
        dialCode,
        states: [
          `${country} Central / Capital Region`,
          `${country} North Region`,
          `${country} South Region`,
          `${country} East Region`,
          `${country} West Region`
        ]
      });
      existingNames.add(country.toLowerCase());
    }
  }

  WORLD_GEO_DATA.sort((a, b) => a.country.localeCompare(b.country));

  function findCountryObj(countryName) {
    const clean = String(countryName || "").trim().toLowerCase();
    if (!clean) return null;
    return WORLD_GEO_DATA.find(item => item.country.toLowerCase() === clean) || null;
  }

  function getAllCountries() {
    return WORLD_GEO_DATA.map(item => ({
      country: item.country,
      dialCode: item.dialCode
    }));
  }

  function getStatesForCountry(countryName) {
    const found = findCountryObj(countryName);
    return found ? [...found.states] : [];
  }

  function getDialCodeForCountry(countryName) {
    const found = findCountryObj(countryName);
    return found ? found.dialCode : "";
  }

  function isValidCountry(countryName) {
    return Boolean(findCountryObj(countryName));
  }

  function isValidStateForCountry(countryName, stateName) {
    const cleanState = String(stateName || "").trim().toLowerCase();
    if (!cleanState) return false;
    const states = getStatesForCountry(countryName);
    return states.some(st => st.toLowerCase() === cleanState);
  }

  function applyDialCodeToPhone(currentPhone, dialCode) {
    const code = String(dialCode || "").trim();
    if (!code) return String(currentPhone || "");
    const raw = String(currentPhone || "").trim();
    if (!raw) return code + " ";
    const stripped = raw.replace(/^\+\d+(?:-\d+)?\s*/, "").trim();
    return stripped ? `${code} ${stripped}` : `${code} `;
  }


  const LANG_META = {
    en: { code: "en", name: "English", nativeName: "English" },
    hi: { code: "hi", name: "Hindi", nativeName: "हिन्दी" },
    bn: { code: "bn", name: "Bengali", nativeName: "বাংলা" },
    mr: { code: "mr", name: "Marathi", nativeName: "मराठी" },
    ta: { code: "ta", name: "Tamil", nativeName: "தமிழ்" },
    te: { code: "te", name: "Telugu", nativeName: "తెలుగు" },
    gu: { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી" },
    kn: { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ" },
    ml: { code: "ml", name: "Malayalam", nativeName: "മലയാളം" },
    pa: { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ" },
    or: { code: "or", name: "Odia", nativeName: "ଓଡ଼ିଆ" },
    ur: { code: "ur", name: "Urdu", nativeName: "اردو" },
    as: { code: "as", name: "Assamese", nativeName: "অসমীয়া" },
    ne: { code: "ne", name: "Nepali", nativeName: "नेपाली" },
    si: { code: "si", name: "Sinhala", nativeName: "සිංහල" },
    ar: { code: "ar", name: "Arabic", nativeName: "العربية" },
    es: { code: "es", name: "Spanish", nativeName: "Español" },
    fr: { code: "fr", name: "French", nativeName: "Français" },
    de: { code: "de", name: "German", nativeName: "Deutsch" },
    ja: { code: "ja", name: "Japanese", nativeName: "日本語" },
    ko: { code: "ko", name: "Korean", nativeName: "한국어" },
    zh: { code: "zh", name: "Chinese", nativeName: "中文" },
    pt: { code: "pt", name: "Portuguese", nativeName: "Português" },
    ru: { code: "ru", name: "Russian", nativeName: "Русский" },
    it: { code: "it", name: "Italian", nativeName: "Italiano" },
    id: { code: "id", name: "Indonesian", nativeName: "Bahasa Indonesia" },
    ms: { code: "ms", name: "Malay", nativeName: "Bahasa Melayu" }
  };

  const COUNTRY_LANGUAGE_CODES = {
    "india": ["bn", "en", "hi", "mr", "ta", "te", "gu", "kn", "ml", "pa", "or", "ur", "as"],
    "bangladesh": ["bn", "en"],
    "nepal": ["ne", "hi", "en"],
    "pakistan": ["ur", "pa", "en"],
    "sri lanka": ["si", "ta", "en"],
    "united states": ["en", "es", "fr"],
    "united kingdom": ["en", "fr"],
    "canada": ["en", "fr"],
    "australia": ["en"],
    "united arab emirates": ["ar", "en", "hi"],
    "saudi arabia": ["ar", "en"],
    "qatar": ["ar", "en"],
    "germany": ["de", "en"],
    "france": ["fr", "en"],
    "spain": ["es", "en"],
    "italy": ["it", "en"],
    "japan": ["ja", "en"],
    "south korea": ["ko", "en"],
    "china": ["zh", "en"],
    "brazil": ["pt", "en"],
    "russia": ["ru", "en"],
    "indonesia": ["id", "en"],
    "malaysia": ["ms", "en", "ta", "zh"],
    "singapore": ["en", "zh", "ms", "ta"],
    "mexico": ["es", "en"],
    "argentina": ["es", "en"]
  };

  function getLanguagesForCountry(countryName) {
    const clean = String(countryName || "").trim().toLowerCase();
    const codes = COUNTRY_LANGUAGE_CODES[clean] || ["en", "hi", "bn", "es", "fr", "ar"];
    return codes.map(c => LANG_META[c]).filter(Boolean);
  }

  window.GeoCatalog = {
    WORLD_GEO_DATA,
    getAllCountries,
    getStatesForCountry,
    getDialCodeForCountry,
    isValidCountry,
    isValidStateForCountry,
    applyDialCodeToPhone,
    getLanguagesForCountry
  };
})();
