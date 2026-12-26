export const COUNTRY_OPTIONS = [
  'India',
  'United Arab Emirates',
  'United States',
  'United Kingdom',
  'Singapore',
  'Canada',
  'Australia',
  'Other',
];

export const COUNTRY_DISTRICTS = {
  India: [
    'Indore',
    'Bhopal',
    'Ujjain',
    'Dewas',
    'Jabalpur',
    'Gwalior',
    'Ratlam',
    'Sagar',
    'Rewa',
    'Satna',
    'Mumbai',
    'Pune',
    'Nagpur',
    'Nashik',
    'Thane',
    'Delhi',
    'Gurugram',
    'Gautam Buddha Nagar',
    'Faridabad',
    'Ghaziabad',
    'Bengaluru Urban',
    'Mysuru',
    'Hyderabad',
    'Chennai',
    'Coimbatore',
    'Ahmedabad',
    'Surat',
    'Vadodara',
    'Rajkot',
    'Jaipur',
    'Jodhpur',
    'Udaipur',
    'Kota',
    'Lucknow',
    'Kanpur',
    'Varanasi',
    'Agra',
    'Kolkata',
    'Patna',
    'Ranchi',
    'Khordha',
    'Chandigarh',
    'Ludhiana',
    'Amritsar',
    'Ernakulam',
    'Raipur',
    'Dehradun',
  ],
  'United Arab Emirates': ['Dubai', 'Abu Dhabi', 'Sharjah'],
  'United States': ['New York', 'Los Angeles', 'Chicago', 'San Francisco', 'Austin'],
  'United Kingdom': ['London', 'Manchester', 'Birmingham'],
  Singapore: ['Singapore'],
  Canada: ['Toronto', 'Vancouver', 'Calgary'],
  Australia: ['Sydney', 'Melbourne', 'Brisbane'],
};

export const DISTRICT_CITIES = {
  Indore: ['Indore', 'Mhow', 'Pithampur', 'Sanwer', 'Depalpur'],
  Bhopal: ['Bhopal', 'Berasia', 'Kolar'],
  Ujjain: ['Ujjain', 'Nagda', 'Barnagar', 'Khachrod'],
  Dewas: ['Dewas', 'Sonkatch', 'Bagli'],
  Jabalpur: ['Jabalpur', 'Sihora', 'Patan'],
  Gwalior: ['Gwalior', 'Dabra'],
  Ratlam: ['Ratlam', 'Jaora', 'Alot'],
  Sagar: ['Sagar', 'Bina', 'Khurai'],
  Rewa: ['Rewa', 'Mauganj'],
  Satna: ['Satna', 'Maihar'],
  Mumbai: ['Mumbai', 'Andheri', 'Bandra', 'Borivali'],
  Pune: ['Pune', 'Pimpri-Chinchwad', 'Lonavala'],
  Nagpur: ['Nagpur', 'Kamptee'],
  Nashik: ['Nashik', 'Malegaon'],
  Thane: ['Thane', 'Kalyan', 'Navi Mumbai'],
  Delhi: ['New Delhi', 'South Delhi', 'Dwarka', 'Rohini'],
  Gurugram: ['Gurugram', 'Sohna', 'Manesar'],
  'Gautam Buddha Nagar': ['Noida', 'Greater Noida', 'Dadri'],
  Faridabad: ['Faridabad', 'Ballabgarh'],
  Ghaziabad: ['Ghaziabad', 'Modinagar'],
  'Bengaluru Urban': ['Bengaluru', 'Yelahanka', 'Electronic City'],
  Mysuru: ['Mysuru', 'Nanjangud'],
  Hyderabad: ['Hyderabad', 'Secunderabad', 'Madhapur'],
  Chennai: ['Chennai', 'Tambaram', 'Velachery'],
  Coimbatore: ['Coimbatore', 'Pollachi'],
  Ahmedabad: ['Ahmedabad', 'Sanand'],
  Surat: ['Surat', 'Bardoli'],
  Vadodara: ['Vadodara', 'Savli'],
  Rajkot: ['Rajkot', 'Gondal'],
  Jaipur: ['Jaipur', 'Sanganer', 'Chomu'],
  Jodhpur: ['Jodhpur', 'Phalodi'],
  Udaipur: ['Udaipur', 'Salumbar'],
  Kota: ['Kota', 'Ramganj Mandi'],
  Lucknow: ['Lucknow', 'Mohanlalganj'],
  Kanpur: ['Kanpur', 'Bilhaur'],
  Varanasi: ['Varanasi', 'Ramnagar'],
  Agra: ['Agra', 'Fatehabad'],
  Kolkata: ['Kolkata', 'Salt Lake', 'New Town'],
  Patna: ['Patna', 'Danapur', 'Bihta'],
  Ranchi: ['Ranchi', 'Bundu'],
  Khordha: ['Bhubaneswar', 'Khordha', 'Jatni'],
  Chandigarh: ['Chandigarh', 'Mohali', 'Panchkula'],
  Ludhiana: ['Ludhiana', 'Khanna'],
  Amritsar: ['Amritsar', 'Ajnala'],
  Ernakulam: ['Kochi', 'Aluva', 'Kakkanad'],
  Raipur: ['Raipur', 'Naya Raipur'],
  Dehradun: ['Dehradun', 'Rishikesh', 'Mussoorie'],
  Dubai: ['Dubai', 'Deira', 'Jumeirah'],
  'Abu Dhabi': ['Abu Dhabi', 'Al Ain'],
  Sharjah: ['Sharjah'],
  London: ['London', 'Westminster', 'Croydon'],
  Manchester: ['Manchester'],
  Birmingham: ['Birmingham'],
  'New York': ['New York', 'Brooklyn', 'Manhattan'],
  'Los Angeles': ['Los Angeles', 'Santa Monica'],
  Chicago: ['Chicago'],
  'San Francisco': ['San Francisco', 'San Jose'],
  Austin: ['Austin'],
  Singapore: ['Singapore'],
  Toronto: ['Toronto', 'Mississauga', 'Brampton'],
  Vancouver: ['Vancouver', 'Surrey'],
  Calgary: ['Calgary'],
  Sydney: ['Sydney', 'Parramatta'],
  Melbourne: ['Melbourne'],
  Brisbane: ['Brisbane'],
};

