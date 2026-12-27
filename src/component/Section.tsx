import { Button } from '#/component/ui/button'
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '#/component/ui/carousel'
import { useAnimatedItems } from '#/hooks/useAnimatedItems'
import { useWindowSize } from '#/hooks/useWindowSize'
import { cn } from '#/lib/cn'
import { faChevronDown } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import type { ReactNode } from 'react'
import { useDeferredValue } from 'react'
import { useLocalStorage } from 'usehooks-ts'

// Same size as a PosterCard
const POSTER_CLASS_NAME = 'aspect-2/3 w-[40vw] sm:w-52 lg:w-56 xl:w-60'
const MIN_POSTER_WIDTH = 160

interface SectionProps {
  sectionKey: string

  // Set it when the same section can show different lists (by category, by filter...): a new list
  // appears in place and from its start, while changes within a list are animated.
  listKey?: string

  title: ReactNode
  children?: ReactNode
  canCollapse?: boolean
  defaultCollapsed?: boolean
  className?: string
  below?: ReactNode
  besidesTitle?: ReactNode

  // Stacks the covers two to a column so the row reads in pairs:
  // 1 3 5 7
  // 2 4 6 8
  // Exception: exactly two covers sit side by side in a single row instead.
  twoRows?: boolean

  // Its own column after the covers, centred on the row's height, so a "See all"
  // button never gets paired with a cover.
  end?: ReactNode
}

export function Section({
  sectionKey,
  listKey,
  title,
  children,
  canCollapse = true,
  defaultCollapsed = false,
  className,
  below,
  besidesTitle,
  twoRows = false,
  end,
}: SectionProps) {
  const { width } = useWindowSize()
  const isMobile = width < 768

  const [isCollapsed, setIsCollapsed] = useLocalStorage(`CUENEXT-section-${sectionKey}-collapsed`, defaultCollapsed)

  // Covers fade out when they leave the row (watched, untracked...) and the rest glide
  // into place, even when two-row mode makes one hop to another column.
  const items = useAnimatedItems(children, { listKey })
  const columns: Array<Array<ReactNode>> = []
  if (!twoRows || items.length === 2) items.forEach(item => columns.push([item]))
  else for (let index = 0; index < items.length; index += 2) columns.push(items.slice(index, index + 2))
  if (end) columns.push([end])

  // The covers past the edge of the screen are drawn right after the first paint, so opening a
  // screen doesn't wait for them. Meanwhile they leave their space, for the scroll position.
  const showAllCovers = useDeferredValue(true, false)
  const visibleColumns = Math.ceil(width / MIN_POSTER_WIDTH)

  // Only the slides at the ends follow the sidebar's animation: the last placeholder stops being the
  // last when more titles arrive, and an animated margin there would drag them all sideways.
  const itemClassName = cn(
    'duration-slow basis-auto transition-none first:transition-[margin] last:transition-[margin]',
    'first:md:ml-aside first:sidebar-collapsed:md:ml-aside-collapsed',
    'last:md:mr-aside-collapsed last:sidebar-collapsed:md:mr-aside',
  )

  return (
    <section className={cn('flex flex-col', className)}>
      <div
        className={cn(
          'flex items-center gap-4 px-4',
          !isMobile && 'pl-aside sidebar-collapsed:pl-aside-collapsed duration-slow transition-[padding]',
        )}
      >
        <Button
          variant="link"
          size="link"
          className={cn(!canCollapse && 'pointer-events-none!')}
          onClick={() => setIsCollapsed(!isCollapsed)}
        >
          <h2 className="text-lg font-semibold opacity-80">{title}</h2>

          {canCollapse && (
            <motion.div
              animate={{ rotate: isCollapsed ? -90 : 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              className="text-neutral-500!"
            >
              <FontAwesomeIcon icon={faChevronDown} />
            </motion.div>
          )}
        </Button>

        {!!besidesTitle && besidesTitle}
      </div>

      <AnimatePresence initial={false}>
        {(!isCollapsed || !canCollapse) && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
            className="group relative w-full overflow-hidden px-4"
          >
            <LayoutGroup id={sectionKey}>
              <Carousel
                key={`${Math.floor(width / 200)}-${isMobile}-${listKey}`}
                opts={{ align: 'start', dragFree: true, slidesToScroll: 'auto' }}
                className="w-full"
              >
                <CarouselPrevious
                  className={cn(
                    'mouse:block z-10 hidden',
                    !isMobile &&
                      'left-aside sidebar-collapsed:left-aside-collapsed duration-slow ml-2 transition-[left]',
                  )}
                />

                <CarouselContent className={cn('z-0 -ml-4 pt-3 pb-8 md:-ml-8')}>
                  {columns.map((column, index) => (
                    <CarouselItem key={index} className={itemClassName}>
                      {twoRows && !showAllCovers && index >= visibleColumns ? (
                        <div className={POSTER_CLASS_NAME} />
                      ) : column.length === 1 ? (
                        column[0]
                      ) : (
                        <div className="flex flex-col gap-4">{column}</div>
                      )}
                    </CarouselItem>
                  ))}
                </CarouselContent>

                <CarouselNext className={cn('mouse:block z-10 hidden')} />
              </Carousel>
            </LayoutGroup>

            {below && (
              <div
                className={cn(
                  '-mt-4',
                  !isMobile && 'pl-aside sidebar-collapsed:pl-aside-collapsed duration-slow -mx-4 transition-[padding]',
                )}
              >
                {below}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}
