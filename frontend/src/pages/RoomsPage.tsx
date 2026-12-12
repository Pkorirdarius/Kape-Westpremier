import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { AmenityIconBox, Icon } from '../components/icons';
import { Link } from '../components/LocalizedLink';
import { usePageMeta } from '../components/Page';
import { useI18n } from '../i18n-context';
import { ROOMS, type RoomType } from '../types';
import type { AmenityKey } from '../components/icons';

interface RoomPhoto {
  src: string;
  /** Translation key rendered as the alt text, so EN/SW stay in parity. */
  altKey: string;
  /** Crop bias for cards and the detail gallery. */
  position?: string;
}

interface RoomDetail {
  id: string;
  pill: string;
  pillIcon: string;
  pillKey: string;
  /** Keep the bed in frame when the card crops the photo. */
  imagePosition: string;
  images: RoomPhoto[];
  amenities: Array<{ icon: AmenityKey; key: string }>;
}

const SHARED_AMENITIES: Array<{ icon: AmenityKey; key: string }> = [
  { icon: 'wifi', key: 'amenities.wifi' },
  { icon: 'tv', key: 'amenities.tv' },
  { icon: 'roomService', key: 'amenities.roomService' },
  { icon: 'safe', key: 'amenities.safe' },
  // "Ironing Facilities" and "Ironing box" were the same item; keep one row.
  { icon: 'ironing', key: 'amenities.ironing' },
  { icon: 'smartCardDoor', key: 'amenities.smartCardDoors' },
];

