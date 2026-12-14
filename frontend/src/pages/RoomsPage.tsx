import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Link } from '../components/LocalizedLink';
import { usePageMeta } from '../components/Page';
import { SHOW_TAX_INCLUDED_LABEL } from '../config/prices';
import { useI18n } from '../i18n-context';
import { useRooms } from '../lib/query/hooks';
import { ROOMS, type RoomType } from '../types';
import { AmenityIcon } from '../components/icons/AmenityIcon';

interface RoomDetail {
  id: string;
  pill: string;
  pillIcon: string;
  pillKey: string;
  images: Array<{ src: string; alt: string }>;
  amenities: Array<{ icon: string; key: string }>;
}

const SHARED_AMENITIES: Array<{ icon: string; key: string }> = [
  { icon: 'wifi', key: 'amenities.wifi' },
  { icon: 'tv', key: 'amenities.tv' },
  { icon: 'room_service', key: 'amenities.roomService' },
  { icon: 'safe', key: 'amenities.safe' },
  { icon: 'ironing', key: 'amenities.ironing' },
  { icon: 'smart_card_door', key: 'amenities.smartCardDoors' },
];

const ROOM_DETAILS: RoomDetail[] = [
  {
    id: 'superior',
    pill: 'bg-cream/95 text-forest',
    pillIcon: 'star',
    pillKey: 'room.popular',
    images: roomPhotos('Superior Room', [
      '/images/room-superior-3.webp',
      '/images/room-superior-2.webp',
      '/images/room-standard.webp',
      '/images/room-superior-4.webp',
      '/images/room-superior-5.webp',
      '/images/room-superior-6.webp',
    ]),
    amenities: [
      ...SHARED_AMENITIES,
      { icon: 'orthopedic_mattress', key: 'amenities.orthopedic' },
      { icon: 'room_size', key: 'amenities.spacious' },
    ],
  },
  {
    id: 'deluxe',
    pill: 'bg-gold text-forest-dark',
    pillIcon: 'check_circle',
    pillKey: 'room.spacious',
    images: roomPhotos('Deluxe Room', [
      '/images/room-deluxe-2.webp',
      '/images/room-deluxe-3.webp',
      '/images/room-deluxe.webp',
      '/images/room-deluxe-4.webp',
      '/images/room-deluxe-5.webp',
      '/images/room-deluxe-6.webp',
      '/images/room-deluxe-7.webp',
      ['/images/room-deluxe-8.webp', 'Deluxe Room with balcony'],
      ['/images/room-deluxe-9.webp', 'Deluxe Room with balcony'],
      ['/images/room-deluxe-10.webp', 'Deluxe Room with balcony'],
      ['/images/room-deluxe-11.webp', 'Deluxe Room with balcony'],
    ]),
    amenities: [
      ...SHARED_AMENITIES,
      { icon: 'orthopedic_mattress', key: 'amenities.orthopedic' },
      { icon: 'room_size', key: 'amenities.spacious' },
      { icon: 'fridge', key: 'amenities.fridge' },
      { icon: 'balcony', key: 'amenities.balcony' },
    ],
  },
  {
    id: 'twin',
    pill: 'bg-cream/95 text-forest',
    pillIcon: 'group',
    pillKey: 'room.shared',
    // No Twin Room photos have been supplied yet; these are the original
    // placeholders and stay in place until the real images are added.
    images: roomPhotos('Twin Room', [
      '/images/room-twin-4.webp',
      '/images/room-gallery-3.webp',
      '/images/room-gallery-4.webp',
      '/images/room-twin-3.webp',
    ]),
    amenities: [
      ...SHARED_AMENITIES,
      { icon: 'single_beds', key: 'amenities.singleBeds' },
      { icon: 'orthopedic_mattress', key: 'amenities.orthopedic' },
      { icon: 'room_size', key: 'amenities.spacious' },
      { icon: 'fridge', key: 'amenities.fridge' },
    ],
  },
  {
    id: 'en-suite',
    pill: 'bg-gold text-forest-dark',
    pillIcon: 'work',
    pillKey: 'room.vip',
    images: roomPhotos('En-suite Room', [
      '/images/room-mara.webp',
      '/images/room-mara-2.webp',
      '/images/room-mara-3.webp',
      '/images/room-mara-4.webp',
      '/images/room-mara-5.webp',
      '/images/room-mara-6.webp',
      '/images/room-mara-7.webp',
      '/images/room-mara-8.webp',
      '/images/room-mara-9.webp',
      '/images/room-mara-10.webp',
      '/images/room-mara-11.webp',
    ]),
    amenities: [
      { icon: 'wifi', key: 'amenities.wifi' },
      { icon: 'tv', key: 'amenities.tv' },
      { icon: 'room_service', key: 'amenities.roomService' },
      { icon: 'safe', key: 'amenities.safe' },
      { icon: 'ironing', key: 'amenities.ironing' },
      { icon: 'smart_card_door', key: 'amenities.smartCardDoors' },
      { icon: 'orthopedic_mattress', key: 'amenities.orthopedic' },
      { icon: 'room_size', key: 'amenities.spacious' },
      { icon: 'fridge', key: 'amenities.fridge' },
      { icon: 'microwave', key: 'amenities.microwave' },
      { icon: 'mini_kitchenette', key: 'amenities.miniKitchenette' },
      { icon: 'ip_phone', key: 'amenities.ipPhone' },
      { icon: 'lounge_area', key: 'amenities.loungeFour' },
    ],
  },
];

