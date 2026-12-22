import { useEffect, useRef, useState } from 'react';
import { Link } from '../components/LocalizedLink';
import { BookingSearchForm } from '../components/BookingSearchForm';
import { NewsletterForm } from '../components/NewsletterForm';
import { usePageMeta } from '../components/Page';
import { whatsappHref } from '../config/hotel';
import { useI18n } from '../i18n-context';
import { useRooms } from '../lib/query/hooks';
import { ROOMS } from '../types';
import { Icon } from '../components/icons';
import { AmenityIcon } from '../components/icons/AmenityIcon';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Mail,
  ParkingCircle,
  Users,
  WalletCards,
  Star,
  Check,
} from '../components/icons/icons';

function thumbnailSrc(src: string): string {
  return src.replace(/\.webp$/, '-thumb.webp');
}

const HERO_SLIDES = [
  {
    src: '/images/hero-home.webp',
    label: 'home.hero.slide.building.label',
    title: 'home.hero.slide.building.title',
    alt: 'home.hero.slide.buildingAlt',
  },
  {
    src: '/images/hero-exterior.webp',
    label: 'home.hero.slide.exterior.label',
    title: 'home.hero.slide.exterior.title',
    alt: 'home.hero.slide.exteriorAlt',
  },
  {
    src: '/images/hero-hall.webp',
    label: 'home.hero.slide.hall.label',
    title: 'home.hero.slide.hall.title',
    alt: 'home.hero.slide.hallAlt',
  },
  {
    src: '/images/hero-parking.webp',
    label: 'home.hero.slide.parking.label',
    title: 'home.hero.slide.parking.title',
    alt: 'home.hero.slide.parkingAlt',
  },
  {
    src: '/images/hero-parking-2.webp',
    label: 'home.hero.slide.parking.label',
    title: 'home.hero.slide.parking.title',
    alt: 'home.hero.slide.parkingAlt',
  },
  {
    src: '/images/hero-parking-3.webp',
    label: 'home.hero.slide.parking.label',
    title: 'home.hero.slide.parking.title',
    alt: 'home.hero.slide.parkingAlt',
  },
  {
    src: '/images/hero-frontdesk.webp',
    label: 'home.hero.slide.frontdesk.label',
    title: 'home.hero.slide.frontdesk.title',
    alt: 'home.hero.slide.frontdeskAlt',
  },
  {
    src: '/images/hero-extra-1.webp',
    label: 'home.hero.slide.extra1.label',
    title: 'home.hero.slide.extra1.title',
    alt: 'home.hero.slide.extra1Alt',
  },
  {
    src: '/images/hero-extra-2.webp',
    label: 'home.hero.slide.extra2.label',
    title: 'home.hero.slide.extra2.title',
    alt: 'home.hero.slide.extra2Alt',
  },
] as const;

const HERO_SLIDE_INTERVAL_MS = 3000;

const WHY_CARDS = [
  { icon: 'sell', title: 'home.why.best.title', text: 'home.why.best.text' },
  { icon: 'event_available', title: 'home.why.cancel.title', text: 'home.why.cancel.text' },
  { icon: 'account_balance_wallet', title: 'home.why.pay.title', text: 'home.why.pay.text' },
];

const ROOM_BADGES: Record<string, { pill: string; icon: string; text: string }> = {
  superior: {
    pill: 'bg-cream/95 text-forest',
    icon: 'star',
    text: 'room.popular',
  },
  deluxe: {
    pill: 'bg-gold text-forest-dark',
    icon: 'check_circle',
    text: 'room.spacious',
  },
  twin: {
    pill: 'bg-cream/95 text-forest',
    icon: 'group',
    text: 'room.shared',
  },
  'en-suite': {
    pill: 'bg-gold text-forest-dark',
    icon: 'work',
    text: 'room.vip',
  },
};

const FACILITIES = [
  {
    to: '/dining?venue=restaurant',
    image: '/images/facility-restaurant.webp',
    alt: 'home.facilities.restaurantAlt',
    icon: 'restaurant',
    name: 'facility.restaurant.name',
    description: 'facility.restaurant.description',
    hours: 'facility.restaurant.hours',
  },
  {
    to: '/dining?venue=coffee',
    image: '/images/facility-cafe.webp',
    alt: 'home.facilities.coffeeAlt',
    icon: 'local_cafe',
    name: 'facility.coffee.name',
    description: 'facility.coffee.description',
    hours: 'facility.coffee.hours',
  },
  {
    to: '/conference',
    image: '/images/facility-conference.webp',
    alt: 'home.facilities.hallAlt',
    icon: 'co_present',
    name: 'facility.conference.name',
    description: 'facility.conference.description',
    hours: 'facility.conference.hours',
  },
  {
    to: '/gym',
    image: '/images/facility-gym.webp',
    alt: 'home.facilities.gymAlt',
    icon: 'fitness_center',
    name: 'facility.gym.name',
    description: 'facility.gym.description',
    hours: 'facility.gym.hours',
  },
];