export const ALL_FALLBACK_CITIES = Array.from(new Set(Object.values(DISTRICT_CITIES).flat()));

export function getDistrictOptions(country) {
  return [...(COUNTRY_DISTRICTS[country] || Object.keys(DISTRICT_CITIES)), 'Other'];
}

export function getCityOptions(country, district) {
  const distCities =
    district && district !== 'Other' ? DISTRICT_CITIES[district] || [] : [];
  const countryDists = COUNTRY_DISTRICTS[country] || [];
  const countryCities = countryDists.flatMap((d) => DISTRICT_CITIES[d] || []);
  return [
    ...Array.from(
      new Set([
        ...distCities,
        ...(countryCities.length > 0 ? countryCities : ALL_FALLBACK_CITIES),
      ])
    ),
    'Other',
  ];
}

const MONTH_INDEX = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

/**
 * Convert "25 Oct 2026" or ISO date string to "YYYY-MM-DD" for HTML <input type="date" />.
 */
export function toDateInputValue(rawDate) {
  const s = String(rawDate || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = s.match(/^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/);
  if (dmy) {
    const mon = MONTH_INDEX[dmy[2].slice(0, 3).toLowerCase()];
    if (mon !== undefined) {
      const dd = dmy[1].padStart(2, '0');
      const mm = String(mon + 1).padStart(2, '0');
      return `${dmy[3]}-${mm}-${dd}`;
    }
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const yyyy = parsed.getFullYear();
    const mm = String(parsed.getMonth() + 1).padStart(2, '0');
    const dd = String(parsed.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  }
  return '';
}

/**
 * Format "YYYY-MM-DD" into "25 Oct 2026" for display and storage.
 */
export function formatDisplayDate(rawDate) {
  const s = String(rawDate || '').trim();
  if (!s) return '';
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const dt = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    }
  }
  return s;
}

/**
 * Parse a stored location string ("Online" or "City, District, Country") into structured form state.
 */
export function parseLocationFields(rawLocation) {
  const raw = String(rawLocation || '').trim();
  if (!raw || raw.toLowerCase() === 'online') {
    return {
      country: raw ? 'Online' : '',
      customCountry: '',
      district: '',
      customDistrict: '',
      city: '',
      customCity: '',
    };
  }
  const parts = raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const last = parts[parts.length - 1] || '';
  const matchedCountry = COUNTRY_OPTIONS.find(
    (c) => c !== 'Other' && c.toLowerCase() === last.toLowerCase()
  );
  if (parts.length >= 2 && matchedCountry) {
    const distRaw = parts.length >= 3 ? parts[1] : parts[0];
    const cityRaw = parts[0];
    const knownDist = (COUNTRY_DISTRICTS[matchedCountry] || []).find(
      (d) => d.toLowerCase() === distRaw.toLowerCase()
    );
    const knownCity = ALL_FALLBACK_CITIES.find(
      (c) => c.toLowerCase() === cityRaw.toLowerCase()
    );
    return {
      country: matchedCountry,
      customCountry: '',
      district: knownDist || (distRaw ? 'Other' : ''),
      customDistrict: knownDist ? '' : distRaw,
      city: knownCity || (cityRaw ? 'Other' : ''),
      customCity: knownCity ? '' : cityRaw,
    };
  }
  const knownCityOnly = ALL_FALLBACK_CITIES.find(
    (c) => c.toLowerCase() === raw.toLowerCase()
  );
  if (knownCityOnly) {
    return {
      country: 'India',
      customCountry: '',
      district: '',
      customDistrict: '',
      city: knownCityOnly,
      customCity: '',
    };
  }
  return {
    country: 'Other',
    customCountry: parts.length >= 3 ? last : '',
    district: parts.length >= 2 ? 'Other' : '',
    customDistrict: parts.length >= 3 ? parts[1] : '',
    city: 'Other',
    customCity: parts[0] || raw,
  };
}

/**
 * Compose clean location text from structured Country / District / City fields.
 */
export function composeLocationValue({
  country,
  customCountry,
  district,
  customDistrict,
  city,
  customCity,
}) {
  if (country === 'Online') return 'Online';
  const resolvedCountry =
    country === 'Other' ? String(customCountry || '').trim() : String(country || '').trim();
  const resolvedDistrict =
    district === 'Other' ? String(customDistrict || '').trim() : String(district || '').trim();
  const resolvedCity =
    city === 'Other' ? String(customCity || '').trim() : String(city || '').trim();
  const joined = [resolvedCity, resolvedDistrict, resolvedCountry]
    .filter((item, idx, arr) => Boolean(item) && (idx === 0 || item.toLowerCase() !== arr[idx - 1].toLowerCase()))
    .join(', ');
  return joined || 'Online';
}