function thumbnailSrc(src: string): string {
  return src.replace(/\.webp$/, '-thumb.webp');
}

type PhotoSource = string | readonly [src: string, alt: string];

function roomPhotos(room: string, sources: PhotoSource[]): Array<{ src: string; alt: string }> {
  const altKey =
    room === 'Superior Room'
      ? 'rooms.alt.superiorBed'
      : room === 'Deluxe Room'
        ? 'rooms.alt.deluxeBed'
        : room === 'Twin Room'
          ? 'rooms.alt.twinBeds'
          : 'rooms.alt.ensuiteBed';
  return sources.map((source) =>
    typeof source === 'string'
      ? { src: source, alt: altKey }
      : { src: source[0], alt: 'rooms.alt.deluxeBalcony' },
  );
}

function RoomCard({
  room,
  detail,
  fromPrice,
}: {
  room: RoomType;
  detail: RoomDetail;
  fromPrice: number | null | undefined;
}) {
  const { t, formatMoney } = useI18n();
  const [activeImage, setActiveImage] = useState(0);
  const prefix = room.nameKey.replace('.name', '');

  return (
    <article
      id={room.id}
      data-content-defer=""
      className="overflow-hidden rounded-[28px] border border-line bg-white shadow-soft scroll-mt-24"
    >
      <div className="grid lg:grid-cols-[1.08fr_1fr]">
        <div className="p-3 sm:p-4">
          <div>
            <div className="relative aspect-[16/11] overflow-hidden rounded-2xl bg-sand">
              <img
                src={detail.images[activeImage].src}
                srcSet={`${thumbnailSrc(detail.images[activeImage].src)} 600w, ${detail.images[activeImage].src.replace(/\.webp$/, '-800.webp')} 800w, ${detail.images[activeImage].src} 1200w`}
                sizes="(min-width: 1024px) 55vw, 100vw"
                alt={t(detail.images[activeImage].alt)}
                className="h-full w-full object-cover object-center transition-[transform,opacity] duration-300 ease-out"
                loading="lazy"
              />
              <span className={`pill absolute left-4 top-4 ${detail.pill}`}>
                <AmenityIcon name={detail.pillIcon === 'check_circle' ? 'free_cancellation' : 'sleeps'} size={14} />
                <span>{t(detail.pillKey)}</span>
              </span>
              <span className="absolute bottom-4 left-4 rounded-full bg-forest/90 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur">
                {t('common.freeCancellation')}
              </span>
            </div>
            <div
              className="mt-3 grid grid-cols-4 gap-2"
              role="group"
              aria-label={t('rooms.galleryLabel')}
            >
              {detail.images.map((image, index) => {
                const selected = index === activeImage;
                return (
                  <button
                    key={image.src}
                    type="button"
                    onClick={() => setActiveImage(index)}
                    className={`overflow-hidden rounded-xl transition ${
                      selected
                        ? 'ring-2 ring-gold ring-offset-2 ring-offset-white'
                        : 'opacity-75 ring-1 ring-line hover:opacity-100'
                    }`}
                    aria-pressed={selected}
                    aria-label={t(image.alt)}
                  >
                    <img
                      src={thumbnailSrc(image.src)}
                      alt=""
                      className="aspect-[4/3] w-full object-cover"
                      loading="lazy"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-col p-6 sm:p-8">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="eyebrow">{t(`${prefix}.tagline`)}</p>
              <h2 className="heading-sm mt-2">{t(room.nameKey)}</h2>
            </div>
            <span className="shrink-0" aria-hidden="true" />
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">{t(`${prefix}.description`)}</p>

          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[12px] font-semibold text-forest">
            <span className="inline-flex items-center gap-1.5">
              <AmenityIcon name="king_bed" size={17} className="shrink-0 text-gold-deep" />
              <span>{t(room.bedKey)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <AmenityIcon name="sleeps" size={17} className="shrink-0 text-gold-deep" />
              <span>{t(`room.sleeps${room.sleeps}`)}</span>
            </span>
          </div>
          <p className="mt-3 text-[12px] font-semibold text-gold-deep">{t(room.bestForKey)}</p>

          <div className="mt-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
              {t('rooms.amenities')}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2.5 text-[12px] font-medium text-ink/80">
              {detail.amenities.map((amenity) => (
                <span key={amenity.key} className="flex min-h-8 items-start gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gold-pale text-gold-deep">
                    <AmenityIcon name={amenity.icon} size={18} />
                  </span>
                  <span className="leading-5">{t(amenity.key)}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="mt-auto pt-6">
            <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-5">
              <div>
                <p className="text-[11px] font-semibold text-muted">{t('common.from')}</p>
                <p className="mt-0.5 text-2xl font-bold tracking-tight text-forest">
                  {fromPrice == null
                    ? t('common.rateUnavailable')
                    : `KES ${formatMoney(fromPrice)} ${t('common.perNight')}`}
                </p>
                {SHOW_TAX_INCLUDED_LABEL ? (
                  <p className="mt-1 text-[11px] text-muted">{t('common.taxesIncluded')}</p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <Link to={`/booking?room=${room.id}`} className="btn-primary btn-sm">
                  {t('common.checkAvailability')}
                </Link>
                <Link to="/contact" className="btn-outline btn-sm">
                  {t('rooms.ask.cta')}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

export function RoomsPage() {
  const { t } = useI18n();
  const { hash } = useLocation();
  const roomsQuery = useRooms();
  usePageMeta(t('meta.rooms.title'), t('meta.rooms.description'));

  useEffect(() => {
    if (!hash) return;
    const target = document.getElementById(hash.slice(1));
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hash]);

  return (
    <>
      <section className="border-b border-line bg-sand/60 py-14 md:py-20">
        <div className="container-page grid items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            <p className="eyebrow">{t('rooms.eyebrow')}</p>
            <h1 className="display mt-4">{t('rooms.title')}</h1>
            <p className="lede mt-5 max-w-xl">{t('rooms.text')}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/booking" className="btn-primary">
                {t('common.bookDirect')}
              </Link>
              <a href="#room-list" className="btn-outline">
                {t('common.viewRooms')}
              </a>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-[12px] font-semibold text-forest">
              {[
                { icon: 'event_available', key: 'common.freeCancellation' },
                { icon: 'wifi', key: 'amenities.wifi' },
                { icon: 'local_parking', key: 'home.hero.parking' },
              ].map((item) => (
                <span key={item.key} className="inline-flex items-center gap-1.5">
                  <AmenityIcon
                    name={item.icon === 'wifi' ? 'wifi' : item.icon === 'event_available' ? 'free_cancellation' : 'sleeps'}
                    size={17}
                    className="shrink-0 text-gold-deep"
                  />
                  <span>{t(item.key)}</span>
                </span>
              ))}
            </div>
          </div>
          <div className="relative">
            <div className="overflow-hidden rounded-[28px] shadow-lift">
              <img
                src="/images/hero-rooms.webp"
                srcSet="/images/hero-rooms-mobile.webp 600w, /images/hero-rooms-900.webp 900w, /images/hero-rooms.webp 1000w"
                sizes="(min-width: 1024px) 45vw, 100vw"
                alt={t('rooms.heroAlt')}
                fetchPriority="high"
                className="aspect-[5/4] w-full object-cover"
              />
            </div>
            <div className="absolute -bottom-5 left-4 right-8 rounded-2xl border border-line bg-white p-4 shadow-soft sm:left-8 sm:right-auto sm:w-72">
              <p className="flex items-center gap-2 text-[12px] font-bold text-forest">
                <AmenityIcon name="free_cancellation" size={18} className="shrink-0 text-gold-deep" />
                <span>{t('booking.bestRate')}</span>
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                {t('booking.cancellationTerms')}
              </p>
            </div>
          </div>
        </div>
      </section>

      <section data-content-defer="" id="room-list" className="section scroll-mt-24">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="eyebrow">{t('rooms.list.eyebrow')}</p>
            <h2 className="heading mt-4">{t('rooms.list.title')}</h2>
            <p className="lede mt-4">{t('rooms.note')}</p>
          </div>

          <div className="mt-12 flex flex-col gap-8">
            {ROOMS.map((room) => {
              const detail = ROOM_DETAILS.find((item) => item.id === room.id);
              const fromPrice = roomsQuery.data?.find((row) => row.slug === room.id)?.from_price;
              return detail ? (
                <RoomCard
                  key={room.id}
                  room={room}
                  detail={detail}
                  fromPrice={fromPrice}
                />
              ) : null;
            })}
          </div>
        </div>
      </section>

      <section data-content-defer="" className="bg-sand/70 py-14">
        <div className="container-page grid gap-6 md:grid-cols-3">
          {[
            { icon: 'wifi', title: 'amenities.wifi', text: 'rooms.wifi.text' },
            { icon: 'free_cancellation', title: 'common.cancellationPolicy', text: 'booking.cancellationTerms' },
            { icon: 'room_service', title: 'rooms.support.title', text: 'rooms.support.text' },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <span className="icon-tile">
                <AmenityIcon name={item.icon} size={24} />
              </span>
              <div>
                <h2 className="text-sm font-bold text-forest">{t(item.title)}</h2>
                <p className="mt-1 text-[12px] text-muted">{t(item.text)}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section data-content-defer="" className="section bg-cream">
        <div className="container-page">
          <div className="mx-auto max-w-2xl text-center">
            <p className="eyebrow">{t('rooms.help.title')}</p>
            <h2 className="heading mt-4">{t('rooms.help.heading')}</h2>
            <p className="lede mt-4">{t('rooms.help.text')}</p>
            <div className="mt-7 flex flex-wrap justify-center gap-3">
              <Link to="/contact" className="btn-primary">
                {t('rooms.help.cta')}
              </Link>
              <Link to="/booking" className="btn-outline">
                {t('common.bookDirect')}
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
