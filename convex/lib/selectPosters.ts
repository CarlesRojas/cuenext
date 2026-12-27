import type { TmdbPosters } from '../../src/type/tmdb'

// Below this many posters the picker would look empty, so translated ones fill it up.
const MIN_POSTERS = 12

// Most of what TMDB returns is the same artwork with the title translated, so only the
// posters in the title's original language and the ones without text are kept. TMDB gives
// no way to tell that two images look alike; its order (best rated first) is kept, with the
// textless ones last because they are usually a poster from the first group minus the title.
export function selectPosters({ original_language, images }: TmdbPosters) {
  // TMDB calls Cantonese "cn" on titles, while images only use the standard "zh".
  const originalLanguage = original_language === 'cn' ? 'zh' : original_language

  const pathsWhere = (matches: (language: string | null) => boolean) =>
    images.posters.filter(poster => matches(poster.iso_639_1)).map(poster => poster.file_path)

  const selected = [
    ...pathsWhere(language => language !== null && language === originalLanguage),
    ...pathsWhere(language => language === null),
  ]
  if (selected.length >= MIN_POSTERS) return selected

  const translated = [
    ...pathsWhere(language => language === 'en' && language !== originalLanguage),
    ...pathsWhere(language => language !== null && language !== 'en' && language !== originalLanguage),
  ]

  return [...selected, ...translated.slice(0, MIN_POSTERS - selected.length)]
}
