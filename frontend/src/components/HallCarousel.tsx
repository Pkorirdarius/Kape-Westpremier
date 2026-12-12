import { useEffect, useState } from 'react';
import { Icon } from './icons';
import { CONFERENCE_HALLS, type ConferenceHallId } from '../config/hotel';
import { useI18n } from '../i18n-context';

const HALL_MEDIA: Record<ConferenceHallId, { images: string[]; alt: string }> = {
  kopoch: {
    images: [
      '/images/hall-kopoch.webp',
      '/images/hall-kopoch-2.webp',
      '/images/hall-kopoch-3.webp',
      '/images/hall-kopoch-4.webp',
    ],
    alt: 'conference.halls.kopochAlt',
  },
  attelo: { images: ['/images/conference-hero.webp'], alt: 'conference.halls.atteloAlt' },
  boardroom: {
    images: ['/images/hall-boardroom.webp', '/images/hall-boardroom-2.webp'],
    alt: 'conference.halls.boardroomAlt',
  },
};

function thumbnailSrc(src: string): string {
  return src.replace(/\.webp$/, '-thumb.webp');
}

/** Rotating showcase for every hall a guest can book. */
export function HallCarousel({ showQuote }: { showQuote: boolean }) {
  const { t } = useI18n();
  const [active, setActive] = useState(0);
  const [photoIndex, setPhotoIndex] = useState(0);

  useEffect(() => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;
    const timer = window.setInterval(() => {
      setActive((index) => (index + 1) % CONFERENCE_HALLS.length);
      setPhotoIndex(0);
    }, 5000);
    return () => window.clearInterval(timer);
  }, []);

  const hall = CONFERENCE_HALLS[active];
  const hallMedia = HALL_MEDIA[hall.id];

  const selectHall = (index: number) => {
    setActive(index);
    setPhotoIndex(0);
  };
  const step = (direction: number) =>
    selectHall((active + direction + CONFERENCE_HALLS.length) % CONFERENCE_HALLS.length);

  return (
    <div className="card overflow-hidden">
      <div className="relative aspect-[16/10] overflow-hidden bg-forest-dark sm:aspect-[16/8]">
        {CONFERENCE_HALLS.map((item, index) => {
          const itemMedia = HALL_MEDIA[item.id];
          const image = itemMedia.images[photoIndex % itemMedia.images.length];
          return (
            <img
              key={item.id}
              src={image}
              srcSet={`${image.replace(/\.webp$/, '-mobile.webp')} 600w, ${image.replace(/\.webp$/, '-900.webp')} 900w, ${image} 1200w`}
              sizes="(min-width: 1024px) 60vw, 100vw"
              alt={t(itemMedia.alt)}
              loading={index === 0 ? 'eager' : 'lazy'}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ease-out ${
                index === active ? 'opacity-100' : 'opacity-0'
              }`}
            />
          );
        })}
        <div className="absolute inset-0 bg-gradient-to-t from-forest-dark via-forest-dark/20 to-transparent" />

        <div className="absolute right-4 top-4 flex gap-2">
          <button
            type="button"
            onClick={() => step(-1)}
            aria-label={t('conference.halls.previous')}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-forest-dark/45 text-white backdrop-blur transition hover:bg-forest-dark/70"
          >
            <Icon name="arrow_back" size={22} />
          </button>
          <button
            type="button"
            onClick={() => step(1)}
            aria-label={t('conference.halls.next')}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-white/25 bg-forest-dark/45 text-white backdrop-blur transition hover:bg-forest-dark/70"
          >
            <Icon name="arrow_forward" size={22} />
          </button>
        </div>

        <div key={active} className="absolute inset-x-0 bottom-0 animate-fade-in p-6 text-white sm:p-8">
          <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-gold">
            {t('conference.halls.slideLabel', {
              current: active + 1,
              total: CONFERENCE_HALLS.length,
            })}
          </p>
          <h3 className="mt-2 font-serif text-2xl sm:text-3xl">{hall.name}</h3>
          <p className="mt-2 max-w-lg text-[13px] leading-relaxed text-white/75">
            {t('conference.halls.cardText')}
          </p>
          {showQuote ? (
            <a href="#book" className="btn-gold btn-sm mt-4">
              {t('conference.requestQuotation')}
            </a>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 p-4" role="group" aria-label={t('conference.halls.choose')}>
        {CONFERENCE_HALLS.map((item, index) => (
          <button
            key={item.id}
            type="button"
            onClick={() => selectHall(index)}
            aria-current={index === active ? 'true' : undefined}
            className={`chip ${index === active ? 'chip-active' : ''}`}
          >
            {item.name}
          </button>
        ))}
      </div>

      {hallMedia.images.length > 1 ? (
        <div
          className="flex flex-wrap gap-2 border-t border-line px-4 pb-4 pt-3"
          role="group"
          aria-label={t('conference.halls.galleryLabel')}
        >
          {hallMedia.images.map((image, index) => (
            <button
              key={image}
              type="button"
              onClick={() => setPhotoIndex(index)}
              aria-label={t('conference.halls.choosePhoto', { number: index + 1 })}
              aria-current={index === photoIndex ? 'true' : undefined}
              className={`overflow-hidden rounded-xl transition ${
                index === photoIndex
                  ? 'ring-2 ring-gold ring-offset-2 ring-offset-white'
                  : 'opacity-75 ring-1 ring-line hover:opacity-100'
              }`}
            >
              <img
                src={thumbnailSrc(image)}
                alt=""
                className="h-14 w-20 object-cover sm:h-16 sm:w-24"
                loading="lazy"
              />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
