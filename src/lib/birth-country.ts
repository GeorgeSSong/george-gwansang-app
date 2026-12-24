/** 태어난 나라 → 시간대. 절기 경계 환산에 사용 */
export interface BirthCountry {
  region: string; // ISO 국가 코드
  timezone: string; // IANA 시간대
  city?: string; // 같은 나라에 시간대가 여럿일 때 구분용
}

export const BIRTH_COUNTRIES: BirthCountry[] = [
  { region: "KR", timezone: "Asia/Seoul" },
  { region: "JP", timezone: "Asia/Tokyo" },
  { region: "CN", timezone: "Asia/Shanghai" },
  { region: "TW", timezone: "Asia/Taipei" },
  { region: "HK", timezone: "Asia/Hong_Kong" },
  { region: "MN", timezone: "Asia/Ulaanbaatar" },
  { region: "VN", timezone: "Asia/Ho_Chi_Minh" },
  { region: "TH", timezone: "Asia/Bangkok" },
  { region: "PH", timezone: "Asia/Manila" },
  { region: "ID", timezone: "Asia/Jakarta" },
  { region: "MY", timezone: "Asia/Kuala_Lumpur" },
  { region: "SG", timezone: "Asia/Singapore" },
  { region: "IN", timezone: "Asia/Kolkata" },
  { region: "NP", timezone: "Asia/Kathmandu" },
  { region: "KZ", timezone: "Asia/Almaty" },
  { region: "UZ", timezone: "Asia/Tashkent" },
  { region: "AE", timezone: "Asia/Dubai" },
  { region: "SA", timezone: "Asia/Riyadh" },
  { region: "TR", timezone: "Europe/Istanbul" },
  { region: "RU", timezone: "Europe/Moscow" },
  { region: "GB", timezone: "Europe/London" },
  { region: "DE", timezone: "Europe/Berlin" },
  { region: "FR", timezone: "Europe/Paris" },
  { region: "ES", timezone: "Europe/Madrid" },
  { region: "IT", timezone: "Europe/Rome" },
  { region: "US", timezone: "America/New_York", city: "New York" },
  { region: "US", timezone: "America/Chicago", city: "Chicago" },
  { region: "US", timezone: "America/Denver", city: "Denver" },
  { region: "US", timezone: "America/Los_Angeles", city: "Los Angeles" },
  { region: "US", timezone: "America/Anchorage", city: "Anchorage" },
  { region: "US", timezone: "Pacific/Honolulu", city: "Honolulu" },
  { region: "CA", timezone: "America/Toronto", city: "Toronto" },
  { region: "CA", timezone: "America/Vancouver", city: "Vancouver" },
  { region: "MX", timezone: "America/Mexico_City" },
  { region: "BR", timezone: "America/Sao_Paulo" },
  { region: "AU", timezone: "Australia/Sydney", city: "Sydney" },
  { region: "AU", timezone: "Australia/Perth", city: "Perth" },
  { region: "NZ", timezone: "Pacific/Auckland" },
];

/** 기본값은 대한민국 */
export function defaultBirthTimezone(_locale: string): string {
  return "Asia/Seoul";
}

export function birthCountryLabel(country: BirthCountry, locale: string): string {
  let name = country.region;
  try {
    name = new Intl.DisplayNames([locale === "zh" ? "zh-CN" : locale], { type: "region" }).of(country.region) ?? name;
  } catch {}
  return country.city ? `${name} · ${country.city}` : name;
}