const OFFERS = [
  {
    image: '/images/room-mara-2.webp',
    alt: 'A calm en-suite bedroom prepared for a long stay',
    tag: 'offer.longStay.tag',
    tagClass: 'bg-gold text-forest-dark',
    title: 'offer.longStay.title',
    description: 'offer.longStay.description',
    price: 'offer.longStay.price',
    cta: 'offer.longStay.cta',
    href: '/booking?offer=long-stay',
  },
  {
    image: '/images/room-deluxe.webp',
    alt: 'Queen bed in a Deluxe Room',
    tag: 'offer.ngo.tag',
    tagClass: 'bg-cream text-forest',
    title: 'offer.ngo.title',
    description: 'offer.ngo.description',
    price: 'offer.ngo.price',
    cta: 'offer.ngo.cta',
    href: '/booking?offer=ngo',
  },
  {
    image: '/images/facility-restaurant.webp',
    alt: 'Sunday brunch spread with fresh fruit and pastries',
    tag: 'offer.brunch.tag',
    tagClass: 'bg-gold text-forest-dark',
    title: 'offer.brunch.title',
    description: 'offer.brunch.description',
    price: 'offer.brunch.price',
    cta: 'offer.brunch.cta',
    href: '/dining?venue=restaurant',
  },
  {
    image: '/images/offer-meetings.webp',
    alt: 'Conference delegates at a workshop',
    tag: 'offer.meetings.tag',
    tagClass: 'bg-cream text-forest',
    title: 'offer.meetings.title',
    description: 'offer.meetings.description',
    price: 'offer.meetings.price',
    cta: 'offer.meetings.cta',
    href: '/conference#quote',
  },
];

const REVIEWS = [
  {
    quote: 'review.wanjiku.quote',
    name: 'review.wanjiku.name',
    role: 'review.wanjiku.role',
  },
  {
    quote: 'review.daniel.quote',
    name: 'review.daniel.name',
    role: 'review.daniel.role',
  },
  {
    quote: 'review.amina.quote',
    name: 'review.amina.name',
    role: 'review.amina.role',
  },
];

function GoogleLogo() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.55-5.17 3.55-8.87Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.95H1.26v3.09A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.26a12 12 0 0 0 0 10.76l4.01-3.09Z" />
      <path fill="#EA4335" d="M12 4.76c1.76 0 3.34.6 4.58 1.79l3.44-3.44A11.98 11.98 0 0 0 12 0 12 12 0 0 0 1.26 6.62l4.01 3.09C6.22 6.87 8.87 4.76 12 4.76Z" />
    </svg>
  );
}

function Stars({ size = 15, className = '' }: { size?: number; className?: string }) {
  return (
    <span className={`flex text-gold-deep ${className}`} aria-hidden="true">
      {[0, 1, 2, 3, 4].map((star) => (
        <Star key={star} size={size} fill="currentColor" aria-hidden="true" />
      ))}
    </span>
  );
}

