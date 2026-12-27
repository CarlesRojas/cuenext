const STORAGE_KEY = 'CUENEXT_SECTION_COUNTS'

type SectionCounts = Record<string, number>

function readAll(): Record<string, SectionCounts> {
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}')
  } catch {
    return {}
  }
}

// How many titles each section of a screen had the last time, so its placeholders take the same
// space as what is about to replace them. Unlike the titles themselves, it can be read before the
// first paint. Undefined the first time.
export function getSectionCounts(screen: string): SectionCounts | undefined {
  return readAll()[screen]
}

export function saveSectionCounts(screen: string, counts: SectionCounts) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readAll(), [screen]: counts }))
}

export function clearSectionCounts() {
  window.localStorage.removeItem(STORAGE_KEY)
}