export const ROOM_DETAILS: RoomDetail[] = [
  {
    id: 'superior',
    pill: 'bg-cream/95 text-forest',
    pillIcon: 'star',
    pillKey: 'room.popular',
    imagePosition: 'center 55%',
    images: roomPhotos('room.superior.name', [
      // This is the bed photo that previously sat third in the gallery.
      ['/images/room-superior-3.webp', 'rooms.superior.bedAlt'],
      '/images/room-standard.webp',
      '/images/room-superior-2.webp',
      '/images/room-superior-4.webp',
      '/images/room-superior-5.webp',
      '/images/room-superior-6.webp',
    ]),
    amenities: [
      ...SHARED_AMENITIES,
      { icon: 'orthopedicMattress', key: 'amenities.orthopedic' },
      { icon: 'roomSize', key: 'amenities.spacious' },
    ],
  },
  {
    id: 'deluxe',
    pill: 'bg-gold text-forest-dark',
    pillIcon: 'check_circle',
    pillKey: 'room.spacious',
    imagePosition: 'center 55%',
    images: roomPhotos('room.deluxe.name', [
      // The second gallery photo is the clearest bed shot in this set; the
      // third also shows the bed and stays immediately after it.
      ['/images/room-deluxe-2.webp', 'rooms.deluxe.bedAlt'],
      ['/images/room-deluxe-3.webp', 'rooms.deluxe.bedAlt'],
      '/images/room-deluxe.webp',
      '/images/room-deluxe-4.webp',
      '/images/room-deluxe-5.webp',
      '/images/room-deluxe-6.webp',
      '/images/room-deluxe-7.webp',
      ['/images/room-deluxe-8.webp', 'rooms.deluxe.balconyAlt'],
      ['/images/room-deluxe-9.webp', 'rooms.deluxe.balconyAlt'],
      ['/images/room-deluxe-10.webp', 'rooms.deluxe.balconyAlt'],
      ['/images/room-deluxe-11.webp', 'rooms.deluxe.balconyAlt'],
    ]),
    amenities: [
      ...SHARED_AMENITIES,
      { icon: 'orthopedicMattress', key: 'amenities.orthopedic' },
      { icon: 'roomSize', key: 'amenities.spacious' },
      { icon: 'fridge', key: 'amenities.fridge' },
      { icon: 'balcony', key: 'amenities.balcony' },
    ],
  },
  {
    id: 'twin',
    pill: 'bg-cream/95 text-forest',
    pillIcon: 'group',
    pillKey: 'room.shared',
    imagePosition: 'center',
    // No Twin Room photos have been supplied yet; these are the original
    // placeholders and stay in place until the real images are added.
    images: roomPhotos('room.twin.name', [
      '/images/room-gallery-3.webp',
      '/images/room-gallery-4.webp',
      '/images/room-twin-3.webp',
      '/images/room-twin-4.webp',
    ]),
    amenities: [
      ...SHARED_AMENITIES,
      { icon: 'singleBeds', key: 'amenities.singleBeds' },
      { icon: 'orthopedicMattress', key: 'amenities.orthopedic' },
      { icon: 'roomSize', key: 'amenities.spacious' },
      { icon: 'fridge', key: 'amenities.fridge' },
    ],
  },
  {
    id: 'en-suite',
    pill: 'bg-gold text-forest-dark',
    pillIcon: 'work',
    pillKey: 'room.vip',
    imagePosition: 'center 55%',
    images: roomPhotos('room.ensuite.name', [
      ['/images/room-mara.webp', 'rooms.ensuite.bedAlt'],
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
      ...SHARED_AMENITIES,
      { icon: 'orthopedicMattress', key: 'amenities.orthopedic' },
      { icon: 'roomSize', key: 'amenities.spacious' },
      { icon: 'fridge', key: 'amenities.fridge' },
      { icon: 'microwave', key: 'amenities.microwave' },
      { icon: 'miniKitchenette', key: 'amenities.miniKitchenette' },
      { icon: 'ipPhone', key: 'amenities.ipPhone' },
      { icon: 'loungeArea', key: 'amenities.loungeFour' },
    ],
  },
];

function thumbnailSrc(src: string): string {
  return src.replace(/\.webp$/, '-thumb.webp');
}

type PhotoSource = string | readonly [src: string, altKey: string];

function roomPhotos(roomAltKey: string, sources: PhotoSource[]): RoomPhoto[] {
  return sources.map((source) =>
    typeof source === 'string'
      ? { src: source, altKey: roomAltKey }
      : { src: source[0], altKey: source[1] },
  );
}

function RoomCard({ room, detail }: { room: RoomType; detail: RoomDetail }) {
  const { t, formatMoney } = useI18n();
  const [activeImage, setActiveImage] = useState(0);
  const prefix = room.nameKey.replace('.name', '');
  const photo = detail.images[activeImage];

  return (
    <article
      id={room.id}
      data-content-defer=""
      className="scroll-mt-24 overflow-hidden rounded-[28px] border border-line bg-white shadow-soft"
    >
      <div className="grid lg:grid-cols-[1.08fr_1fr]">
        <div className="p-3 sm:p-4">
          <div>
            <div className="relative aspect-[16/11] overflow-hidden rounded-2xl bg-sand">
              <img
                src={photo.src}
                srcSet={`${thumbnailSrc(photo.src)} 600w, ${photo.src.replace(/\.webp$/, '-800.webp')} 800w, ${photo.src} 1200w`}
                sizes="(min-width: 1024px) 55vw, 100vw"
                alt={t(photo.altKey)}
                className="h-full w-full object-cover object-center transition-[transform,opacity] duration-300 ease-out"
                style={{ objectPosition: photo.position ?? detail.imagePosition }}
                loading="lazy"
                decoding="async"
              />
              <span className={`pill absolute left-4 top-4 ${detail.pill}`}>
                <Icon name={detail.pillIcon} size={14} />
                <span>{t(detail.pillKey)}</span>
              </span>
              <span className="absolute bottom-4 left-4 inline-flex items-center gap-1.5 rounded-full bg-forest/90 px-3 py-1.5 text-[11px] font-semibold text-white backdrop-blur">
                <Icon name="freeCancellation" size={14} />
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
                    aria-label={t(image.altKey)}
                  >
                    <img
                      src={thumbnailSrc(image.src)}
                      alt=""
                      className="aspect-[4/3] w-full object-cover object-center"
                      style={{ objectPosition: image.position ?? detail.imagePosition }}
                      loading="lazy"
                      decoding="async"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-col p-6 sm:p-8">
          <div>
            <p className="eyebrow">{t(`${prefix}.tagline`)}</p>
            <h2 className="heading-sm mt-2">{t(room.nameKey)}</h2>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-muted">{t(`${prefix}.description`)}</p>

          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[12px] font-semibold text-forest">
            <span className="inline-flex items-center gap-1.5">
              <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center text-gold-deep">
                <Icon name={room.bedIcon} size={17} />
              </span>
              <span>{t(room.bedKey)}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center text-gold-deep">
                <Icon name="guests" size={17} />
              </span>
              <span>{t(`room.sleeps${room.sleeps}`)}</span>
            </span>
          </div>
          <p className="mt-3 text-[12px] font-semibold text-gold-deep">{t(room.bestForKey)}</p>

          <div className="mt-5">
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-muted">
              {t('rooms.amenities')}
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2.5 text-[12px] font-medium text-ink/80 min-[420px]:grid-cols-2">
              {detail.amenities.map((amenity) => (
                <span key={amenity.key} className="flex min-w-0 items-start gap-2">
                  <AmenityIconBox name={amenity.icon} />
                  <span className="min-w-0 leading-snug">{t(amenity.key)}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="mt-auto pt-6">
            <div className="flex flex-wrap items-end justify-between gap-3 border-t border-line pt-5">
              <div>
                <p className="text-[11px] font-semibold text-muted">{t('common.from')}</p>
                <p className="mt-0.5 text-2xl font-bold tracking-tight text-forest">
                  KES {formatMoney(room.fromPrice)}{' '}
                  <span className="text-[11px] font-semibold text-muted">{t('common.perNight')}</span>
                </p>
                <p className="mt-1 text-[11px] text-muted">{t('common.taxesIncluded')}</p>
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
                { icon: 'freeCancellation', key: 'common.freeCancellation' },
                { icon: 'wifi', key: 'amenities.wifi' },
                { icon: 'local_parking', key: 'home.hero.parking' },
              ].map((item) => (
                <span key={item.key} className="inline-flex items-center gap-1.5">
                  <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center text-gold-deep">
                    <Icon name={item.icon} size={17} />
                  </span>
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
                className="aspect-[5/4] w-full object-cover object-center"
                decoding="async"
              />
            </div>
            <div className="absolute -bottom-5 left-4 right-8 rounded-2xl border border-line bg-white p-4 shadow-soft sm:left-8 sm:right-auto sm:w-72">
              <p className="flex items-center gap-2 text-[12px] font-bold text-forest">
                <span className="flex h-[18px] w-[18px] shrink-0 items-center justify-center text-gold-deep">
                  <Icon name="verified" size={18} />
                </span>
                <span>{t('booking.bestRate')}</span>
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-muted">
                {t('booking.freeCancelShort')}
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
              return detail ? <RoomCard key={room.id} room={room} detail={detail} /> : null;
            })}
          </div>
        </div>
      </section>

      <section data-content-defer="" className="bg-sand/70 py-14">
        <div className="container-page grid gap-6 md:grid-cols-3">
          {[
            { icon: 'wifi', title: 'amenities.wifi', text: 'rooms.wifi.text' },
            { icon: 'freeCancellation', title: 'common.freeCancellation', text: 'summary.freeCancel' },
            { icon: 'support_agent', title: 'rooms.support.title', text: 'rooms.support.text' },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <span className="icon-tile">
                <Icon name={item.icon} size={24} />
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