export function HomePage() {
  const { t, formatMoney } = useI18n();
  const roomsQuery = useRooms();
  usePageMeta(t('meta.home.title'), t('meta.home.description'));

  const carouselRef = useRef<HTMLDivElement>(null);
  const prevRef = useRef<HTMLButtonElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const [activeSlide, setActiveSlide] = useState(0);

  useEffect(() => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;
    const timer = window.setInterval(
      () => setActiveSlide((index) => (index + 1) % HERO_SLIDES.length),
      HERO_SLIDE_INTERVAL_MS,
    );
    return () => window.clearInterval(timer);
  }, []);

  const scrollCarousel = (direction: 1 | -1) => {
    const track = carouselRef.current;
    if (!track) return;
    const first = track.querySelector<HTMLElement>('article');
    const step = first ? first.getBoundingClientRect().width + 20 : track.clientWidth;
    track.scrollBy({ left: step * direction, behavior: 'smooth' });
  };

  const updateCarouselButtons = () => {
    const track = carouselRef.current;
    if (!track) return;
    if (prevRef.current) {
      prevRef.current.disabled = track.scrollLeft <= 4;
    }
    if (nextRef.current) {
      nextRef.current.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    }
  };

  return (
    <>
      <section className="relative isolate overflow-hidden bg-forest-dark pb-32 pt-16 text-white md:pb-40 md:pt-24">
        <div className="absolute inset-0 -z-20 overflow-hidden">
          {HERO_SLIDES.map((slide, index) => (
            <img
              key={slide.src}
              src={slide.src}
              srcSet={`${slide.src.replace(/\.webp$/, '-mobile.webp')} 600w, ${slide.src.replace(/\.webp$/, '-900.webp')} 900w, ${slide.src} 1200w`}
              sizes="100vw"
              alt={t(slide.alt)}
              loading={index === 0 ? 'eager' : 'lazy'}
              fetchPriority={index === 0 ? 'high' : undefined}
              className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ease-out ${
                index === activeSlide ? 'opacity-100 hero-slide-zoom' : 'opacity-0'
              }`}
            />
          ))}
        </div>
        <div className="absolute inset-0 -z-10 bg-gradient-to-b from-forest-dark/80 via-forest-dark/45 to-forest-dark/90" />
        <div className="container-page relative animate-fade-up">
          <div className="flex items-center gap-3">
            <span className="h-px w-10 bg-gold" />
            <p className="text-[11px] font-bold uppercase tracking-[0.26em] text-gold">
              {t('home.hero.eyebrow')}
            </p>
          </div>

          <h1 className="mt-6 max-w-3xl font-serif text-[2.9rem] font-medium leading-[1.02] tracking-tight text-balance text-white sm:text-6xl lg:text-7xl">
            {t('home.hero.title')}
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">
            {t('home.hero.text')}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-semibold text-white/75">
              <span className="inline-flex items-center gap-1.5">
                <Clock size={18} aria-hidden="true" className="text-gold" />
                <span>{t('home.hero.frontDesk')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ParkingCircle size={18} aria-hidden="true" className="text-gold" />
                <span>{t('home.hero.parking')}</span>
              </span>
            </div>
          </div>

          <div className="mt-10 flex flex-wrap items-end justify-between gap-6 border-t border-white/15 pt-6">
            <div key={activeSlide} className="animate-fade-in">
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-gold">
                {t(HERO_SLIDES[activeSlide].label)}
              </p>
              <p className="mt-2 font-serif text-xl text-white/90 sm:text-2xl">
                {t(HERO_SLIDES[activeSlide].title)}
              </p>
            </div>
            <div
              className="flex items-center gap-1"
              role="group"
              aria-label={t('home.hero.slidesLabel')}
            >
              {HERO_SLIDES.map((slide, index) => (
                <button
                  key={slide.src}
                  type="button"
                  onClick={() => setActiveSlide(index)}
                  aria-label={t(slide.label)}
                  aria-current={index === activeSlide ? 'true' : undefined}
                  className="flex h-11 w-8 items-center"
                >
                  <span
                    className={`h-1.5 w-full rounded-full transition-colors duration-300 ${
                      index === activeSlide ? 'bg-gold' : 'bg-white/35 hover:bg-white/60'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <BookingSearchForm />

      <section data-content-defer="" className="section pt-14 md:pt-20">
        <div className="container-page">
          <div className="grid gap-10 lg:grid-cols-[0.75fr_1.25fr] lg:items-end">
            <div>
              <p className="eyebrow">{t('home.why.eyebrow')}</p>
              <h2 className="heading mt-4">{t('home.why.title')}</h2>
            </div>
            <p className="lede max-w-2xl lg:justify-self-end">{t('home.why.text')}</p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {WHY_CARDS.map((card) => (
              <article key={card.title} className="card-flat flex flex-col gap-4 p-6">
                <span className="icon-tile">
                  {card.icon === 'account_balance_wallet' ? (
                    <WalletCards size={24} aria-hidden="true" />
                  ) : card.icon === 'event_available' ? (
                    <AmenityIcon name="free_cancellation" size={24} />
                  ) : (
                    <Star size={24} aria-hidden="true" />
                  )}
                </span>
                <div>
                  <h3 className="heading-sm text-[1.45rem]">{t(card.title)}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">{t(card.text)}</p>
                </div>
              </article>
            ))}
          </div>

          <p className="mt-6 flex items-start gap-2 rounded-2xl bg-gold-pale px-4 py-3 text-[13px] font-medium text-gold-deep">
            <WalletCards size={18} aria-hidden="true" />
            <span>{t('home.why.note')}</span>
          </p>
        </div>
      </section>

      <section data-content-defer="" className="section bg-sand/60">
        <div className="container-page">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <p className="eyebrow">{t('home.rooms.eyebrow')}</p>
              <h2 className="heading mt-4">{t('home.rooms.title')}</h2>
              <p className="lede mt-4">{t('home.rooms.text')}</p>
            </div>
            <Link to="/rooms" className="link-arrow shrink-0">
              <span>{t('home.rooms.link')}</span>
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
            {ROOMS.map((room) => {
              const badge = ROOM_BADGES[room.id];
              const prefix = room.nameKey.replace('.name', '');
              const fromPrice = roomsQuery.data?.find((row) => row.slug === room.id)?.from_price;
              return (
                <article
                  key={room.id}
                  className="group card overflow-hidden transition duration-300 hover:-translate-y-1 hover:shadow-lift"
                >
                  <Link to={`/rooms#${room.id}`} className="block">
                    <div className="relative aspect-[4/3] overflow-hidden">
                      <img
                        src={thumbnailSrc(room.image)}
                        alt={t(room.nameKey)}
                        className="h-full w-full object-cover transition-[transform,opacity] duration-300 ease-out group-hover:scale-105"
                        loading="lazy"
                      />
                      {badge ? (
                        <span className={`pill absolute left-4 top-4 ${badge.pill}`}>
                          <AmenityIcon name={badge.icon === 'check_circle' ? 'free_cancellation' : 'king_bed'} size={14} />
                          <span>{t(badge.text)}</span>
                        </span>
                      ) : null}
                      <span className="absolute bottom-4 right-4 rounded-full bg-forest/95 px-3.5 py-2 text-[12px] font-bold text-white backdrop-blur">
                        {fromPrice == null
                          ? t('common.rateUnavailable')
                          : `${t('common.from')} KES ${formatMoney(fromPrice)} ${t('common.perNight')}`}
                      </span>
                    </div>
                    <div className="p-6">
                      <p className="eyebrow">{t(`${prefix}.tagline`)}</p>
                      <h3 className="heading-sm mt-2">{t(room.nameKey)}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted">
                        {t(`${prefix}.description`)}
                      </p>
                      <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[12px] font-semibold text-forest">
                        <span className="inline-flex items-center gap-1.5">
                          <AmenityIcon name="king_bed" size={16} className="text-gold-deep" />
                          <span>{t(room.bedKey)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Users size={16} aria-hidden="true" className="text-gold-deep" />
                          <span>{t(`room.sleeps${room.sleeps}`)}</span>
                        </span>
                      </div>
                      <p className="mt-3 text-[12px] font-semibold text-gold-deep">
                        {t(room.bestForKey)}
                      </p>
                      <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gold-deep">
                          <AmenityIcon name="free_cancellation" size={15} />
                          <span>{t('common.freeCancellation')}</span>
                        </span>
                        <span className="inline-flex items-center gap-1 text-[13px] font-bold text-forest">
                          <span>{t('common.viewRooms')}</span>
                          <ArrowRight size={17} aria-hidden="true" className="transition group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </div>
                  </Link>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container-page">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <p className="eyebrow">{t('home.facilities.eyebrow')}</p>
              <h2 className="heading mt-4">{t('home.facilities.title')}</h2>
              <p className="lede mt-4">{t('home.facilities.text')}</p>
            </div>
            <Link to="/facilities" className="link-arrow shrink-0">
              <span>{t('nav.facilities')}</span>
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FACILITIES.map((facility) => (
              <Link
                key={facility.name}
                to={facility.to}
                className="group relative overflow-hidden rounded-3xl bg-forest-dark shadow-soft"
              >
                <img
                  src={thumbnailSrc(facility.image)}
                  alt={t(facility.alt)}
                  className="aspect-[4/5] w-full object-cover opacity-85 transition-[transform,opacity] duration-300 ease-out group-hover:scale-105 group-hover:opacity-100"
                  loading="lazy"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-forest-dark via-forest-dark/20 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                  <AmenityIcon
                    name={facility.icon === 'local_cafe' ? 'room_service' : facility.icon === 'co_present' ? 'lounge_area' : 'room_service'}
                    size={22}
                    className="text-gold"
                  />
                  <h3 className="mt-2 font-serif text-2xl">{t(facility.name)}</h3>
                  <p className="mt-1 text-[12px] leading-relaxed text-white/70">
                    {t(facility.description)}
                  </p>
                  <p className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-semibold text-gold">
                    <Clock size={14} aria-hidden="true" />
                    <span>{t(facility.hours)}</span>
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section data-content-defer="" className="section overflow-hidden bg-forest text-white">
        <div className="container-page">
          <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
            <div className="max-w-2xl">
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-gold">
                {t('home.offers.eyebrow')}
              </p>
              <h2 className="mt-4 font-serif text-3xl font-medium tracking-tight text-white sm:text-4xl">
                {t('home.offers.title')}
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-white/65">{t('home.offers.text')}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                ref={prevRef}
                type="button"
                onClick={() => scrollCarousel(-1)}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 text-white transition hover:bg-white/10 disabled:opacity-30"
                aria-label={t('offers.prev')}
              >
                <ChevronLeft aria-hidden="true" />
              </button>
              <button
                ref={nextRef}
                type="button"
                onClick={() => scrollCarousel(1)}
                className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 text-white transition hover:bg-white/10 disabled:opacity-30"
                aria-label={t('offers.next')}
              >
                <ChevronRight aria-hidden="true" />
              </button>
            </div>
          </div>

          <div
            ref={carouselRef}
            onScroll={updateCarouselButtons}
            className="no-scrollbar mt-10 flex snap-x snap-mandatory gap-5 overflow-x-auto scroll-smooth pb-2"
            tabIndex={0}
            aria-label={t('offers.current')}
          >
            {OFFERS.map((offer) => (
              <article
                key={offer.title}
                className="w-[86%] min-w-[86%] overflow-hidden rounded-3xl bg-white/5 ring-1 ring-white/10 backdrop-blur sm:w-[400px] sm:min-w-[400px]"
              >
                <div className="relative h-52 overflow-hidden">
                  <img
                    src={thumbnailSrc(offer.image)}
                    alt={offer.alt}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                  <span className={`pill absolute left-4 top-4 ${offer.tagClass}`}>{t(offer.tag)}</span>
                </div>
                <div className="p-6">
                  <h3 className="font-serif text-2xl text-white">{t(offer.title)}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-white/60">{t(offer.description)}</p>
                  <p className="mt-4 text-sm font-bold text-gold-soft">{t(offer.price)}</p>
                  <Link to={offer.href} className="btn-gold btn-sm mt-5 w-full">
                    {t(offer.cta)}
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section bg-sand/70">
        <div className="container-page">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="eyebrow">{t('home.reviews.eyebrow')}</p>
              <h2 className="heading mt-4">{t('home.reviews.title')}</h2>

              <div className="card-flat mt-8 inline-flex flex-col gap-3 p-5">
                <div className="flex items-center gap-3">
                  <GoogleLogo />
                  <a
                    href="https://www.google.com/search?q=West+Premier+Hotel+Westlands+Kapenguria+reviews"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link-arrow text-[13px]"
                  >
                    <span>{t('home.reviews.link')}</span>
                    <Icon name="open_in_new" size={16} aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {REVIEWS.map((review) => (
                <figure key={review.name} className="card-flat flex h-full flex-col bg-white p-5">
                  <Stars size={15} />
                  <blockquote className="mt-4 flex-1 text-[13px] leading-relaxed text-ink/85">
                    {t(review.quote)}
                  </blockquote>
                  <figcaption className="mt-5 border-t border-line pt-4">
                    <p className="text-[13px] font-bold text-forest">{t(review.name)}</p>
                    <p className="mt-0.5 text-[11px] text-muted">{t(review.role)}</p>
                    <p className="mt-2 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                      <Check size={13} aria-hidden="true" className="text-forest" />
                      <span>{t('home.reviews.verified')}</span>
                    </p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section data-content-defer="" className="section bg-forest-dark text-white">
        <div className="container-page">
          <div className="grid items-center gap-10 lg:grid-cols-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-gold">
                {t('newsletter.eyebrow')}
              </p>
              <h2 className="mt-4 font-serif text-3xl font-medium tracking-tight text-white sm:text-4xl">
                {t('newsletter.title')}
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-white/65">
                {t('newsletter.text')}
              </p>
              <p className="mt-6 inline-flex items-center gap-2 text-[12px] text-white/50">
                <Mail size={17} aria-hidden="true" className="text-gold" />
                <span>{t('newsletter.privacy')}</span>
              </p>
            </div>
            <NewsletterForm />
          </div>
        </div>
      </section>

      <section data-content-defer="" className="bg-cream py-14">
        <div className="container-page">
          <div className="flex flex-col items-start justify-between gap-5 rounded-3xl border border-line bg-white p-6 shadow-soft sm:flex-row sm:items-center sm:p-8">
            <div>
              <h2 className="heading-sm">{t('rooms.help.title')}</h2>
              <p className="mt-2 max-w-xl text-sm text-muted">{t('rooms.help.text')}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/contact" className="btn-outline btn-sm">
                {t('rooms.help.cta')}
              </Link>
              <a
                href={whatsappHref()}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary btn-sm"
              >
                <Mail size={18} aria-hidden="true" />
                <span>{t('common.whatsapp')}</span>
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
