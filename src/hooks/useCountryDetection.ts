import { useQuery } from '@tanstack/react-query'
import isoCountry from 'i18n-iso-countries'
import enLocale from 'i18n-iso-countries/langs/en.json'
import { useLocalStorage } from 'usehooks-ts'

isoCountry.registerLocale(enLocale)

export interface Country {
  code: isoCountry.Alpha2Code
  name: string
}

async function detectCountryFromIP(): Promise<string> {
  const services = [
    'https://api.country.is/',
    'https://ipapi.co/country_code/',
    'https://get.geojs.io/v1/ip/country.json',
  ]

  for (const service of services) {
    try {
      const response = await fetch(service, {
        signal: AbortSignal.timeout(3000),
      })

      if (!response.ok) continue

      if (service.includes('ipapi.co')) {
        const countryCode = (await response.text()).trim().toUpperCase()
        if (countryCode && countryCode.length === 2) return countryCode
      } else {
        const data = await response.json()
        const countryCode = data.country?.toUpperCase()

        if (countryCode && countryCode.length === 2) return countryCode as string
      }
    } catch (error) {
      continue
    }
  }

  throw new Error('All IP detection services failed')
}

function detectUserCountry(): string | undefined {
  const locale = navigator.language || navigator.languages[0] || undefined
  return locale ? locale.split('-')[1] : undefined
}

export function getCountries(codes: string[]): Country[] {
  return codes
    .map(code =>
      isoCountry.getName(code.toUpperCase(), 'en')
        ? {
            code: code.toUpperCase() as isoCountry.Alpha2Code,
            name: isoCountry.getName(code.toUpperCase(), 'en')!,
          }
        : null,
    )
    .filter(Boolean) as Country[]
}

async function detectCountry(): Promise<Country> {
  const code = (await detectCountryFromIP().catch(() => detectUserCountry()))?.toUpperCase()
  const name = code ? isoCountry.getName(code, 'en') : undefined

  return code && name ? { code: code as isoCountry.Alpha2Code, name } : { code: 'ES', name: 'Spain' }
}

// The country is detected once and kept on the device, so after that it is there from the first paint
export function useCountryDetection() {
  const [savedCountry, setSavedCountry] = useLocalStorage<Country | null>('CUENEXT_COUNTRY', null)

  const { data: detectedCountry } = useQuery({
    queryKey: ['country-detection'],
    queryFn: async () => {
      const country = await detectCountry()
      setSavedCountry(country)

      return country
    },
    enabled: !savedCountry?.name,
    staleTime: Infinity,
    persister: undefined,
    retry: false,
  })

  return savedCountry?.name ? savedCountry : detectedCountry
}
