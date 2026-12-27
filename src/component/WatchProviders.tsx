import { ProgressiveImage } from '#/component/ProgressiveImage'
import { Section } from '#/component/Section'
import { useCountryDetection } from '#/hooks/useCountryDetection'
import { useMediaExtras } from '#/hooks/useMediaExtras'
import type { MediaType } from '#/type/media'
import type { TmdbProvider } from '#/type/tmdb'

const PROVIDER_TYPES = { flatrate: 'Stream', free: 'Free', ads: 'Free with Ads', buy: 'Buy', rent: 'Rent' } as const

type ProviderType = keyof typeof PROVIDER_TYPES

interface WatchProvidersProps {
  tmdbId: number
  media: MediaType
  releaseDate?: string
}

interface ProviderListProps {
  providers: TmdbProvider[]
  type: ProviderType
}

function ProviderList({ providers, type }: ProviderListProps) {
  const filteredProviders = providers.filter(provider => {
    const currentName = provider.provider_name.toLowerCase()

    const hasIncludedProvider = providers.some(otherProvider => {
      if (otherProvider.provider_id === provider.provider_id) return false
      const otherName = otherProvider.provider_name.toLowerCase()
      return currentName.includes(otherName) && otherName.length < currentName.length
    })

    return !hasIncludedProvider
  })

  return (
    <div className="flex w-fit basis-auto flex-col gap-2 rounded-2xl border border-neutral-500/40 bg-neutral-800 p-2 shadow-xl">
      <h4 className="text-sm font-medium opacity-80">{PROVIDER_TYPES[type]}</h4>

      <div className="flex flex-wrap gap-2">
        {filteredProviders.map(provider => (
          <div
            key={provider.provider_id}
            className="flex items-center gap-2 overflow-hidden rounded-xl border border-neutral-500/30 bg-neutral-800"
          >
            <ProgressiveImage
              paths={[provider.logo_path]}
              alt={provider.provider_name}
              className="aspect-square size-12 scale-[1.05] object-cover"
              minSize="w154"
              maxSize="w154"
              loading="lazy"
              title={provider.provider_name}
            />
          </div>
        ))}
      </div>
    </div>
  )
}

// Same size as a ProviderList with two providers
function ProviderListSkeleton(_: { isLoading: true }) {
  return <div className="h-24 w-31 animate-pulse rounded-2xl border border-neutral-500/40 bg-neutral-800 shadow-xl" />
}

export function WatchProviders({ tmdbId, media, releaseDate }: WatchProvidersProps) {
  const country = useCountryDetection()

  const { movie, show } = useMediaExtras(media, tmdbId)
  const query = media === 'movie' ? movie : show

  const isLoading = query.isLoading || !country
  const countryData = country && query.data?.['watch/providers']?.results[country.code]
  const types = (Object.keys(PROVIDER_TYPES) as ProviderType[]).filter(type => countryData?.[type]?.length)

  const hasBeenReleased = releaseDate && new Date(releaseDate) <= new Date()

  return (
    <Section
      sectionKey="watch-providers"
      title={`Where to watch in ${country ? country.name : 'your country'}`}
      besidesTitle={
        countryData?.link && (
          <a
            href={countryData.link}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm tracking-wide text-nowrap opacity-50 hover:opacity-80 focus-visible:opacity-80"
          >
            by JustWatch
          </a>
        )
      }
    >
      {isLoading && Array.from({ length: 3 }, (_, index) => <ProviderListSkeleton key={index} isLoading />)}

      {!isLoading && types.map(type => <ProviderList key={type} providers={countryData?.[type] ?? []} type={type} />)}

      {/* As tall as a ProviderList */}
      {!isLoading && types.length === 0 && (
        <p className="pointer-events-none flex h-24 max-w-[85vw] items-center rounded-2xl border border-neutral-500/40 bg-neutral-800 px-4 tracking-wide text-neutral-400 shadow-xl">
          {!hasBeenReleased
            ? releaseDate
              ? `This ${media === 'tv' ? 'show' : 'movie'} will release on ${new Date(releaseDate).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })}`
              : 'Not released yet'
            : `No streaming providers available in ${country.name}`}
        </p>
      )}
    </Section>
  )
}
