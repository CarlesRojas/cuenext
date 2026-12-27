import { describe, expect, it } from 'vitest'
import { selectPosters } from '../../convex/lib/selectPosters'

const build = (original_language: string, languages: (string | null)[]) => ({
  original_language,
  images: { posters: languages.map((iso_639_1, index) => ({ file_path: `${iso_639_1}${index}`, iso_639_1 })) },
})
const many = (language: string | null, count: number) => Array.from({ length: count }, () => language)

describe('selectPosters', () => {
  it('drops translated posters and puts the textless ones after the original ones', () => {
    const selected = selectPosters(build('en', [null, 'es', ...many('en', 11), 'fr']))

    expect(selected).toHaveLength(12)
    expect(selected[0]).toBe('en2')
    expect(selected.at(-1)).toBe('null0')
  })

  it('fills up with English first when few are left', () => {
    expect(selectPosters(build('ja', ['es', 'en', 'ja', null]))).toEqual(['ja2', 'null3', 'en1', 'es0'])
  })

  it('fills up only to the minimum', () => {
    expect(selectPosters(build('ja', ['ja', ...many('en', 30)]))).toHaveLength(12)
  })

  it('does not repeat English posters when English is the original language', () => {
    expect(selectPosters(build('en', ['en', 'de']))).toEqual(['en0', 'de1'])
  })

  it('matches Cantonese titles with the code images use', () => {
    expect(selectPosters(build('cn', ['en', 'zh']))[0]).toBe('zh1')
  })
})
