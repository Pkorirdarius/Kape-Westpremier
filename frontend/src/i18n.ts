import { brandTemplateVars } from './config/hotel';
import { languageFromPath } from './lib/routes';
import type { Language, LanguageChangeDetail } from './types';

const STORAGE_KEY = 'hotel.language';

export const LANGUAGE_CHANGE_EVENT = 'hotel:languagechange';

interface Entry {
  en: string;
  sw: string;
}

const entries: Record<string, Entry> = {
  'common.bookDirect': { en: 'Book Direct', sw: 'Weka Nafasi' },
  'common.checkAvailability': { en: 'Check availability', sw: 'Angalia nafasi' },
  'common.viewRooms': { en: 'View rooms', sw: 'Tazama vyumba' },
  'common.learnMore': { en: 'Learn more', sw: 'Jifunze zaidi' },
  'common.loading': { en: 'Loading…', sw: 'Inapakia…' },
  'common.contactUs': { en: 'Contact us', sw: 'Wasiliana nasi' },
  'common.apiConfig': {
    en: 'This site cannot reach the hotel API. Ask ICT to set VITE_API_URL to the HTTPS backend address before publishing.',
    sw: 'Tovuti haiwezi kufikia API ya hoteli. Mwambie ICT aweke VITE_API_URL kwa anwani ya HTTPS ya seva kabla ya kuchapisha.',
  },
  'common.from': { en: 'From', sw: 'Kuanzia' },
  'common.perNight': { en: 'per night', sw: 'kwa usiku' },
  'common.freeCancellation': { en: 'Free cancellation', sw: 'Kughairi bila malipo' },
  'common.cancellationPolicy': { en: 'Cancellation policy', sw: 'Sera ya kughairi' },
  'common.rateUnavailable': { en: 'Rate unavailable', sw: 'Bei haipatikani' },
  'common.taxesIncluded': { en: 'VAT & service charge included', sw: 'VAT na ada ya huduma imejumuishwa' },
  'common.guests': { en: 'Guests', sw: 'Wageni' },
  'common.night': { en: 'night', sw: 'usiku' },
  'common.nights': { en: 'nights', sw: 'usiku' },
  'common.continue': { en: 'Continue', sw: 'Endelea' },
  'common.back': { en: 'Back', sw: 'Rudi' },
  'common.close': { en: 'Close', sw: 'Funga' },
  'common.call': { en: 'Call', sw: 'Piga simu' },
  'common.email': { en: 'Email', sw: 'Barua pepe' },
  'common.whatsapp': { en: 'WhatsApp us', sw: 'Wasiliana nasi WhatsApp' },
  'common.bookTable': { en: 'Book a table', sw: 'Weka meza' },
  'common.viewAll': { en: 'View all', sw: 'Tazama zote' },
  'common.readMore': { en: 'Read more', sw: 'Soma zaidi' },
  'common.submit': { en: 'Submit', sw: 'Tuma' },
  'common.sending': { en: 'Sending…', sw: 'Inatuma…' },
  'common.required': { en: 'Please complete this field.', sw: 'Tafadhali jaza sehemu hii.' },
  'common.optional': { en: 'Optional', sw: 'Si lazima' },
  'common.home': { en: 'Home', sw: 'Nyumbani' },
  'common.staff': { en: 'Staff', sw: 'Wafanyakazi' },
  'common.explore': { en: 'Explore', sw: 'Chunguza' },
  'common.bookNow': { en: 'Book now', sw: 'Weka nafasi sasa' },
  'common.perPerson': { en: 'per person', sw: 'kwa mtu' },
  'common.openNow': { en: 'Open now', sw: 'Iko wazi sasa' },
  'common.homeLabel': { en: '{name} home', sw: 'Nyumbani {name}' },
  'common.pricesPending': {
    en: 'Sample prices — confirm current rates with the hotel.',
    sw: 'Bei za mfano — thibitisha viwango vya sasa na hoteli.',
  },

  'nav.home': { en: 'Home', sw: 'Nyumbani' },
  'nav.rooms': { en: 'Rooms', sw: 'Vyumba' },
  'nav.facilities': { en: 'Facilities', sw: 'Huduma' },
  'nav.offers': { en: 'Offers & Journal', sw: 'Ofa na Jarida' },
  'nav.contact': { en: 'Contact', sw: 'Mawasiliano' },
  'nav.dining': { en: 'Restaurant & café', sw: 'Mgahawa na mkahawa' },
  'nav.conference': { en: 'Conference halls', sw: 'Vikumbi vya mikutano' },
  'nav.gym': { en: 'Gym', sw: 'Mazoezi' },
  'nav.dashboard': { en: 'Front desk dashboard', sw: 'Dashibodi ya mapokezi' },
  'nav.manageBooking': { en: 'Manage booking', sw: 'Simamia nafasi' },
  'nav.menu': { en: 'Menu', sw: 'Menyu' },

  'header.location': { en: '{town}, {county}', sw: '{town}, {county}' },
  'header.phoneLabel': { en: 'Call {phone}', sw: 'Piga {phone}' },
  'header.language': { en: 'Language', sw: 'Lugha' },
  'header.openMenu': { en: 'Open navigation menu', sw: 'Fungua menyu' },
  'header.closeMenu': { en: 'Close navigation menu', sw: 'Funga menyu' },
  'header.book': { en: 'Book Direct', sw: 'Weka Nafasi' },
  'header.bestRate': { en: 'Best rate direct', sw: 'Bei bora moja kwa moja' },

  'footer.about': {
    en: 'A warm, independent hotel in Kapenguria, West Pokot — built for people who travel with purpose.',
    sw: 'Hoteli huru yenye ukarimu huko Kapenguria, West Pokot — iliyoundwa kwa ajili ya wanaosafiri kwa madhumuni.',
  },
  'footer.explore': { en: 'Explore', sw: 'Gundua' },
  'footer.facilities': { en: 'Facilities', sw: 'Huduma' },
  'footer.contact': { en: 'Contact', sw: 'Mawasiliano' },
  'footer.hours': { en: 'Opening hours', sw: 'Saa za kufungua' },
  'footer.hoursValue': { en: 'Front desk open 24 hours', sw: 'Dawati la mapokezi liko wazi saa 24' },
  'footer.rights': { en: 'All rights reserved.', sw: 'Haki zote zimehifadhiwa.' },
  'footer.privacy': { en: 'Privacy', sw: 'Faragha' },
  'footer.terms': { en: 'Terms', sw: 'Masharti' },
  'footer.cancellation': { en: 'Cancellation', sw: 'Kughairi' },
  'footer.legal': { en: 'Legal', sw: 'Kisheria' },
  'footer.staff': { en: 'Staff login', sw: 'Kuingia kwa wafanyakazi' },
  'footer.newsletter': { en: 'Join our monthly note', sw: 'Jiunge na barua yetu ya mwezi' },
  'footer.address': { en: '{address}', sw: '{address}' },
  'footer.phone': { en: '{phone}', sw: '{phone}' },
  'footer.email': { en: '{email}', sw: '{email}' },
  'footer.whatsapp': { en: 'WhatsApp: {whatsappDisplay}', sw: 'WhatsApp: {whatsappDisplay}' },
  'footer.secure': { en: 'Secure booking', sw: 'Kuweka nafasi kwa usalama' },
  'footer.map': { en: 'View on map', sw: 'Tazama kwenye ramani' },
  'footer.social': { en: 'Follow {shortName}', sw: 'Mfuate {shortName}' },

  'whatsapp.label': { en: 'Chat with {shortName} on WhatsApp', sw: 'Zungumza na {shortName} kwenye WhatsApp' },
  'whatsapp.message': {
    en: 'Hello {name}, I would like to ask about a stay.',
    sw: 'Habari {name}, ningependa kuuliza kuhusu kukaa.',
  },

  'booking.checkin': { en: 'Check-in', sw: 'Kuingia' },
  'booking.checkinTime': { en: 'Check-in time', sw: 'Muda wa kuingia' },
  'booking.checkoutTime': { en: 'Check-out time', sw: 'Muda wa kuondoka' },
  'booking.checkout': { en: 'Check-out', sw: 'Kutoka' },
  'booking.guests': { en: 'Guests', sw: 'Wageni' },
  'booking.search': { en: 'Check availability', sw: 'Angalia nafasi' },
  'booking.guest1': { en: '1 guest', sw: 'Mgeni 1' },
  'booking.guest2': { en: '2 guests', sw: 'Wageni 2' },
  'booking.guest3': { en: '3 guests', sw: 'Wageni 3' },
  'booking.guest4': { en: '4 guests', sw: 'Wageni 4' },
  'booking.rooms': { en: 'Rooms', sw: 'Vyumba' },
  'booking.room1': { en: '1 room', sw: 'Chumba 1' },
  'booking.bestRate': { en: 'Best rate guaranteed', sw: 'Bei bora imehakikishiwa' },
  'booking.cancellationTerms': {
    en: 'Cancellation terms are shown with your quote.',
    sw: 'Masharti ya kughairi yanaonyeshwa pamoja na bei yako.',
  },

  'home.hero.eyebrow': { en: '{town}, {county} · Since 2026', sw: '{town}, {county} · Tangu 2026' },
  'home.hero.title': { en: 'A warm welcome in the heart of {town}.', sw: 'Karibu sana katikati ya {town}.' },
  'home.hero.text': {
    en: 'Quiet rooms, sumptuous food and a team that knows your name. {shortName} is a calm base for NGO teams, business travellers and neighbours from across {county}.',
    sw: 'Vyumba vya utulivu, chakula kitamu sana na timu inayojua jina lako. {shortName} ni kituo tulivu kwa timu za NGO, wasafiri wa biashara na majirani kote {county}.',
  },
  'home.hero.frontDesk': { en: '24/7 front desk', sw: 'Mapokezi saa 24' },
  'home.hero.parking': { en: 'Secure parking', sw: 'Maegesho salama' },
  'home.hero.slidesLabel': { en: 'Take a look around', sw: 'Tazama pande zote' },
  'home.hero.slide.building.label': { en: 'The building', sw: 'Jengo' },
  'home.hero.slide.building.title': { en: 'A new place to stay in {town}', sw: 'Mahali papa pa kukaa {town}' },
  'home.hero.slide.buildingAlt': {
    en: 'Aerial view of the new {name} building in {town}',
    sw: 'Mwonekano wa juu wa jengo jipya la {name} {town}',
  },
  'home.hero.slide.exterior.label': { en: 'The entrance', sw: 'Mlango wa kuingia' },
  'home.hero.slide.exterior.title': { en: 'A warm welcome from the moment you arrive', sw: 'Karibu tangu uwasili tu' },
  'home.hero.slide.exteriorAlt': {
    en: 'The exterior of {name} in {town}',
    sw: 'Nje ya jengo la {name} {town}',
  },
  'home.hero.slide.hall.label': { en: 'The halls', sw: 'Vikumbi' },
  'home.hero.slide.hall.title': { en: 'Meeting rooms ready when you are', sw: 'Vikumbi vya mikutano vilivyotayari' },
  'home.hero.slide.hallAlt': {
    en: 'A hallway and meeting space at {name}',
    sw: 'Ukumbi na njia ya kutembea katika {name}',
  },
  'home.hero.slide.parking.label': { en: 'Parking', sw: 'Maegesho' },
  'home.hero.slide.parking.title': { en: 'Secure parking, right on site', sw: 'Maegesho salama, hapa hotelini' },
  'home.hero.slide.parkingAlt': {
    en: 'The secure parking area at {name}',
    sw: 'Eneo la maegesho salama la {name}',
  },
  'home.hero.slide.frontdesk.label': { en: 'Front desk', sw: 'Mapokezi' },
  'home.hero.slide.frontdesk.title': { en: 'A real person, day or night', sw: 'Mtu halisi, mchana na usiku' },
  'home.hero.slide.frontdeskAlt': {
    en: 'The front desk at {name}',
    sw: 'Dawati la mapokezi la {name}',
  },
  'home.hero.slide.extra1.label': { en: 'Around the hotel', sw: 'Katika hoteli' },
  'home.hero.slide.extra1.title': { en: 'A closer look at {name}', sw: 'Angalia kwa karibu {name}' },
  'home.hero.slide.extra1Alt': {
    en: 'A view around {name}',
    sw: 'Mtazamo katika {name}',
  },
  'home.hero.slide.extra2.label': { en: 'Guest favourite', sw: 'Inayopendwa na wageni' },
  'home.hero.slide.extra2.title': {
    en: 'Spaces our guests come back to',
    sw: 'Maeneo wageni hupenda kurudi',
  },
  'home.hero.slide.extra2Alt': {
    en: 'Another view around {name}',
    sw: 'Mtazamo mwingine katika {name}',
  },

  'home.why.eyebrow': { en: 'Why book direct', sw: 'Kwa nini weka nafasi moja kwa moja' },
  'home.why.title': { en: 'The best rate, and a real person on the line.', sw: 'Bei bora, na mtu halisi simuoni.' },
  'home.why.text': {
    en: 'Book on our own website and keep the whole stay simple — from the first enquiry to the final receipt.',
    sw: 'Weka nafasi kwenye tovuti yetu na ufanye kukaa kwote kuwa rahisi — kutoka swali la kwanza hadi risiti ya mwisho.',
  },
  'home.why.best.title': { en: 'Best rate, guaranteed', sw: 'Bei bora, imehakikishiwa' },
  'home.why.best.text': {
    en: 'Find your room cheaper elsewhere and we will match it — plus a complimentary welcome drink.',
    sw: 'Ukipata chumba chako kwa bei ndogo mahali pengine, tutalinganisha — pamoja na kinywaji cha kukaribisha bure.',
  },
  'home.why.cancel.title': { en: 'Free cancellation', sw: 'Kughairi bila malipo' },
  'home.why.cancel.text': {
    en: 'Review the cancellation terms for your dates before confirming your stay.',
    sw: 'Kagua masharti ya kughairi ya tarehe zako kabla ya kuthibitisha kukaa kwako.',
  },
  'home.why.pay.title': { en: 'Pay with M-Pesa or card', sw: 'Lipa kwa M-Pesa au kadi' },
  'home.why.pay.text': {
    en: 'Pay online or settle at the desk. We also accept bank transfers and LPOs.',
    sw: 'Lipa mtandaoni au dawati la mapokezi. Tunapokea pia uhamisho wa benki na LPO.',
  },
  'home.why.note': {
    en: 'Direct guests enjoy a complimentary welcome drink and 10% off dining during their stay.',
    sw: 'Wageni wa moja kwa moja hupata kinywaji cha kukaribisha bure na punguzo la 10% kwenye chakula.',
  },

  'home.rooms.eyebrow': { en: 'Rooms', sw: 'Vyumba' },
  'home.rooms.title': { en: 'A room that works as hard as you do.', sw: 'Chumba kinachofanya kazi kwa bidii kama wewe.' },
  'home.rooms.text': {
    en: 'Strong WiFi, a Smart TV and an orthopedic mattress in every room. Choose the space that fits your stay.',
    sw: 'WiFi imara, TV janja na godoro la mifupa katika kila chumba. Chagua nafasi inayofaa kukaa kwako.',
  },
  'home.rooms.link': { en: 'View all rooms', sw: 'Tazama vyumba vyote' },
  'room.superior.name': { en: 'Superior Room', sw: 'Chumba cha Superior' },
  'room.superior.tagline': { en: 'Extra comfort', sw: 'Faraja zaidi' },
  'room.superior.description': {
    en: 'A king bed with an orthopedic mattress in a spacious room and bathroom. Strong WiFi, Smart TV, Safe Box, ironing facilities, room service and smart card doors. Best for couples and solo travellers wanting extra comfort.',
    sw: 'Kitanda cha king chenye godoro la mifupa katika chumba na bafu kubwa. WiFi imara, TV janja, sanduku la usalama, vifaa vya kupasia, huduma ya chumbani na milango ya kadi janja. Bora kwa wanandoa na wasafiri peke yao wanaotaka faraja zaidi.',
  },
  'room.superior.bed': { en: 'King Bed', sw: 'Kitanda cha King' },
  'room.superior.bestFor': {
    en: 'Best for couples and solo travellers wanting extra comfort',
    sw: 'Bora kwa wanandoa na wasafiri peke yao wanaotaka faraja zaidi',
  },
  'rooms.superior.bedAlt': {
    en: 'King bed with orthopedic mattress in the Superior Room',
    sw: 'Kitanda cha King chenye godoro la mifupa katika Chumba cha Superior',
  },
  'room.deluxe.name': { en: 'Deluxe Room', sw: 'Chumba cha Deluxe' },
  'room.deluxe.tagline': { en: 'Room to settle in', sw: 'Nafasi ya kukaa vizuri' },
  'room.deluxe.description': {
    en: 'A queen bed with an orthopedic mattress, a spacious room and bathroom, fridge and balcony. Strong WiFi, Smart TV, Safe Box, ironing facilities, room service and smart card doors. Best for families, business travellers and long stays.',
    sw: 'Kitanda cha queen chenye godoro la mifupa, chumba na bafu kubwa, friji na balkoni. WiFi imara, TV janja, sanduku la usalama, vifaa vya kupasia, huduma ya chumbani na milango ya kadi janja. Bora kwa familia, wasafiri wa biashara na kukaa kwa muda mrefu.',
  },
  'room.deluxe.bed': { en: 'Queen Bed', sw: 'Kitanda cha Queen' },
  'room.deluxe.bestFor': {
    en: 'Best for families, business travellers and long stays',
    sw: 'Bora kwa familia, wasafiri wa biashara na kukaa kwa muda mrefu',
  },
  'rooms.deluxe.bedAlt': {
    en: 'Queen bed with orthopedic mattress in the Deluxe Room',
    sw: 'Kitanda cha Queen chenye godoro la mifupa katika Chumba cha Deluxe',
  },
  'rooms.deluxe.balconyAlt': {
    en: 'Deluxe Room balcony',
    sw: 'Balkoni ya Chumba cha Deluxe',
  },
  'room.twin.name': { en: 'Twin Room', sw: 'Chumba cha vitanda viwili' },
  'room.twin.tagline': { en: 'Made for sharing', sw: 'Kilichotengenezwa kwa kushiriki' },
  'room.twin.description': {
    en: 'Single beds with orthopedic mattresses in a spacious room and bathroom, with a fridge. Strong WiFi, Smart TV, Safe Box, ironing facilities, room service and smart card doors. Best for friends, colleagues and family.',
    sw: 'Vitanda vya mtu mmoja vyenye magodoro ya mifupa katika chumba na bafu kubwa, pamoja na friji. WiFi imara, TV janja, sanduku la usalama, vifaa vya kupasia, huduma ya chumbani na milango ya kadi janja. Bora kwa marafiki, wafanyakazi wenzako na familia.',
  },
  'room.twin.bed': { en: 'Single Beds', sw: 'Vitanda vya mtu mmoja' },
  'room.twin.bestFor': {
    en: 'Best for friends, colleagues and family',
    sw: 'Bora kwa marafiki, wafanyakazi wenzako na familia',
  },
  'room.ensuite.name': { en: 'En-suite Room', sw: 'Chumba chenye bafu ya ndani' },
  'room.ensuite.tagline': { en: 'Private lounge', sw: 'Sebule ya faragha' },
  'room.ensuite.description': {
    en: 'A king bed with an orthopedic mattress, a spacious room and bathroom, fridge, microwave, mini kitchenette, IP phone and a spacious lounge area with seating for four. Strong WiFi, Smart TV, Safe Box, ironing facilities, room service and smart card doors. Best for VIP guests, families and special occasions.',
    sw: 'Kitanda cha king chenye godoro la mifupa, chumba na bafu kubwa, friji, microwave, jikoni ndogo, simu ya IP na sebule kubwa yenye viti vinne. WiFi imara, TV janja, sanduku la usalama, vifaa vya kupasia, huduma ya chumbani na milango ya kadi janja. Bora kwa wageni wa VIP, familia na hafla maalum.',
  },
  'room.ensuite.bed': { en: 'King Bed + Private Lounge', sw: 'Kitanda cha King + Sebule ya Faragha' },
  'room.ensuite.bestFor': {
    en: 'Best for VIP guests, families and special occasions',
    sw: 'Bora kwa wageni wa VIP, familia na hafla maalum',
  },
  'rooms.ensuite.bedAlt': {
    en: 'King bed with orthopedic mattress in the En-suite Room',
    sw: 'Kitanda cha King chenye godoro la mifupa katika Chumba chenye bafu ya ndani',
  },
  'room.popular': { en: 'Most popular', sw: 'Maarufu zaidi' },
  'room.spacious': { en: 'Spacious', sw: 'Wasaa' },
  'room.shared': { en: 'Great for sharing', sw: 'Bora kwa kushiriki' },
  'room.vip': { en: 'VIP favourite', sw: 'Chaguo la VIP' },
  'room.garden': { en: 'Garden access', sw: 'Njia ya bustani' },
  'room.longStay': { en: 'Long-stay favourite', sw: 'Chaguo la kukaa kwa muda mrefu' },
  'room.sleeps2': { en: 'Sleeps 2', sw: 'Hulala 2' },
  'room.sleeps3': { en: 'Sleeps 3', sw: 'Hulala 3' },
  'room.sqm': { en: '{count} m²', sw: '{count} m²' },

  'home.facilities.eyebrow': { en: 'Under one roof', sw: 'Chini ya paa moja' },
  'home.facilities.title': { en: 'More than a bed for the night.', sw: 'Zaidi ya kitanda cha usiku mmoja.' },
  'home.facilities.text': {
    en: 'A restaurant, coffee shop, conference hall and gym — all a short walk from your room in Kapenguria.',
    sw: 'Mgahawa, mkahawa, ukumbi wa mikutano na chumba cha mazoezi — vyote umbali mfupi kutoka chumba chako huko Kapenguria.',
  },
  'facility.restaurant.name': { en: '{restaurantName}', sw: '{restaurantName}' },
  'facility.restaurant.description': { en: 'Kenyan classics and wood-fired favourites, open all day.', sw: 'Vyakula vya jadi vya Kenya na vipendwa vya moto, wazi siku nzima.' },
  'facility.restaurant.hours': { en: '6:30am – 10:00pm daily', sw: '6:30am – 10:00pm kila siku' },
  'facility.restaurant.capacity': { en: 'Seats 80 · Open to non-guests', sw: 'Nafasi 80 · Wazi kwa wasio wageni' },
  'facility.coffee.name': { en: '{cafeName}', sw: '{cafeName}' },
  'facility.coffee.description': { en: 'Single-origin Kenyan coffee and a quiet corner to work.', sw: 'Kahawa ya Kenya ya asili moja na kona tulivu ya kufanyia kazi.' },
  'facility.coffee.hours': { en: '6:00am – 9:00pm daily', sw: '6:00am – 9:00pm kila siku' },
  'facility.coffee.capacity': { en: 'Seats 100 · Open to non-guests', sw: 'Nafasi 100 · Wazi kwa wasio wageni' },
  'facility.conference.name': { en: '{hallList}', sw: '{hallList}' },
  'facility.conference.description': { en: 'Three flexible halls for workshops, board meetings and small conferences.', sw: 'Vikumbi vitatu vinavyobadilika kwa warsha, mikutano ya bodi na makongamano madogo.' },
  'facility.conference.hours': { en: '6:00am – 9:00pm daily', sw: '6:00am – 9:00pm kila siku' },
  'facility.conference.capacity': { en: 'Up to 100 guests · Open to non-guests by booking', sw: 'Hadi wageni 100 · Wazi kwa wasio wageni kwa kuweka nafasi' },
  'facility.gym.name': { en: '{gymName}', sw: '{gymName}' },
  'facility.gym.description': { en: 'Cardio, weights and a trainer who knows your name.', sw: 'Mazoezi ya moyo, uzito na mkufunzi anayejua jina lako.' },
  'facility.gym.hours': { en: '5:00am – 9:00pm daily', sw: '5:00am – 9:00pm kila siku' },
  'facility.gym.capacity': { en: '20 at a time · Open to non-guests with a day pass', sw: 'Watu 20 kwa wakati mmoja · Wazi kwa wasio wageni kwa pasi ya siku' },

  // Facility card image alts. Swahili is machine-translated; see the
  // marketing-review note in docs/LAUNCH-CHECKLIST.md.
  'home.facilities.restaurantAlt': { en: '{restaurantName} dining room with warm lighting', sw: 'Ukumbi wa kula wa {restaurantName} wenye mwanga wa utulivu' },
  'home.facilities.coffeeAlt': { en: '{cafeName} with a long communal table and espresso bar', sw: '{cafeName} yenye meza ndefu ya pamoja na baa ya espresso' },
  'home.facilities.hallAlt': { en: '{hallName} set up for a workshop with rows of chairs', sw: '{hallName} imepangwa kwa warsha na safu za viti' },
  'home.facilities.gymAlt': { en: '{gymName} gym with cardio machines and free weights', sw: 'Chumba cha mazoezi cha {gymName} na vifaa vya moyo na uzito' },

  'rooms.heroAlt': { en: 'Warm hotel lounge at {name} with natural textures and soft seating', sw: 'Sebule ya utulivu kwenye {name} yenye muundo wa asili na viti vilivyofaa' },

  'facilities.heroAlt': { en: 'The exterior of {name} in {town}', sw: 'Nje ya jengo la {name} {town}' },
  'facilities.gymCardAlt': { en: '{gymName} gym with cardio equipment and free weights', sw: 'Chumba cha mazoezi cha {gymName} na vifaa vya moyo na uzito' },
  'conference.heroAlt': { en: '{hallName} set for a conference at {name}', sw: '{hallName} imeandaliwa kwa kongamano kwenye {name}' },
  'gym.heroAlt': { en: '{gymName} gym with cardio equipment and free weights', sw: 'Chumba cha mazoezi cha {gymName} na vifaa vya moyo na uzito' },
  'contact.heroAlt': { en: 'The entrance to {name} in {town}', sw: 'Mlango wa kuingia wa {name} {town}' },
  'offers.featuredAlt': { en: 'A calm Superior Room at {name}', sw: 'Chumba tulivu cha Superior kwenye {name}' },
  'facility.explore': { en: 'Explore', sw: 'Chunguza' },

  'home.offers.eyebrow': { en: 'Current offers', sw: 'Ofa za sasa' },
  'home.offers.title': { en: 'A little more reason to stay.', sw: 'Sababu zaidi kidogo ya kukaa.' },
  'home.offers.text': {
    en: 'Direct-only rates and seasonal packages for teams, families and neighbours.',
    sw: 'Bei za moja kwa moja na vifurushi vya msimu kwa timu, familia na majirani.',
  },
  'offer.longStay.tag': { en: 'Long stay', sw: 'Kukaa kwa muda mrefu' },
  'offer.longStay.title': { en: 'Stay 4 nights, pay for 3', sw: 'Kaa usiku 4, lipa 3' },
  'offer.longStay.description': { en: 'Settle in for a working week. The fourth night is on us when you book direct.', sw: 'Jipange kwa wiki ya kazi. Usiku wa nne ni zawadi yetu ukiweka nafasi moja kwa moja.' },
  'offer.longStay.price': { en: 'From KES 25,500 for 4 nights', sw: 'Kuanzia KES 25,500 kwa usiku 4' },
  'offer.longStay.cta': { en: 'Book this offer', sw: 'Weka ofa hii' },
  'offer.ngo.tag': { en: 'NGO rate', sw: 'Bei ya NGO' },
  'offer.ngo.title': { en: '15% off for NGO field teams', sw: 'Punguzo la 15% kwa timu za NGO' },
  'offer.ngo.description': { en: 'Show your NGO ID at check-in and save on our Superior Rooms.', sw: 'Onyesha kitambulisho cha NGO wakati wa kuingia na uokoe kwenye vyumba vya Superior.' },
  'offer.ngo.price': { en: 'From KES 7,225 per night', sw: 'Kuanzia KES 7,225 kwa usiku' },
  'offer.ngo.cta': { en: 'Book this offer', sw: 'Weka ofa hii' },
  'offer.brunch.tag': { en: 'Dining', sw: 'Chakula' },
  'offer.brunch.title': { en: 'Sunday brunch at {restaurantName}', sw: 'Brunch ya Jumapili huko {restaurantName}' },
  'offer.brunch.description': { en: 'A generous buffet, live omelette station and bottomless Kenyan coffee.', sw: 'Buffet ya kutosha, kituo cha omelette papo hapo na kahawa ya Kenya bila kikomo.' },
  'offer.brunch.price': { en: 'KES 2,500 per person', sw: 'KES 2,500 kwa mtu' },
  'offer.brunch.cta': { en: 'Reserve a table', sw: 'Weka meza' },
  'offer.meetings.tag': { en: 'Meetings', sw: 'Mikutano' },
  'offer.meetings.title': { en: 'Meet, sleep, repeat', sw: 'Kutana, lala, rudia' },
  'offer.meetings.description': { en: 'Book five rooms and receive 10% off conference hall hire for your workshop.', sw: 'Weka vyumba vitano na upate punguzo la 10% kwenye kodi ya ukumbi wa mikutano kwa warsha yako.' },
  'offer.meetings.price': { en: 'Custom quote', sw: 'Bei maalum' },
  'offer.meetings.cta': { en: 'Request a quote', sw: 'Omba bei' },
  'offers.prev': { en: 'Previous offer', sw: 'Ofa iliyotangulia' },
  'offers.next': { en: 'Next offer', sw: 'Ofa inayofuata' },
  'offers.current': { en: 'Current offers', sw: 'Ofa za sasa' },
  'offers.filterLabel': { en: 'Filter stories', sw: 'Chuja habari' },

  'home.reviews.eyebrow': { en: 'Guest reviews', sw: 'Maoni ya wageni' },
  'home.reviews.title': { en: 'Loved by people who travel for work — and for life.', sw: 'Inapendwa na wanaosafiri kwa kazi — na kwa maisha.' },
  'home.reviews.link': { en: 'Read on Google', sw: 'Soma kwenye Google' },
  'home.reviews.verified': { en: 'Verified Google review', sw: 'Maoni yaliyothibitishwa ya Google' },
  'review.wanjiku.quote': { en: 'I stayed three nights for a field visit. The Wi-Fi never dropped, the desk was proper, and the team remembered how I take my tea.', sw: 'Nilikaa usiku tatu kwa ziara ya shambani. Wi-Fi haikukatika, dawati lilikuwa la kufaa, na timu ilikumbuka ninywavyo chai.' },
  'review.wanjiku.name': { en: 'Wanjiku M.', sw: 'Wanjiku M.' },
  'review.wanjiku.role': { en: 'NGO programme officer, Kisumu', sw: 'Afisa wa programu ya NGO, Kisumu' },
  'review.daniel.quote': { en: 'Quiet, central and secure. I walked to my meetings in Kapenguria and came back to a genuinely good dinner.', sw: 'Tulivu, katikati na salama. Nilitembea hadi mikutano yangu Kapenguria na nikarudi kwa chakula cha jioni kizuri kweli.' },
  'review.daniel.name': { en: 'Daniel K.', sw: 'Daniel K.' },
  'review.daniel.role': { en: 'Business traveller, Kapenguria', sw: 'Msafiri wa biashara, Kapenguria' },
  'review.amina.quote': { en: 'We booked {hallName} for a community workshop. The catering was generous and the staff handled every small request.', sw: 'Tulibook {hallName} kwa warsha ya jamii. Chakula kilikuwa kingi na wafanyakazi walishughulikia kila ombi dogo.' },
  'review.amina.name': { en: 'Amina H.', sw: 'Amina H.' },
  'review.amina.role': { en: 'Local resident & community organiser', sw: 'Mkazi wa eneo na mratibu wa jamii' },

  'newsletter.eyebrow': { en: 'Stay in touch', sw: 'Endelea kuwasiliana' },
  'newsletter.title': { en: 'A quiet note from Kapenguria.', sw: 'Barua fupi kutoka Kapenguria.' },
  'newsletter.text': { en: 'Seasonal offers, new menus and the occasional story from Kapenguria. One email a month, never more.', sw: 'Ofa za msimu, menyu mpya na hadithi za mara kwa mara kutoka Kapenguria. Barua pepe moja kwa mwezi, si zaidi.' },
  'newsletter.placeholder': { en: 'Your email address', sw: 'Barua pepe yako' },
  'newsletter.button': { en: 'Subscribe', sw: 'Jisajili' },
  'newsletter.success': { en: 'Asante! Check your inbox for a welcome note.', sw: 'Asante! Angalia barua pepe yako kwa ujumbe wa kukaribisha.' },
  'newsletter.error': {
    en: 'We could not add you just now. Please try again or contact the hotel.',
    sw: 'Hatukuweza kukuongeza kwa sasa. Tafadhali jaribu tena au wasiliana na hoteli.',
  },
  'newsletter.privacy': { en: 'We keep your details private. Unsubscribe anytime.', sw: 'Tunahifadhi taarifa zako kwa faragha. Unaweza kujiondoa wakati wowote.' },
  'newsletter.emailLabel': { en: 'Email address', sw: 'Barua pepe' },

  'rooms.eyebrow': { en: 'Rooms & suites', sw: 'Vyumba na suites' },
  'rooms.title': { en: 'Choose your kind of calm.', sw: 'Chagua aina yako ya utulivu.' },
  'rooms.list.eyebrow': { en: 'Four ways to stay', sw: 'Njia nne za kukaa' },
  'rooms.list.title': { en: 'Rest, work, repeat.', sw: 'Pumzika, fanya kazi, rudia.' },
  'rooms.text': {
    en: 'Four room types, one standard: Strong WiFi, a Smart TV and a team that answers the phone.',
    sw: 'Aina nne za vyumba, kiwango kimoja: WiFi imara, TV janja na timu inayopokea simu.',
  },
  'rooms.note': {
    en: 'Rates shown are per room per night for one guest. Any additional guest charge will appear in your quote.',
    sw: 'Bei zinazoonyeshwa ni za chumba kwa usiku kwa mgeni mmoja. Ada ya mgeni wa ziada itaonekana kwenye bei yako.',
  },
  'rooms.amenities': { en: 'In the room', sw: 'Ndani ya chumba' },
  'rooms.gallery': { en: 'View gallery', sw: 'Tazama picha' },
  'rooms.galleryLabel': { en: 'Room photo gallery', sw: 'Picha za chumba' },
  'rooms.photoLabel': { en: 'Show photo {index}', sw: 'Onyesha picha {index}' },
  'rooms.help.title': { en: 'Not sure which room fits?', sw: 'Hujui chumba kinachofaa?' },
  'rooms.help.text': {
    en: 'Tell us how long you are staying and what you need to get done. We will recommend the right room.',
    sw: 'Tuambie unakaa muda gani na unahitaji kufanya nini. Tutakupendekeza chumba kinachofaa.',
  },
  'rooms.help.cta': { en: 'Talk to reservations', sw: 'Zungumza na mapokezi' },
  'rooms.help.heading': { en: 'Tell us how you travel.', sw: 'Tuambie unasafiri vipi.' },
  'rooms.ask.cta': { en: 'Ask a question', sw: 'Uliza swali' },
  'rooms.wifi.text': { en: '100 Mbps in every room and public space.', sw: '100 Mbps katika kila chumba na eneo la umma.' },
  'rooms.support.title': { en: '24/7 front desk', sw: 'Mapokezi 24/7' },
  'rooms.support.text': { en: 'A real person answers the phone, day or night.', sw: 'Mtu halisi anapokea simu, mchana au usiku.' },
  'rooms.alt.superiorBed': {
    en: 'King bed with orthopedic mattress in the Superior Room',
    sw: 'Kitanda cha King chenye godoro la mifupa katika Chumba cha Superior',
  },
  'rooms.alt.deluxeBed': {
    en: 'Queen bed with orthopedic mattress in the Deluxe Room',
    sw: 'Kitanda cha Queen chenye godoro la mifupa katika Chumba cha Deluxe',
  },
  'rooms.alt.twinBeds': {
    en: 'Twin single beds in the Twin Room',
    sw: 'Vitanda viwili vya mtu mmoja katika Chumba cha vitanda viwili',
  },
  'rooms.alt.ensuiteBed': {
    en: 'King bed in the En-suite Room',
    sw: 'Kitanda cha King katika Chumba chenye bafu ya ndani',
  },
  'rooms.alt.deluxeBalcony': {
    en: 'Deluxe Room with balcony',
    sw: 'Chumba cha Deluxe chenye balkoni',
  },
  'amenities.wifi': { en: 'Strong WiFi', sw: 'WiFi imara' },
  'amenities.tv': { en: 'Smart TV', sw: 'TV janja' },
  'amenities.safe': { en: 'Safe Box', sw: 'Sanduku la usalama' },
  'amenities.roomService': { en: 'Room Service', sw: 'Huduma ya chumbani' },
  'amenities.ironing': { en: 'Ironing Facilities', sw: 'Vifaa vya kupasia' },
  'amenities.smartCardDoors': { en: 'Smart Card Doors', sw: 'Milango ya kadi janja' },
  'amenities.orthopedic': { en: 'Orthopedic mattress', sw: 'Godoro la mifupa' },
  'amenities.spacious': { en: 'Spacious room and bathroom', sw: 'Chumba na bafu kubwa' },
  'amenities.singleBeds': { en: 'Single-size beds', sw: 'Vitanda vya mtu mmoja' },
  'amenities.fridge': { en: 'Fridge', sw: 'Friji' },
  'amenities.balcony': { en: 'Balcony', sw: 'Balkoni' },
  'amenities.microwave': { en: 'Microwave', sw: 'Maikrowevu' },
  'amenities.miniKitchenette': { en: 'Mini kitchenette', sw: 'Jikoni ndogo' },
  'amenities.ipPhone': { en: 'IP phone', sw: 'Simu ya IP' },
  'amenities.loungeFour': { en: 'Spacious lounge area with seating for four', sw: 'Sebule kubwa yenye viti vinne' },

  'booking.eyebrow': { en: 'Book direct', sw: 'Weka nafasi moja kwa moja' },
  'booking.title': { en: 'Your stay, step by step.', sw: 'Kukaa kwako, hatua kwa hatua.' },
  'booking.text': {
    en: 'Choose your room and board. Your cancellation terms and full amount are shown before payment.',
    sw: 'Chagua chumba na mpango wa chakula. Masharti ya kughairi na kiasi chote vitaonyeshwa kabla ya malipo.',
  },
  'step.dates': { en: 'Dates', sw: 'Tarehe' },
  'step.room': { en: 'Room', sw: 'Chumba' },
  'step.details': { en: 'Details', sw: 'Taarifa' },
  'step.payment': { en: 'Payment', sw: 'Malipo' },
  'step.confirm': { en: 'Confirmation', sw: 'Uthibitisho' },
  'booking.step1.title': { en: 'When are you travelling?', sw: 'Unasafiri lini?' },
  'booking.step1.text': { en: 'Choose your dates and how many people are coming. You can change them later, subject to availability.', sw: 'Chagua tarehe zako na idadi ya watu wanaokuja. Unaweza kubadilisha baadaye, kulingana na nafasi.' },
  'booking.step1.continue': { en: 'Choose a room', sw: 'Chagua chumba' },
  'booking.step2.title': { en: 'Pick your room and meal plan.', sw: 'Chagua chumba chako na mpango wa chakula.' },
  'booking.step2.text': { en: 'All rooms include fibre Wi-Fi, a work desk and daily housekeeping. Board rates cover one guest; each additional guest adds KES 1,500 per night.', sw: 'Vyumba vyote vinajumuisha Wi-Fi ya fibre, dawati la kazi na usafi wa kila siku. Bei za bweni ni kwa mgeni mmoja; kila mgeni wa ziada anaongeza KES 1,500 kwa usiku.' },
  'booking.step2.continue': { en: 'Add guest details', sw: 'Ongeza taarifa za mgeni' },
  'booking.checkingAvailability': { en: 'Checking availability for your dates…', sw: 'Tunaangalia nafasi kwa tarehe zako…' },
  'booking.availabilityError': { en: 'We could not check availability. Please try again.', sw: 'Hatukuweza kuangalia nafasi. Tafadhali jaribu tena.' },
  'booking.tooManyGuests': { en: 'This room sleeps fewer guests. Choose another room or reduce the party size.', sw: 'Chumba hiki kinachukua wageni wachache. Chagua chumba kingine au punguza idadi ya wageni.' },
  'booking.soldOut': { en: 'Room not available — choose another room', sw: 'Chumba hakipatikani — chagua chumba kingine' },
  'booking.roomsLeft': { en: 'rooms left', sw: 'vyumba vimebaki' },
  'booking.retry': { en: 'Try again', sw: 'Jaribu tena' },
  'booking.quoteError': { en: 'We could not price this stay. Check your dates and try again.', sw: 'Hatukuweza kukokotoa bei ya kukaa huku. Angalia tarehe zako na jaribu tena.' },
  'meal.title': { en: 'Meal plan', sw: 'Mpango wa chakula' },
  'meal.roomOnly': { en: 'Room only', sw: 'Chumba tu' },
  'meal.roomOnlyNote': { en: 'No meals included', sw: 'Hakuna chakula kilichojumuishwa' },
  'meal.breakfast': { en: 'Breakfast included', sw: 'Kifungua kinywa kimejumuishwa' },
  'meal.breakfastNote': { en: 'Breakfast for one guest', sw: 'Kifungua kinywa kwa mgeni mmoja' },
  'meal.dinner': { en: 'Dinner, bed & breakfast', sw: 'Chakula cha jioni, chumba na kifungua kinywa' },
  'meal.dinnerNote': { en: 'Dinner and breakfast for one guest', sw: 'Chakula cha jioni na kifungua kinywa kwa mgeni mmoja' },
  'meal.halfBoard': { en: 'Half board', sw: 'Nusu bweni' },
  'meal.halfBoardNote': { en: 'Breakfast and dinner for one guest', sw: 'Kifungua kinywa na chakula cha jioni kwa mgeni mmoja' },
  'meal.fullBoard': { en: 'Full board', sw: 'Bweni kamili' },
  'meal.fullBoardNote': { en: 'Breakfast, lunch and dinner for one guest', sw: 'Kifungua kinywa, chakula cha mchana na jioni kwa mgeni mmoja' },
  'booking.step3.title': { en: 'Who is staying with us?', sw: 'Nani anakaa nasi?' },
  'booking.step3.text': { en: 'We will use these details for your confirmation and to prepare your room.', sw: 'Tutatumia taarifa hizi kwa uthibitisho wako na kuandaa chumba chako.' },
  'booking.step3.continue': { en: 'Continue to payment', sw: 'Endelea kwa malipo' },
  'field.firstName': { en: 'First name', sw: 'Jina la kwanza' },
  'field.lastName': { en: 'Last name', sw: 'Jina la mwisho' },
  'field.email': { en: 'Email address', sw: 'Barua pepe' },
  'field.phone': { en: 'Phone number', sw: 'Namba ya simu' },
  'field.country': { en: 'Country', sw: 'Nchi' },
  'field.arrivalTime': { en: 'Estimated arrival time', sw: 'Muda unaotarajia kuwasili' },
  'field.requests': { en: 'Special requests', sw: 'Maombi maalum' },
  'field.requestsPlaceholder': { en: 'Quiet room, extra pillow, late check-in…', sw: 'Chumba tulivu, mto wa ziada, kuingia kwa kuchelewa…' },
  'field.terms': { en: 'I agree to the booking terms and cancellation policy.', sw: 'Nakubali masharti ya kuweka nafasi na sera ya kughairi.' },
  'field.marketing': { en: 'Send me occasional offers from {shortName} (optional).', sw: 'Nitumie ofa za mara kwa mara kutoka {shortName} (si lazima).' },
  'arrival.afternoon': { en: 'Afternoon (12pm – 4pm)', sw: 'Mchana (12pm – 4pm)' },
  'arrival.evening': { en: 'Evening (4pm – 8pm)', sw: 'Jioni (4pm – 8pm)' },
  'arrival.late': { en: 'Late (after 8pm)', sw: 'Usiku (baada ya 8pm)' },
  'arrival.early': { en: 'Morning (before 12pm)', sw: 'Asubuhi (kabla ya 12pm)' },
  'booking.step4.title': { en: 'How would you like to pay?', sw: 'Ungependa kulipa vipi?' },
  'booking.step4.text': { en: 'Choose M-Pesa, card or bank transfer. Your payment details are encrypted and never stored on our servers.', sw: 'Chagua M-Pesa, kadi au uhamisho wa benki. Taarifa zako za malipo zimesimbwa na hazihifadhiwi kwenye seva zetu.' },
  'booking.step4.continue': { en: 'Pay & confirm', sw: 'Lipa na uthibitishe' },
  'booking.purpose.label': { en: 'Purpose of stay', sw: 'Sababu ya kukaa' },
  'booking.purpose.business': { en: 'Business travel', sw: 'Safari ya kazi' },
  'booking.purpose.ngo': { en: 'NGO / mission', sw: 'NGO / misheni' },
  'booking.purpose.leisure': { en: 'Leisure', sw: 'Mapumziko' },
  'booking.purpose.local': { en: 'Local resident', sw: 'Mkazi wa hapa' },
  'payment.method': { en: 'Payment method', sw: 'Njia ya malipo' },
  'payment.mpesa': { en: 'M-Pesa', sw: 'M-Pesa' },
  'payment.mpesaText': { en: 'Enter the phone number registered to M-Pesa. We will send a payment prompt.', sw: 'Weka namba ya simu iliyosajiliwa kwa M-Pesa. Tutatuma ombi la malipo.' },
  'payment.mpesaPhone': { en: 'M-Pesa phone number', sw: 'Namba ya simu ya M-Pesa' },
  'payment.mpesaHint': { en: 'You will receive an STK push from {name}. Approve it with your PIN.', sw: 'Utapokea ombi la malipo kutoka {name}. Lidhibitishe kwa PIN yako.' },
  'payment.card': { en: 'Card', sw: 'Kadi' },
  'payment.cardText': { en: 'Visa, Mastercard and American Express are accepted.', sw: 'Visa, Mastercard na American Express zinakubaliwa.' },
  'payment.bank': { en: 'Bank transfer', sw: 'Uhamisho wa benki' },
  'payment.bankLabel': { en: 'Bank', sw: 'Benki' },
  'payment.bankIntro': { en: 'Transfer to the account below. Your room is held while we wait for funds.', sw: 'Hamisha kwenye akaunti iliyo hapa chini. Chumba chako kimehifadhiwa tunaposubiri pesa.' },
  'payment.reserveBank': { en: 'Reserve with bank transfer', sw: 'Hifadhi kwa uhamisho wa benki' },
  'payment.accountName': { en: 'Account name', sw: 'Jina la akaunti' },
  'payment.accountNumber': { en: 'Account number', sw: 'Namba ya akaunti' },
  'payment.branch': { en: 'Branch', sw: 'Tawi' },
  'payment.swift': { en: 'SWIFT', sw: 'SWIFT' },
  'payment.bankText': { en: 'We will email our bank details and hold your room for 24 hours.', sw: 'Tutatuma taarifa za benki kwa barua pepe na kuhifadhi chumba chako kwa saa 24.' },
  'payment.bankNote': { en: 'Use your booking reference as the transfer reference. Your reservation is confirmed once funds arrive.', sw: 'Tumia kumbukumbu ya kuweka nafasi kama rejeleo la uhamisho. Nafasi yako inathibitishwa pesa zikifika.' },
  'payment.lpo': { en: 'LPO accepted', sw: 'LPO inakubaliwa' },
  'payment.payNow': { en: 'Pay & confirm booking', sw: 'Lipa na uthibitishe nafasi' },
  'payment.cardSecureNote': { en: 'Card details are entered on the secure payment page. We never store card numbers.', sw: 'Taarifa za kadi zinawekwa kwenye ukurasa salama wa malipo. Hatuweki namba za kadi.' },
  'payment.bankPending': { en: 'We will hold your room while the transfer is confirmed.', sw: 'Tutahifadhi chumba chako wakati uhamisho unathibitishwa.' },
  'payment.bankDetailsSoon': { en: 'Bank details will be shown after you continue.', sw: 'Taarifa za benki zitaonyeshwa baada ya kuendelea.' },
  'payment.waitTitle': { en: 'Check your phone to approve the payment.', sw: 'Angalia simu yako ili kuthibitisha malipo.' },
  'payment.pendingTitle': { en: 'Your room is held while payment is confirmed.', sw: 'Chumba chako kimehifadhiwa wakati malipo yanathibitishwa.' },
  'payment.waitText': { en: 'We sent an M-Pesa request to {phone}. Enter your PIN to approve it. This page updates automatically.', sw: 'Tumetuma ombi la M-Pesa kwa {phone}. Weka PIN yako ili kulithibitisha. Ukurasa huu hujisasisha yenyewe.' },
  'payment.pendingText': { en: 'Complete the payment using the details below. This page updates automatically.', sw: 'Kamilisha malipo kwa kutumia taarifa zilizo hapa chini. Ukurasa huu hujisasisha yenyewe.' },
  'payment.waiting': { en: 'Waiting for confirmation…', sw: 'Tunasubiri uthibitisho…' },
  'payment.refresh': { en: 'Refresh status', sw: 'Sasisha hali' },
  'payment.retry': { en: 'Try payment again', sw: 'Jaribu malipo tena' },
  'payment.changeMethod': { en: 'Choose another method', sw: 'Chagua njia nyingine' },
  'payment.failedTitle': { en: 'Payment did not go through', sw: 'Malipo hayakufanikiwa' },
  'payment.failedText': { en: 'No money has been taken. Try again or choose another method.', sw: 'Hakuna pesa zilizochukuliwa. Jaribu tena au chagua njia nyingine.' },
  'payment.statusPending': { en: 'Payment pending', sw: 'Malipo yanasubiri' },
  'payment.failure.insufficientFunds': { en: 'There is not enough money in your M-Pesa account. Top up and try again.', sw: 'Hakuna pesa za kutosha kwenye akaunti yako ya M-Pesa. Ongeza kisha ujaribu tena.' },
  'payment.failure.cancelledOnPhone': { en: 'The request was cancelled on your phone. Try again when you are ready.', sw: 'Ombi lilighairiwa kwenye simu yako. Jaribu tena ukiwa tayari.' },
  'payment.failure.timeout': { en: 'The request timed out before it was approved. Try again.', sw: 'Ombi liliisha muda kabla ya kuthibitishwa. Jaribu tena.' },
  'payment.failure.wrongPin': { en: 'The M-Pesa PIN was not accepted. Try again with the correct PIN.', sw: 'PIN ya M-Pesa haikukubaliwa. Jaribu tena ukitumia PIN sahihi.' },
  'payment.failure.generic': { en: 'The M-Pesa request did not go through. Try again or call the front desk.', sw: 'Ombi la M-Pesa halikufaulu. Jaribu tena au piga simu mapokezi.' },
  'payment.statusSucceeded': { en: 'Payment received', sw: 'Malipo yamepokelewa' },
  'payment.statusFailed': { en: 'Payment failed', sw: 'Malipo hayakufanikiwa' },
  'payment.statusExpired': { en: 'Payment expired', sw: 'Malipo yameisha muda' },
  'payment.statusPartiallyRefunded': { en: 'Partially refunded', sw: 'Yamerejeshwa kwa sehemu' },
  'payment.statusUnknown': { en: 'Payment status unavailable', sw: 'Hali ya malipo haijulikani' },
  'payment.bookingHeld': { en: 'Your room is held. Complete payment to confirm the booking.', sw: 'Chumba chako kimehifadhiwa. Kamilisha malipo ili kuthibitisha nafasi.' },
  'payment.sandbox': { en: 'Sandbox only', sw: 'Sandbox tu' },
  'payment.sandboxText': { en: 'Complete this payment without the gateway to test the booking flow.', sw: 'Kamilisha malipo haya bila lango la malipo ili kujaribu mtiririko wa nafasi.' },
  'payment.sandboxSuccess': { en: 'Simulate successful payment', sw: 'Fanya malipo yafanikiwe' },
  'payment.sandboxFail': { en: 'Simulate failed payment', sw: 'Fanya malipo yashindikane' },
  'payment.amountDue': { en: 'Amount due', sw: 'Kiasi kinachodaiwa' },
  'payment.timeLeft': { en: 'Time left to pay', sw: 'Muda uliobaki kulipa' },
  'payment.holdExpiredTitle': { en: 'The payment window has closed', sw: 'Muda wa malipo umekwisha' },
  'payment.holdExpiredText': { en: 'The room has been released and this page has stopped checking. Start a new booking or call the front desk and we will help you.', sw: 'Chumba kimeachiliwa na ukurasa huu umeacha kuangalia. Anza kuweka nafasi mpya au piga simu mapokezi ili tukusaidie.' },
  'payment.contactDesk': { en: 'Call the front desk', sw: 'Piga simu mapokezi' },
  'payment.secure': { en: 'Secure booking · No hidden fees', sw: 'Nafasi salama · Hakuna ada za siri' },

  'payment.statusRefunded': { en: 'Refunded', sw: 'Imerudishwa' },
  'payment.statusReview': { en: 'Review required', sw: 'Inahitaji ukaguzi' },
  'payment.statusCancelled': { en: 'Cancelled', sw: 'Imeghairiwa' },

  'meta.paymentReturn.title': { en: 'Payment status — {name}', sw: 'Hali ya malipo — {name}' },
  'meta.paymentReturn.description': {
    en: 'Check the status of your card payment securely.',
    sw: 'Angalia hali ya malipo yako ya kadi kwa usalama.',
  },
  'meta.paymentCancel.title': { en: 'Payment stopped — {name}', sw: 'Malipo yamesimama — {name}' },
  'meta.paymentCancel.description': {
    en: 'Review the status of a card payment you stopped at checkout.',
    sw: 'Kagua hali ya malipo ya kadi uliyosimamisha wakati wa kulipa.',
  },

  'payment.check.eyebrow': { en: 'Card payment', sw: 'Malipo ya kadi' },
  'payment.check.returnTitle': { en: 'Your payment is being checked', sw: 'Malipo yako yanaangaliwa' },
  'payment.check.returnText': {
    en: 'We will ask the payment provider for the latest status. You can also enter your booking details to check it yourself.',
    sw: 'Tutauliza mtoa huduma wa malipo kuhusu hali ya hivi punde. Unaweza pia kuingiza taarifa za nafasi yako ili kuangalia mwenyewe.',
  },
  'payment.check.cancelTitle': { en: 'You left the payment page', sw: 'Umeondoka kwenye ukurasa wa malipo' },
  'payment.check.cancelText': {
    en: 'If you stopped the payment, no money has been taken. Check below to see what the provider recorded.',
    sw: 'Ukisimamisha malipo, hakuna pesa zilizochukuliwa. Angalia hapa chini ili kuona kilichorekodiwa na mtoa huduma.',
  },
  'payment.check.formTitle': { en: 'Check this payment', sw: 'Angalia malipo haya' },
  'payment.check.formText': {
    en: 'Enter the reference from your booking and the email address or phone number you used. We use these only to find your payment.',
    sw: 'Weka kumbukumbu ya nafasi yako na barua pepe au namba ya simu uliyotumia. Tunazitumia tu kutafuta malipo yako.',
  },
  'payment.check.submit': { en: 'Check status', sw: 'Angalia hali' },
  'payment.check.checking': { en: 'Checking…', sw: 'Inaangalia…' },
  'payment.check.contactHint': {
    en: 'Use the details from your booking. We never ask for card numbers here.',
    sw: 'Tumia taarifa ulizotumia kuweka nafasi. Hatuulizi namba za kadi hapa.',
  },
  'payment.check.statusLabel': { en: 'Payment status', sw: 'Hali ya malipo' },
  'payment.check.amountLabel': { en: 'Amount', sw: 'Kiasi' },
  'payment.check.attempts': {
    en: 'Checked {count} of {total} times.',
    sw: 'Imeangaliwa mara {count} kati ya {total}.',
  },
  'payment.check.pollLimit': {
    en: 'Automatic checks have stopped. Select “Check status” to try again.',
    sw: 'Ukaguzi wa moja kwa moja umeacha. Chagua “Angalia hali” ili kujaribu tena.',
  },
  'payment.check.retry': { en: 'Check again', sw: 'Angalia tena' },
  'payment.check.changeDetails': { en: 'Use different details', sw: 'Tumia taarifa nyingine' },
  'payment.check.helpTitle': { en: 'Need help?', sw: 'Unahitaji msaada?' },
  'payment.check.helpText': {
    en: 'Call the front desk and we will check the payment with you.',
    sw: 'Piga simu mapokezi nasi tutaangalia malipo pamoja nawe.',
  },
  'payment.check.backHome': { en: 'Back to home', sw: 'Rudi nyumbani' },
  'payment.check.live.checking': {
    en: 'Checking your payment status.',
    sw: 'Tunaangalia hali ya malipo yako.',
  },
  'payment.check.live.updated': { en: 'Payment status: {status}.', sw: 'Hali ya malipo: {status}.' },
  'payment.check.live.stopped': {
    en: 'Automatic status checks have stopped.',
    sw: 'Ukaguzi wa hali ya moja kwa moja umeacha.',
  },
  'payment.check.error.notFound': {
    en: "We couldn't find a payment with those details.",
    sw: 'Hatukuweza kupata malipo yenye taarifa hizo.',
  },
  'payment.check.error.validation': {
    en: 'Check the reference and contact details, then try again.',
    sw: 'Angalia kumbukumbu na taarifa za mawasiliano, kisha jaribu tena.',
  },
  'payment.check.error.rateLimited': {
    en: 'Too many checks. Please wait a moment and try again.',
    sw: 'Umeangalia mara nyingi. Tafadhali subia kidogo na ujaribu tena.',
  },
  'payment.check.error.generic': {
    en: "We couldn't check this payment right now. Please try again.",
    sw: 'Hatukuweza kuangalia malipo haya kwa sasa. Tafadhali jaribu tena.',
  },
  'payment.check.state.pending.title': {
    en: 'Still waiting for confirmation',
    sw: 'Bado tunasubiri uthibitisho',
  },
  'payment.check.state.pending.text': {
    en: 'The payment provider has not confirmed this payment yet. This page will keep checking for a short while.',
    sw: 'Mtoa huduma wa malipo bado hakuidhinisha malipo haya. Ukurasa huu utaendelea kuangalia kwa muda mfupi.',
  },
  'payment.check.state.succeeded.title': { en: 'Payment received', sw: 'Malipo yamepokelewa' },
  'payment.check.state.succeeded.text': {
    en: 'We have received this payment. We will email your confirmation after our team reviews it.',
    sw: 'Tumepokea malipo haya. Tutatuma uthibitisho wako kwa barua pepe baada ya timu yetu kuyakagua.',
  },
  'payment.check.state.failed.title': { en: 'Payment not completed', sw: 'Malipo hayajakamilika' },
  'payment.check.state.failed.text': {
    en: 'This payment was not completed. No money has been taken for it.',
    sw: 'Malipo haya hayajakamilika. Hakuna pesa zilizochukuliwa kwa ajili yake.',
  },
  'payment.check.state.cancelled.title': { en: 'Payment cancelled', sw: 'Malipo yameghairiwa' },
  'payment.check.state.cancelled.text': {
    en: 'This payment was cancelled at checkout. No money has been taken for it.',
    sw: 'Malipo haya yalighairiwa wakati wa kulipa. Hakuna pesa zilizochukuliwa kwa ajili yake.',
  },
  'payment.check.state.expired.title': { en: 'Payment window closed', sw: 'Muda wa malipo umekwisha' },
  'payment.check.state.expired.text': {
    en: 'This payment can no longer be completed. Start a new booking or call the front desk.',
    sw: 'Malipo haya hayawezi kukamilishwa tena. Anza nafasi mpya au piga simu mapokezi.',
  },
  'payment.check.state.refunded.title': { en: 'Payment returned', sw: 'Malipo yamerejeshwa' },
  'payment.check.state.refunded.text': {
    en: 'This payment has been returned. Contact the front desk if you think this is a mistake.',
    sw: 'Malipo haya yamerejeshwa. Wasiliana na mapokezi ikiwa unadhani kuna makosa.',
  },
  'payment.check.state.partially_refunded.title': {
    en: 'Part of the payment returned',
    sw: 'Sehemu ya malipo imerejeshwa',
  },
  'payment.check.state.partially_refunded.text': {
    en: 'Part of this payment has been returned. Call the front desk for the exact amount.',
    sw: 'Sehemu ya malipo haya imerejeshwa. Piga simu mapokezi kwa kiasi halisi.',
  },
  'payment.check.state.review.title': { en: 'Payment needs review', sw: 'Malipo yanahitaji ukaguzi' },
  'payment.check.state.review.text': {
    en: 'We are checking this payment. Our team has been notified and will email you when it is sorted out.',
    sw: 'Tunaangalia malipo haya. Timu yetu imejulishwa na itakutumia barua pepe yatakapomalizika.',
  },
  'payment.check.state.unknown.title': {
    en: 'Payment status unavailable',
    sw: 'Hali ya malipo haipatikani',
  },
  'payment.check.state.unknown.text': {
    en: 'Check the details you entered, or contact the front desk with your booking reference.',
    sw: 'Angalia taarifa ulizoingiza, au wasiliana na mapokezi ukiwa na kumbukumbu ya nafasi yako.',
  },
  'payment.check.notFoundTitle': {
    en: "We couldn't find this payment",
    sw: 'Hatukuweza kupata malipo haya',
  },
  'payment.check.state.error.title': {
    en: "We couldn't check right now",
    sw: 'Hatukuweza kuangalia kwa sasa',
  },
  'payment.check.state.error.text': {
    en: 'The check did not finish. Wait a moment, then try again or call the front desk.',
    sw: 'Ukaguzi haukukamilika. Subia kidogo, kisha jaribu tena au piga simu mapokezi.',
  },

  'summary.title': { en: 'Your stay', sw: 'Kukaa kwako' },
  'summary.room': { en: 'Room', sw: 'Chumba' },
  'summary.meal': { en: 'Meal plan', sw: 'Mpango wa chakula' },
  'summary.nights': { en: 'Nights', sw: 'Usiku' },
  'summary.roomTotal': { en: 'Accommodation & board', sw: 'Chumba na bodi' },
  'summary.discount': { en: 'Long-stay discount', sw: 'Punguzo la kukaa muda mrefu' },
  'summary.taxes': { en: 'VAT & service charge', sw: 'VAT na ada ya huduma' },
  'summary.included': { en: 'Included', sw: 'Imejumuishwa' },
  'summary.total': { en: 'Total', sw: 'Jumla' },
  'summary.payableToday': { en: 'Full amount payable today', sw: 'Kiasi chote kinalipwa leo' },
  'summary.dueByBankTransfer': { en: 'Full amount due by bank transfer', sw: 'Kiasi chote kinalipwa kwa uhamisho wa benki' },
  'summary.bankNoChargeToday': {
    en: 'No payment is taken online today. Transfer the full booking amount using the bank instructions.',
    sw: 'Hakuna malipo yanayochukuliwa mtandaoni leo. Hamisha kiasi chote cha nafasi kwa kutumia maelekezo ya benki.',
  },
  'summary.priceOnContinue': {
    en: 'Your price appears when you continue to payment.',
    sw: 'Bei yako itaonekana utakapoingia kwenye malipo.',
  },
  'summary.priceUnavailable': {
    en: 'We could not load the price for these dates.',
    sw: 'Hatukuweza kupata bei ya tarehe hizi.',
  },
  'summary.help': { en: 'Need help? Call the front desk on 0724724298.', sw: 'Unahitaji msaada? Piga mapokezi kwa 0724724298.' },
  'summary.details': { en: 'Price details', sw: 'Maelezo ya bei' },
  'summary.hide': { en: 'Hide details', sw: 'Ficha maelezo' },
  'booking.step5.title': { en: 'You are booked.', sw: 'Umeweka nafasi.' },
  'booking.step5.text': { en: 'A confirmation email is on its way. We will see you in Kapenguria.', sw: 'Barua pepe ya uthibitisho inakuja. Tutakuona Kapenguria.' },
  'confirmation.reference': { en: 'Booking reference', sw: 'Kumbukumbu ya nafasi' },
  'confirmation.emailSent': { en: 'Confirmation sent to', sw: 'Uthibitisho umetumwa kwa' },
  'confirmation.arrival': { en: 'Arrival', sw: 'Kuwasili' },
  'confirmation.departure': { en: 'Departure', sw: 'Kuondoka' },
  'confirmation.addCalendar': { en: 'Add to calendar', sw: 'Ongeza kwenye kalenda' },
  'confirmation.backHome': { en: 'Back to home', sw: 'Rudi nyumbani' },
  'confirmation.whatsapp': { en: 'Message the front desk', sw: 'Tuma ujumbe kwa mapokezi' },
  'confirmation.change': { en: 'Need to change something? Call us on 0724724298.', sw: 'Unahitaji kubadilisha kitu? Tupigie 0724724298.' },
  'confirmation.paid': { en: 'Payment received', sw: 'Malipo yamepokelewa' },
  'confirmation.awaitingPayment': { en: 'Payment pending', sw: 'Malipo yanasubiri' },
  'confirmation.confirmedText': { en: 'Your stay is confirmed. A confirmation email is on its way.', sw: 'Kukaa kwako kumethibitishwa. Barua pepe ya uthibitisho inakuja.' },
  'confirmation.heldText': { en: 'Your room is held. We will confirm as soon as the payment arrives.', sw: 'Chumba chako kimehifadhiwa. Tutathibitisha mara tu malipo yatakapofika.' },
  'confirmation.roomTotal': { en: 'Accommodation & board', sw: 'Chumba na bodi' },
  'confirmation.pending': { en: 'Payment instructions sent by email', sw: 'Maelekezo ya malipo yametumwa kwa barua pepe' },
  'confirmation.manage': { en: 'Manage this booking', sw: 'Simamia nafasi hii' },

  'manage.eyebrow': { en: 'Your reservation', sw: 'Nafasi yako' },
  'manage.title': { en: 'Manage your booking', sw: 'Simamia nafasi yako' },
  'manage.text': {
    en: 'Look up your stay with your booking reference and the email or phone number you booked with. Review the details, check payment and cancel if your plans change.',
    sw: 'Tafuta nafasi yako kwa kumbukumbu ya kuweka nafasi na barua pepe au namba ya simu uliyotumia. Kagua taarifa, angalia malipo na ughairi kama mipango yako imebadilika.',
  },
  'manage.formTitle': { en: 'Find your booking', sw: 'Tafuta nafasi yako' },
  'manage.formText': {
    en: 'Enter the reference from your confirmation email, plus one contact detail.',
    sw: 'Weka kumbukumbu kutoka barua pepe ya uthibitisho, pamoja na taarifa moja ya mawasiliano.',
  },
  'manage.reference': { en: 'Booking reference', sw: 'Kumbukumbu ya nafasi' },
  'manage.or': { en: 'or', sw: 'au' },
  'manage.contactHint': {
    en: 'We ask for only one contact detail — the email or phone number used for this booking.',
    sw: 'Tunaomba taarifa moja tu ya mawasiliano — barua pepe au namba ya simu iliyotumika kuweka nafasi hii.',
  },
  'manage.submit': { en: 'Find booking', sw: 'Tafuta nafasi' },
  'manage.searching': { en: 'Looking up your booking…', sw: 'Tunatafuta nafasi yako…' },
  'manage.startOver': { en: 'Start over', sw: 'Anza tena' },
  'manage.notFound': {
    en: 'We could not find a booking with those details. Check the reference and contact detail, then try again.',
    sw: 'Hatukuweza kupata nafasi kwa taarifa hizo. Angalia kumbukumbu na taarifa ya mawasiliano, kisha ujaribu tena.',
  },
  'manage.lookupError': {
    en: 'We could not look up that booking. Please try again.',
    sw: 'Hatukuweza kutafuta nafasi hiyo. Tafadhali jaribu tena.',
  },
  'manage.paymentStatus': { en: 'Payment', sw: 'Malipo' },
  'manage.bookedOn': { en: 'Booked on', sw: 'Iliwekwa tarehe' },
  'manage.noPayment': { en: 'No payment recorded', sw: 'Hakuna malipo yaliyorekodiwa' },
  'manage.paymentRefunded': { en: 'Refunded', sw: 'Imerudishwa' },
  'manage.cancelDeadline': {
    en: 'Free cancellation until {date}.',
    sw: 'Kughairi bila malipo hadi {date}.',
  },
  'manage.cancelDeadlinePassed': {
    en: 'The free cancellation deadline passed on {date}. Contact the front desk for options.',
    sw: 'Muda wa kughairi bila malipo uliisha {date}. Wasiliana na mapokezi kuhusu chaguo zinazopatikana.',
  },
  'manage.cancel': { en: 'Cancel this booking', sw: 'Ghairi nafasi hii' },
  'manage.cancelConfirmTitle': { en: 'Cancel this booking?', sw: 'Ghairi nafasi hii?' },
  'manage.cancelConfirmText': {
    en: 'This releases your room. If you paid, the front desk will contact you about any refund that applies.',
    sw: 'Hii itaachilia chumba chako. Kama ulilipa, mapokezi yatakuwasiliana kuhusu marejesho yanayostahili.',
  },
  'manage.cancelReason': { en: 'Reason (optional)', sw: 'Sababu (si lazima)' },
  'manage.cancelReasonPlaceholder': {
    en: 'Tell us why your plans changed',
    sw: 'Tuambie kwa nini mipango yako imebadilika',
  },
  'manage.cancelConfirm': { en: 'Yes, cancel booking', sw: 'Ndiyo, ghairi nafasi' },
  'manage.cancelKeep': { en: 'Keep booking', sw: 'Hifadhi nafasi' },
  'manage.cancelClosed': {
    en: 'This booking can no longer be cancelled online. Call the front desk and we will help.',
    sw: 'Nafasi hii haiwezi kughairiwa mtandaoni tena. Tupigie mapokezi na tutakusaidia.',
  },
  'manage.callDesk': { en: 'Call the front desk', sw: 'Piga simu mapokezi' },
  'manage.closed.cancelled': {
    en: 'This booking has been cancelled.',
    sw: 'Nafasi hii imeghairiwa.',
  },
  'manage.closed.declined': {
    en: 'This booking was declined. Call the front desk if you need help.',
    sw: 'Nafasi hii ilikataliwa. Piga simu mapokezi kama unahitaji msaada.',
  },
  'manage.closed.expired': {
    en: 'This booking expired because payment was not completed in time.',
    sw: 'Nafasi hii iliisha kwa sababu malipo hayakukamilika kwa wakati.',
  },
  'manage.cancelledTitle': { en: 'Booking cancelled', sw: 'Nafasi imeghairiwa' },
  'manage.cancelledText': {
    en: 'Your room has been released. A confirmation email is on its way.',
    sw: 'Chumba chako kimeachiliwa. Barua pepe ya uthibitisho inakuja.',
  },
  'manage.cancelledToast': {
    en: 'Booking cancelled. A confirmation email is on its way.',
    sw: 'Nafasi imeghairiwa. Barua pepe ya uthibitisho inakuja.',
  },
  'manage.cancelError': {
    en: 'We could not cancel this booking. Please call the front desk.',
    sw: 'Hatukuweza kughairi nafasi hii. Tafadhali piga simu mapokezi.',
  },
  'manage.helpTitle': { en: 'What you can do here', sw: 'Unachoweza kufanya hapa' },
  'manage.helpReview': {
    en: 'Review your room, dates and guest details.',
    sw: 'Kagua chumba, tarehe na taarifa za wageni.',
  },
  'manage.helpPayment': {
    en: 'See the latest payment status.',
    sw: 'Ona hali ya malipo ya hivi karibuni.',
  },
  'manage.helpCancel': {
    en: 'Cancel before the free cancellation deadline.',
    sw: 'Ghairi kabla ya muda wa kughairi bila malipo kuisha.',
  },
  'manage.needHelp': { en: 'Need help with this booking?', sw: 'Unahitaji msaada kuhusu nafasi hii?' },
  'manage.deskHours': {
    en: 'The front desk is open 24 hours, every day.',
    sw: 'Dawati la mapokezi liko wazi saa 24, kila siku.',
  },
  'manage.status.held': { en: 'Held', sw: 'Imehifadhiwa' },
  'manage.status.pending_payment': { en: 'Pending payment', sw: 'Inasubiri malipo' },
  'manage.status.pending_confirmation': { en: 'Pending confirmation', sw: 'Inasubiri uthibitisho' },
  'manage.status.confirmed': { en: 'Confirmed', sw: 'Imethibitishwa' },
  'manage.status.declined': { en: 'Declined', sw: 'Imekataliwa' },
  'manage.status.cancelled': { en: 'Cancelled', sw: 'Imeghairiwa' },
  'manage.status.expired': { en: 'Expired', sw: 'Imeisha muda' },
  'validation.dates': { en: 'Check-out must be after check-in.', sw: 'Kutoka lazima iwe baada ya kuingia.' },
  'validation.email': { en: 'Enter a valid email address.', sw: 'Weka barua pepe sahihi.' },
  'validation.phone': { en: 'Enter a valid phone number.', sw: 'Weka namba sahihi ya simu.' },
  'validation.phoneKe': { en: 'Enter a valid Kenyan mobile number, e.g. 0712 345 678.', sw: 'Weka namba sahihi ya simu ya Kenya, mfano 0712 345 678.' },
  'validation.terms': { en: 'Please accept the booking terms.', sw: 'Tafadhali kubali masharti ya kuweka nafasi.' },
  'validation.payment': { en: 'Choose a payment method.', sw: 'Chagua njia ya malipo.' },
  'validation.card': { en: 'Enter your card details.', sw: 'Weka taarifa za kadi yako.' },
  'validation.mpesa': { en: 'Enter the M-Pesa phone number.', sw: 'Weka namba ya simu ya M-Pesa.' },
  'validation.guestName': { en: 'Enter the guest name.', sw: 'Weka jina la mgeni.' },
  'validation.lookupContact': {
    en: 'Enter the email or phone number used for this booking.',
    sw: 'Weka barua pepe au namba ya simu iliyotumika kuweka nafasi hii.',
  },
  'toast.booking': { en: 'Payment received. Your room is confirmed.', sw: 'Malipo yamepokelewa. Chumba chako kimethibitishwa.' },
  'toast.newsletter': { en: 'You are on the list. Asante!', sw: 'Uko kwenye orodha. Asante!' },
  'toast.formSent': { en: 'Message sent. We will reply within one working day.', sw: 'Ujumbe umetumwa. Tutajibu ndani ya siku moja ya kazi.' },
  'toast.tableBooked': { en: 'Table request received. We will confirm by SMS shortly.', sw: 'Ombi la meza limepokelewa. Tutathibitisha kwa SMS hivi karibuni.' },

  'facilities.title': { en: 'Four good reasons to stay in.', sw: 'Sababu nne nzuri za kukaa ndani.' },
  'facilities.text': {
    en: 'Eat well, meet well and move well — without leaving Kapenguria. Our restaurant, café, conference hall and gym are open to hotel guests and Kapenguria residents alike.',
    sw: 'Kula vizuri, kutana vizuri na kufanya mazoezi — bila kuondoka Kapenguria. Mgahawa wetu, mkahawa, ukumbi wa mikutano na mazoezi ni wazi kwa wageni wa hoteli na wakazi wa Kapenguria.',
  },
  'facilities.openAll': { en: 'Open to everyone', sw: 'Wazi kwa kila mtu' },
  'facilities.viewMenu': { en: 'View menu', sw: 'Tazama menyu' },
  'facilities.checkHall': { en: 'Check hall availability', sw: 'Angalia nafasi ya ukumbi' },
  'facilities.buyPass': { en: 'Buy a day pass', sw: 'Nunua pasi ya siku' },
  'facilities.membership': { en: 'Membership', sw: 'Uanachama' },
  'facilities.upTo100': { en: 'Up to 100 guests', sw: 'Hadi wageni 100' },
  'facilities.dayPassFrom': { en: 'Day pass from {price}', sw: 'Pasi ya siku kuanzia {price}' },
  'facilities.dining.eyebrow': { en: 'All-day dining', sw: 'Chakula cha mchana na jioni' },
  'facilities.coffee.eyebrow': { en: 'Coffee & light bites', sw: 'Kahawa na vitafunio' },
  'facilities.conference.eyebrow': { en: 'Meetings & events', sw: 'Mikutano na hafla' },
  'facilities.gym.eyebrow': { en: 'Fitness', sw: 'Mazoezi' },
  'facilities.extra.eyebrow': { en: 'The useful things', sw: 'Mambo ya muhimu' },
  'facilities.extra.title': { en: 'Small details, taken care of.', sw: 'Maelezo madogo, yametunzwa.' },
  'facilities.extra.text': {
    en: 'The things that make a working trip easier — and a weekend feel effortless.',
    sw: 'Mambo yanayorahisisha safari ya kazi — na kufanya wikendi iwe rahisi.',
  },
  'facilities.generator': { en: '24/7 generator backup', sw: 'Jenereta ya akiba saa 24' },
  'facilities.generator.text': { en: 'Work through a power cut without missing a beat.', sw: 'Fanya kazi hata umeme ukikatika bila kuacha.' },
  'facilities.parking': { en: 'Secure parking', sw: 'Maegesho salama' },
  'facilities.parking.text': { en: 'Gated parking with 24-hour security.', sw: 'Maegesho yenye lango na ulinzi wa saa 24.' },
  'facilities.parking.galleryLabel': { en: 'Parking photo gallery', sw: 'Picha za maegesho' },
  'facilities.parking.choosePhoto': {
    en: 'Show parking photo {number}',
    sw: 'Onyesha picha ya maegesho {number}',
  },
  'facilities.accessible': { en: 'Accessible spaces', sw: 'Nafasi zinazofikika' },
  'facilities.accessible.text': { en: 'Step-free access, lifts and accessible rooms.', sw: 'Ufikiaji bila ngazi, lifti na vyumba vinavyofikika.' },
  'facilities.welcome.eyebrow': { en: 'Kapenguria, you are welcome', sw: 'Kapenguria, ukaribishwa' },
  'facilities.welcome.title': { en: 'Not staying with us? Come by anyway.', sw: 'Hukai nasi? Karibu hata hivyo.' },
  'facilities.welcome.text': {
    en: 'Local residents can book a table, hire the hall or buy a gym day pass without booking a room.',
    sw: 'Wakazi wa eneo wanaweza kuweka meza, kukodi ukumbi au kununua pasi ya mazoezi bila kuweka chumba.',
  },

  'dining.eyebrow': { en: 'Dining at {shortName}', sw: 'Chakula {shortName}' },
  'dining.chooseRoom': { en: 'Choose a dining room', sw: 'Chagua chumba cha kulia' },
  'dining.title': { en: 'A table for every kind of day.', sw: 'Meza kwa kila aina ya siku.' },
  'dining.text': {
    en: 'Breakfast meetings, long lunches and slow Sunday brunches — in the heart of Kapenguria. Both rooms are open to hotel guests and Kapenguria residents.',
    sw: 'Mikutano ya kifungua kinywa, chakula cha mchana cha muda mrefu na brunch za Jumapili — katikati ya Kapenguria. Vyumba vyote viwili ni wazi kwa wageni wa hoteli na wakazi wa Kapenguria.',
  },
  'dining.breakfast': { en: 'Breakfast from 6:30am', sw: 'Kifungua kinywa kuanzia 6:30am' },
  'dining.walkins': { en: 'Walk-ins welcome', sw: 'Karibu bila miadi' },
  'dining.menu': { en: 'Menu preview', sw: 'Muhtasari wa menyu' },
  'dining.menuNote': { en: 'A taste of the full menu', sw: 'Ladha ya menyu kamili' },
  'dining.vegetarian': { en: 'Vegetarian and vegan options available.', sw: 'Chaguo za mboga na vegan zinapatikana.' },
  'dining.workFriendly': { en: 'Laptop-friendly, with fast Wi-Fi and plug points.', sw: 'Rafiki wa kompyuta, na Wi-Fi ya haraka na soketi.' },
  'dining.bookEyebrow': { en: 'Reservations', sw: 'Nafasi za meza' },
  'dining.bookTitle': { en: 'Reserve your table', sw: 'Weka meza yako' },
  'dining.bookText': { en: 'Tell us when you are coming and we will hold the table for 15 minutes.', sw: 'Tuambie utakapokuja na tutahifadhi meza kwa dakika 15.' },
  'dining.date': { en: 'Date', sw: 'Tarehe' },
  'dining.party': { en: 'Party size', sw: 'Idadi ya watu' },
  'dining.time': { en: 'Time', sw: 'Muda' },
  'dining.name': { en: 'Full name', sw: 'Jina kamili' },
  'dining.phone': { en: 'Phone number', sw: 'Namba ya simu' },
  'dining.email': { en: 'Email (optional)', sw: 'Barua pepe (si lazima)' },
  'dining.occasion': { en: 'Occasion', sw: 'Tukio' },
  'dining.notes': { en: 'Anything we should know?', sw: 'Kuna jambo lolote tunapaswa kujua?' },
  'dining.notesPlaceholder': { en: 'High chair, quiet corner, dietary needs…', sw: 'Kiti cha mtoto, kona tulivu, mahitaji ya chakula…' },
  'dining.submit': { en: 'Request table', sw: 'Omba meza' },
  'dining.sms': { en: 'We confirm by SMS within 10 minutes during opening hours.', sw: 'Tunathibitisha kwa SMS ndani ya dakika 10 wakati wa kufungua.' },
  'dining.checking': { en: 'Checking table availability…', sw: 'Inaangalia nafasi za meza…' },
  'dining.availabilityError': {
    en: 'We could not check table availability. You can still send a request and we will confirm by SMS.',
    sw: 'Hatukuweza kuangalia nafasi za meza. Bado unaweza kutuma ombi na tutathibitisha kwa SMS.',
  },
  'dining.slotFull': { en: 'Full', sw: 'Imejaa' },
  'dining.seatsLeft': { en: '{count} seats left', sw: 'Nafasi {count} zimesalia' },
  'dining.submitError': {
    en: 'We could not send your table request. Please try again or call us.',
    sw: 'Hatukuweza kutuma ombi lako la meza. Tafadhali jaribu tena au tupigie simu.',
  },
  'dining.successTitle': { en: 'Your table request is in.', sw: 'Ombi lako la meza limepokelewa.' },
  'dining.successText': {
    en: 'We will send an SMS confirmation shortly. If you are running late, call us on 0724724298.',
    sw: 'Tutatuma uthibitisho wa SMS hivi karibuni. Ukichelewa, tupigie 0724724298.',
  },
  'dining.reference': { en: 'Reference', sw: 'Kumbukumbu' },
  'dining.another': { en: 'Book another table', sw: 'Weka meza nyingine' },
  'dining.coffeeEyebrow': { en: 'Coffee shop', sw: 'Duka la kahawa' },
  'dining.coffeeTitle': { en: 'No booking needed.', sw: 'Hakuna haja ya kuweka nafasi.' },
  'dining.coffeeText': {
    en: '{cafeName} is walk-in only. Come in, find a seat and order at the counter.',
    sw: '{cafeName} inapokea wageni bila miadi. Ingia, tafuta kiti na uagize kaunta.',
  },
  'dining.coffeeWalkIn': { en: 'Walk-ins only, all day', sw: 'Bila miadi, siku nzima' },
  'dining.coffeeNote': {
    en: 'Planning a group of eight or more? Call ext. 3 and we will set aside space for you.',
    sw: 'Unapanga kikundi cha watu wanane au zaidi? Piga ext. 3 na tutakutafutia nafasi.',
  },
  'occasion.meal': { en: 'Just a meal', sw: 'Chakula tu' },
  'occasion.birthday': { en: 'Birthday', sw: 'Siku ya kuzaliwa' },
  'occasion.anniversary': { en: 'Anniversary', sw: 'Kumbukumbu ya ndoa' },
  'occasion.business': { en: 'Business', sw: 'Biashara' },
  'occasion.family': { en: 'Family gathering', sw: 'Mkutano wa familia' },

  'menu.nyama.name': { en: 'Nyama choma platter', sw: 'Sahani ya nyama choma' },
  'menu.nyama.desc': { en: 'Charcoal-grilled beef and goat with kachumbari.', sw: 'Nyama ya ng ombe na mbuzi iliyochomwa kwa mkaa pamoja na kachumbari.' },
  'menu.tilapia.name': { en: 'Whole tilapia', sw: 'Tilapia mzima' },
  'menu.tilapia.desc': { en: 'From Lake Victoria, grilled with lemon and herbs.', sw: 'Kutoka Ziwa Victoria, imechomwa na limau na mitishamba.' },
  'menu.biryani.name': { en: 'Chicken biryani', sw: 'Biryani ya kuku' },
  'menu.biryani.desc': { en: 'Slow-cooked with cardamom and fried onions.', sw: 'Iliyopikwa polepole na iliki na vitunguu vya kukaanga.' },
  'menu.sukuma.name': { en: 'Sukuma wiki & ugali', sw: 'Sukuma wiki na ugali' },
  'menu.sukuma.desc': { en: 'Greens, maize meal and a little chilli.', sw: 'Mboga za sukuma, ugali na pilipili kidogo.' },
  'menu.chapati.name': { en: 'Chapati beef stew', sw: 'Mchuzi wa ng ombe na chapati' },
  'menu.chapati.desc': { en: 'Slow-braised beef with soft chapati.', sw: 'Nyama ya ng ombe iliyopikwa polepole na chapati laini.' },
  'menu.pourover.name': { en: 'Kenyan AA pour-over', sw: 'Kahawa ya Kenya AA' },
  'menu.pourover.desc': { en: 'Single-origin, brewed to order.', sw: 'Kahawa ya asili moja, inapikwa papo hapo.' },
  'menu.chai.name': { en: 'Masala chai', sw: 'Chai ya masala' },
  'menu.chai.desc': { en: 'Spiced tea with milk.', sw: 'Chai ya viungo na maziwa.' },
  'menu.avocado.name': { en: 'Avocado toast with ndengu', sw: 'Tosti ya parachichi na ndengu' },
  'menu.avocado.desc': { en: 'Sourdough, smashed avocado and green grams.', sw: 'Mkate wa sourdough, parachichi na ndengu.' },
  'menu.mandazi.name': { en: 'Mandazi & honey', sw: 'Mandazi na asali' },
  'menu.mandazi.desc': { en: 'Warm coconut mandazi with wild honey.', sw: 'Mandazi ya nazi ya moto na asali.' },
  'menu.samosa.name': { en: 'Beef samosa', sw: 'Samosa ya nyama' },
  'menu.samosa.desc': { en: 'Crisp pastry, spiced beef and tamarind.', sw: 'Keki ya samosa, nyama ya viungo na tamarind.' },

  'conference.eyebrow': { en: 'Meetings & events', sw: 'Mikutano na hafla' },
  'conference.bookingType': { en: 'Booking type', sw: 'Aina ya kuweka nafasi' },
  'conference.title': { en: 'A room that adapts to your agenda.', sw: 'Chumba kinachobadilika kulingana na ajenda yako.' },
  'conference.text': {
    en: 'Choose from {hallList} — flexible spaces for workshops, board meetings and small conferences, five minutes from Kapenguria town centre, with everything you need under one roof.',
    sw: 'Chagua kati ya {hallList} — nafasi zinazobadilika kwa warsha, mikutano ya bodi na makongamano madogo, dakika tano kutoka katikati ya mji wa Kapenguria, na kila kitu unachohitaji chini ya paa moja.',
  },
  'conference.halls.eyebrow': { en: 'Choose your hall', sw: 'Chagua ukumbi' },
  'conference.halls.title': { en: 'Three halls, one events team.', sw: 'Vikumbi vitatu, timu moja ya hafla.' },
  'conference.halls.text': {
    en: 'Tell us which hall you need and the events team will confirm the layout, capacity and catering for your date.',
    sw: 'Tuambie ni ukumbi upi unahitaji na timu ya hafla itathibitisha mpangilio, uwezo na chakula kwa tarehe yako.',
  },
  'conference.halls.cardText': {
    en: 'Ask the events team about layouts, capacity and availability.',
    sw: 'Uliza timu ya hafla kuhusu mpangilio, uwezo na upatikanaji.',
  },
  'conference.halls.slideLabel': { en: 'Hall {current} of {total}', sw: 'Ukumbi {current} kati ya {total}' },
  'conference.halls.choose': { en: 'Show a hall', sw: 'Onyesha ukumbi' },
  'conference.halls.galleryLabel': { en: 'Hall photo gallery', sw: 'Picha za ukumbi' },
  'conference.halls.choosePhoto': { en: 'Show photo {number}', sw: 'Onyesha picha {number}' },
  'conference.halls.previous': { en: 'Previous hall', sw: 'Ukumbi uliotangulia' },
  'conference.halls.next': { en: 'Next hall', sw: 'Ukumbi ufuatao' },
  'conference.halls.kopochAlt': { en: 'Kopoch Hall set up for a conference', sw: 'Ukumbi wa Kopoch ulioandaliwa kwa kongamano' },
  'conference.halls.atteloAlt': { en: 'The Attelo Hall set up for a workshop', sw: 'Ukumbi wa Attelo ulioandaliwa kwa warsha' },
  'conference.halls.boardroomAlt': { en: 'The Executive Board Room set for a meeting', sw: 'Ukumbi wa Bodi ulioandaliwa kwa mkutano' },
  'conference.requestQuotation': {
    en: 'Request a quotation',
    sw: 'Omba bei',
  },
  'conference.cta': { en: 'Check availability', sw: 'Angalia nafasi' },
  'conference.statGuests': { en: 'Theatre guests', sw: 'Wageni wa theatre' },
  'conference.statSize': { en: 'Floor space', sw: 'Eneo la sakafu' },
  'conference.statWifi': { en: 'Mbps Wi-Fi', sw: 'Mbps Wi-Fi' },
  'conference.statPower': { en: 'Power backup', sw: 'Umeme wa akiba' },
  'conference.layouts.eyebrow': { en: 'Room layouts', sw: 'Mipangilio ya chumba' },
  'conference.layouts.title': { en: 'Set up for the way you meet.', sw: 'Imepangwa kwa jinsi unavyokutana.' },
  'conference.layouts.text': {
    en: 'We will arrange the room before you arrive. Tell us the format and we will set the chairs, tables and screen to match.',
    sw: 'Tutapanga chumba kabla ya kuwasili. Tuambie muundo na tutaweka viti, meza na skrini kulingana na hilo.',
  },
  'layout.theatre': { en: 'Theatre', sw: 'Theatre' },
  'layout.theatre.cap': { en: 'Up to 100 guests', sw: 'Hadi wageni 100' },
  'layout.theatre.desc': { en: 'Rows of chairs facing the screen — best for presentations.', sw: 'Mistari ya viti inayoelekea skrini — bora kwa mawasilisho.' },
  'layout.boardroom': { en: 'Boardroom', sw: 'Chumba cha bodi' },
  'layout.boardroom.cap': { en: 'Up to 24 guests', sw: 'Hadi wageni 24' },
  'layout.boardroom.desc': { en: 'One table, every voice heard — best for decisions.', sw: 'Meza moja, kila sauti inasikika — bora kwa maamuzi.' },
  'layout.ushape': { en: 'U-shape', sw: 'Umbo la U' },
  'layout.ushape.cap': { en: 'Up to 30 guests', sw: 'Hadi wageni 30' },
  'layout.ushape.desc': { en: 'Open centre for discussion — best for workshops.', sw: 'Katikati wazi kwa majadiliano — bora kwa warsha.' },
  'layout.classroom': { en: 'Classroom', sw: 'Darasa' },
  'layout.classroom.cap': { en: 'Up to 60 guests', sw: 'Hadi wageni 60' },
  'layout.classroom.desc': { en: 'Tables in rows — best for training with notes.', sw: 'Meza kwa mistari — bora kwa mafunzo na maelezo.' },
  'conference.included.eyebrow': { en: 'Included as standard', sw: 'Imejumuishwa kwa kawaida' },
  'conference.included.title': { en: 'The practical things, already in the room.', sw: 'Mambo ya vitendo, tayari ndani ya chumba.' },
  'conference.equipment.projector': { en: 'Projector & 2m screen', sw: 'Projekta na skrini ya 2m' },
  'conference.equipment.projectorNote': { en: 'HDMI and USB-C ready.', sw: 'Tayari kwa HDMI na USB-C.' },
  'conference.equipment.sound': { en: 'Sound & microphones', sw: 'Sauti na maikrofoni' },
  'conference.equipment.soundNote': { en: 'Two handheld mics and a lapel mic.', sw: 'Maikrofoni mbili za mkono na moja ya lapel.' },
  'conference.equipment.wifi': { en: 'Fibre Wi-Fi', sw: 'Wi-Fi ya fibre' },
  'conference.equipment.wifiNote': { en: '100 Mbps, no guest limit.', sw: '100 Mbps, bila kikomo cha wageni.' },
  'conference.equipment.flipchart': { en: 'Flipchart & markers', sw: 'Flipchart na kalamu' },
  'conference.equipment.flipchartNote': { en: 'Two easels, paper and pens.', sw: 'Easel mbili, karatasi na kalamu.' },
  'conference.equipment.water': { en: 'Water & mints', sw: 'Maji na peremende' },
  'conference.equipment.waterNote': { en: 'Refilled through the day.', sw: 'Hujazwa tena mchana wote.' },
  'conference.equipment.host': { en: 'On-site host', sw: 'Mkaribishaji wa eneo' },
  'conference.equipment.hostNote': { en: 'A staff member on call all day.', sw: 'Mfanyakazi anayepatikana siku nzima.' },
  'conference.catering.eyebrow': { en: 'Catering', sw: 'Chakula' },
  'conference.catering.title': { en: 'Fuel the room.', sw: 'Weka nishati chumbani.' },
  'conference.catering.text': { en: 'Simple, generous food from {restaurantName} — served on time and cleared quietly.', sw: 'Chakula rahisi na kingi kutoka {restaurantName} — kinatumwa kwa wakati na kusafishwa kwa utulivu.' },
  'catering.tea': { en: 'Tea & coffee break', sw: 'Pumziko la chai na kahawa' },
  'catering.teaDesc': { en: 'Two teas, coffee, mandazi and fruit.', sw: 'Chai mbili, kahawa, mandazi na matunda.' },
  'catering.lunch': { en: 'Working lunch', sw: 'Chakula cha mchana cha kazi' },
  'catering.lunchDesc': { en: 'Buffet with two mains, salads and dessert.', sw: 'Buffet na vyakula viwili vikuu, saladi na dessert.' },
  'catering.full': { en: 'Full-day package', sw: 'Kifurushi cha siku nzima' },
  'catering.fullDesc': { en: 'Morning tea, lunch and afternoon tea.', sw: 'Chai ya asubuhi, chakula cha mchana na chai ya jioni.' },
  'catering.note': { en: 'Prices per person. Vegetarian, vegan and halal options available — tell us about allergies.', sw: 'Bei kwa mtu. Chaguo za mboga, vegan na halal zinapatikana — tuambie kuhusu mzio.' },
  'conference.book.eyebrow': { en: 'Book the hall', sw: 'Weka ukumbi' },
  'conference.book.title': { en: 'Check your date.', sw: 'Angalia tarehe yako.' },
  'conference.book.text': { en: 'Pick a date to see availability. Book instantly for simple meetings, or ask for a written quote for larger events.', sw: 'Chagua tarehe kuona nafasi. Weka nafasi papo hapo kwa mikutano rahisi, au omba bei kwa maandishi kwa hafla kubwa.' },
  'conference.calendar': { en: 'Next 10 days', sw: 'Siku 10 zijazo' },
  'conference.calendarNote': { en: 'Availability is indicative. We confirm every request within two working hours.', sw: 'Nafasi ni dalili. Tunathibitisha kila ombi ndani ya saa mbili za kazi.' },
  'availability.available': { en: 'Available', sw: 'Inapatikana' },
  'availability.limited': { en: 'Few slots', sw: 'Nafasi chache' },
  'availability.full': { en: 'Full', sw: 'Imejaa' },
  'availability.checking': { en: 'Checking…', sw: 'Inaangalia…' },
  'conference.help': { en: 'Prefer to talk it through? Call 0724724298.', sw: 'Unapendelea kuzungumza? Piga 0724724298.' },
  'conference.availabilityError': {
    en: 'We could not load live availability. You can still send a request and the events team will confirm.',
    sw: 'Hatukuweza kupakia nafasi za sasa. Bado unaweza kutuma ombi na timu ya hafla itathibitisha.',
  },
  'conference.cateringLabel': { en: 'Catering (optional)', sw: 'Chakula (si lazima)' },
  'conference.submitError': {
    en: 'We could not send your request. Please try again or call the events team.',
    sw: 'Hatukuweza kutuma ombi lako. Tafadhali jaribu tena au wapigie timu ya hafla.',
  },
  'conference.tabInstant': { en: 'Request a booking', sw: 'Omba nafasi' },
  'conference.tabQuote': { en: 'Request a quote', sw: 'Omba bei' },
  'conference.date': { en: 'Event date', sw: 'Tarehe ya hafla' },
  'conference.dateUnavailable': {
    en: 'This session is unavailable. Choose another date or session.',
    sw: 'Kipindi hiki hakipatikani. Chagua tarehe au kipindi kingine.',
  },
  'conference.hall': { en: 'Conference hall', sw: 'Ukumbi wa mkutano' },
  'conference.selectHall': { en: 'Select a hall', sw: 'Chagua ukumbi' },
  'conference.session': { en: 'Session', sw: 'Kipindi' },
  'conference.layout': { en: 'Room layout', sw: 'Mpangilio wa chumba' },
  'conference.guests': { en: 'Guests', sw: 'Wageni' },
  'conference.name': { en: 'Contact name', sw: 'Jina la mhusika' },
  'conference.company': { en: 'Organisation (optional)', sw: 'Taasisi (si lazima)' },
  'conference.email': { en: 'Email', sw: 'Barua pepe' },
  'conference.phone': { en: 'Phone', sw: 'Simu' },
  'conference.quoteLabel': { en: 'Tell us about your event', sw: 'Tuambie kuhusu hafla yako' },
  'conference.quotePlaceholder': { en: 'Purpose, agenda, catering, accessibility needs…', sw: 'Madhumuni, ajenda, chakula, mahitaji ya ufikiaji…' },
  'conference.instantSubmit': { en: 'Request the hall', sw: 'Omba ukumbi' },
  'conference.quoteSubmit': { en: 'Request a quote', sw: 'Omba bei' },
  'conference.instantNote': { en: 'No payment now. The events team confirms within two working hours.', sw: 'Hakuna malipo sasa. Timu ya hafla inathibitisha ndani ya saa mbili za kazi.' },
  'conference.quoteNote': { en: 'We reply with a written quote within one working day.', sw: 'Tunajibu na bei ya maandishi ndani ya siku moja ya kazi.' },
  'conference.successTitle': { en: 'Your request is in.', sw: 'Ombi lako limepokelewa.' },
  'conference.successText': { en: 'A member of the events team will confirm by email and phone within two working hours.', sw: 'Mwanachama wa timu ya hafla atathibitisha kwa barua pepe na simu ndani ya saa mbili za kazi.' },
  'conference.another': { en: 'Make another request', sw: 'Fanya ombi lingine' },
  'session.morning': { en: 'Morning (8am – 12pm)', sw: 'Asubuhi (8am – 12pm)' },
  'session.afternoon': { en: 'Afternoon (1pm – 5pm)', sw: 'Mchana (1pm – 5pm)' },
  'session.halfDay': { en: 'Half day (8am – 1pm)', sw: 'Nusu siku (8am – 1pm)' },
  'session.full': { en: 'Full day (8am – 5pm)', sw: 'Siku nzima (8am – 5pm)' },

  'gym.eyebrow': { en: '{gymName}', sw: '{gymName}' },
  'gym.title': { en: 'Small gym. Serious habits.', sw: 'Mazoezi madogo. Tabia kubwa.' },
  'gym.text': {
    en: 'A calm, well-equipped space for hotel guests and Kapenguria residents — open early, open late, with a trainer who knows your name.',
    sw: 'Nafasi tulivu na yenye vifaa kwa wageni wa hoteli na wakazi wa Kapenguria — hufungua mapema, hufunga jioni, na mkufunzi anayejua jina lako.',
  },
  'gym.bookDayPass': { en: 'Book a day pass', sw: 'Weka pasi ya siku' },
  'gym.viewMembership': { en: 'View membership', sw: 'Tazama uanachama' },
  'gym.openEarly': { en: 'Open from 5:00am', sw: 'Hufungua kuanzia 5:00am' },
  'gym.showers': { en: 'Showers & towels', sw: 'Maji ya kuoga na taulo' },
  'gym.dayFrom': { en: 'Day pass from {price}', sw: 'Pasi ya siku kuanzia {price}' },
  'gym.dayFromValue': { en: 'Day pass {price}', sw: 'Pasi ya siku {price}' },
  'gym.equipment.cardio': { en: 'Cardio', sw: 'Mazoezi ya moyo' },
  'gym.equipment.cardioText': { en: 'Treadmills, rower and bikes.', sw: 'Treadmill, rower na baiskeli.' },
  'gym.equipment.strength': { en: 'Strength', sw: 'Nguvu' },
  'gym.equipment.strengthText': { en: 'Rack, benches and dumbbells to 40kg.', sw: 'Rack, benches na dumbbells hadi 40kg.' },
  'gym.equipment.functional': { en: 'Functional', sw: 'Mazoezi ya utendaji' },
  'gym.equipment.functionalText': { en: 'Kettlebells, ropes and mats.', sw: 'Kettlebells, kamba na mikeka.' },
  'gym.equipment.changing': { en: 'Changing rooms', sw: 'Vyumba vya kubadilisha' },
  'gym.equipment.changingText': { en: 'Showers, lockers and fresh towels.', sw: 'Maji ya kuoga, makabati na taulo safi.' },
  'gym.pricing.eyebrow': { en: 'Membership', sw: 'Uanachama' },
  'gym.pricing.title': { en: 'Pay as you go, or settle in.', sw: 'Lipa kila unapokuja, au kaa kwa muda.' },
  'gym.pricing.text': { en: 'Every pass includes the full gym, changing rooms and a towel. No joining fee, no long contract.', sw: 'Kila pasi inajumuisha mazoezi yote, vyumba vya kubadilisha na taulo. Hakuna ada ya kujiunga, hakuna mkataba mrefu.' },
  'plan.day': { en: 'Day pass', sw: 'Pasi ya siku' },
  'plan.day.period': { en: 'per visit', sw: 'kwa ziara' },
  'plan.day.desc': { en: 'Full access for one day, including towel and locker.', sw: 'Ufikiaji kamili kwa siku moja, pamoja na taulo na kabati.' },
  'plan.monthly': { en: 'Monthly', sw: 'Kila mwezi' },
  'plan.monthly.period': { en: 'per month', sw: 'kwa mwezi' },
  'plan.monthly.desc': { en: 'Unlimited visits, group classes and one guest pass a month.', sw: 'Ziara bila kikomo, madarasa ya kikundi na pasi moja ya mgeni kwa mwezi.' },
  'plan.quarterly': { en: 'Quarterly', sw: 'Kila robo mwaka' },
  'plan.quarterly.period': { en: 'per 3 months', sw: 'kwa miezi 3' },
  'plan.quarterly.desc': { en: 'Everything in monthly, with two weeks free.', sw: 'Kila kitu cha kila mwezi, na wiki mbili bure.' },
  'plan.annual': { en: 'Annual', sw: 'Kila mwaka' },
  'plan.annual.period': { en: 'per year', sw: 'kwa mwaka' },
  'plan.annual.desc': { en: 'Two months free, plus priority class booking.', sw: 'Miezi miwili bure, pamoja na kipaumbele cha madarasa.' },
  'plan.popular': { en: 'Most popular', sw: 'Maarufu zaidi' },
  'plan.choose': { en: 'Choose plan', sw: 'Chagua mpango' },
  'plan.include.access': { en: 'Full gym access', sw: 'Ufikiaji kamili wa mazoezi' },
  'plan.include.locker': { en: 'Locker and towel', sw: 'Kabati na taulo' },
  'plan.include.orientation': { en: 'Trainer orientation', sw: 'Maelekezo ya mkufunzi' },
  'plan.include.unlimited': { en: 'Unlimited gym access', sw: 'Ufikiaji wa mazoezi bila kikomo' },
  'plan.include.classes': { en: 'All group classes', sw: 'Madarasa yote ya kikundi' },
  'plan.include.guest': { en: 'One guest pass a month', sw: 'Pasi moja ya mgeni kwa mwezi' },
  'plan.include.programme': { en: 'Personal programme review', sw: 'Tathmini ya mpango wa kibinafsi' },
  'plan.include.priority': { en: 'Priority class booking', sw: 'Kipaumbele cha kuweka madarasa' },
  'gym.joinMonthly': { en: 'Join monthly', sw: 'Jiunge kila mwezi' },
  'gym.corporate': { en: 'Corporate rates for teams of five or more — ask the front desk.', sw: 'Bei za kampuni kwa timu za watu watano au zaidi — uliza mapokezi.' },
  'gym.hours.eyebrow': { en: 'Opening hours', sw: 'Saa za kufungua' },
  'gym.hours.title': { en: 'Early starts, late finishes.', sw: 'Kuanza mapema, kumaliza jioni.' },
  'gym.hours.daily': { en: 'Daily', sw: 'Kila siku' },
  'gym.hours.weekdays': { en: 'Monday – Friday', sw: 'Jumatatu – Ijumaa' },
  'gym.hours.saturday': { en: 'Saturday', sw: 'Jumamosi' },
  'gym.hours.sunday': { en: 'Sunday', sw: 'Jumapili' },
  'gym.hours.holidays': { en: 'Public holidays', sw: 'Sikukuu za umma' },
  'gym.hours.note': { en: 'Last entry is 30 minutes before closing. Hotel guests under 16 must be accompanied by an adult.', sw: 'Kuingia kwa mwisho ni dakika 30 kabla ya kufunga. Wageni wa hoteli chini ya miaka 16 lazima wawe na mtu mzima.' },
  'gym.classes.eyebrow': { en: 'Group classes', sw: 'Madarasa ya kikundi' },
  'gym.classes.title': { en: 'Move together.', sw: 'Fanya mazoezi pamoja.' },
  'gym.classes.text': { en: 'Included with monthly, quarterly and annual memberships. Ask the front desk about classes on a day pass.', sw: 'Imejumuishwa na uanachama wa mwezi, robo mwaka na mwaka. Uliza mapokezi kuhusu madarasa ukiwa na pasi ya siku.' },
  'gym.classes.cta': { en: 'Ask about classes', sw: 'Uliza kuhusu madarasa' },
  'class.yoga': { en: 'Sunrise yoga', sw: 'Yoga ya mawio' },
  'class.yogaTime': { en: 'Tuesday & Thursday · 6:30am', sw: 'Jumanne na Alhamisi · 6:30am' },
  'class.spin': { en: 'Spin', sw: 'Spin' },
  'class.spinTime': { en: 'Monday, Wednesday & Friday · 6:00pm', sw: 'Jumatatu, Jumatano na Ijumaa · 6:00pm' },
  'class.strength': { en: 'Strength circuit', sw: 'Mzunguko wa nguvu' },
  'class.strengthTime': { en: 'Saturday · 9:00am', sw: 'Jumamosi · 9:00am' },
  'gym.dialog.title': { en: 'Book a day pass', sw: 'Weka pasi ya siku' },
  'gym.dialog.text': { en: 'Choose your day and pay securely with M-Pesa. Your day pass and QR code appear here as soon as the payment is confirmed.', sw: 'Chagua siku yako na ulipe kwa usalama kupitia M-Pesa. Pasi yako ya siku na msimbo wa QR vitaonekana hapa mara tu malipo yanapothibitishwa.' },
  'gym.dialog.name': { en: 'Full name', sw: 'Jina kamili' },
  'gym.dialog.phone': { en: 'Phone number', sw: 'Namba ya simu' },
  'gym.dialog.date': { en: 'Day of visit', sw: 'Siku ya ziara' },
  'gym.dialog.submit': { en: 'Pay & reserve', sw: 'Lipa na uhifadhi' },
  'gym.dialog.note': { en: '{price} per person, paid by M-Pesa. Towel and locker included.', sw: '{price} kwa mtu, hulipwa kwa M-Pesa. Taulo na kabati vimejumuishwa.' },
  'gym.dialog.noteValue': {
    en: '{price} per person, paid by M-Pesa. Towel and locker included.',
    sw: '{price} kwa mtu, hulipwa kwa M-Pesa. Taulo na kabati vimejumuishwa.',
  },
  'gym.dialog.checking': { en: 'Checking places…', sw: 'Inaangalia nafasi…' },
  'gym.dialog.remaining': { en: '{count} places left', sw: 'Nafasi {count} zimesalia' },
  'gym.dialog.full': {
    en: 'The gym is fully booked for this date. Please choose another day.',
    sw: 'Mazoezi yamejaa kwa tarehe hii. Tafadhali chagua siku nyingine.',
  },
  'gym.dialog.availabilityError': {
    en: 'We could not check gym availability. You can still send a request.',
    sw: 'Hatukuweza kuangalia nafasi za mazoezi. Bado unaweza kutuma ombi.',
  },
  'gym.dialog.submitError': {
    en: 'We could not reserve your day pass. Please try again or call the front desk.',
    sw: 'Hatukuweza kuhifadhi pasi yako ya siku. Tafadhali jaribu tena au piga simu mapokezi.',
  },
  'gym.dialog.successTitle': { en: 'Day pass confirmed', sw: 'Pasi ya siku imethibitishwa' },
  'gym.dialog.successText': {
    en: 'Show this QR code at reception on the day of your visit.',
    sw: 'Onyesha msimbo huu wa QR mapokezi siku ya ziara yako.',
  },
  'gym.dialog.done': { en: 'Done', sw: 'Imekamilika' },
  'gym.pay.pendingTitle': { en: 'Check your phone', sw: 'Angalia simu yako' },
  'gym.pay.pendingText': {
    en: 'Approve the M-Pesa request on {phone}. This page updates automatically.',
    sw: 'Kubali ombi la M-Pesa kwenye {phone}. Ukurasa huu hujisasisha yenyewe.',
  },
  'gym.pay.failedTitle': { en: 'Payment not completed', sw: 'Malipo hayakukamilika' },
  'gym.pay.failedText': {
    en: 'The M-Pesa request did not go through. You can try again or call the front desk.',
    sw: 'Ombi la M-Pesa halikufaulu. Unaweza kujaribu tena au kupiga simu mapokezi.',
  },
  'gym.pay.retry': { en: 'Try payment again', sw: 'Jaribu malipo tena' },
  'gym.pay.amount': { en: 'Amount', sw: 'Kiasi' },
  'gym.pay.reference': { en: 'Day pass reference', sw: 'Kumbukumbu ya pasi ya siku' },
  'gym.pay.paymentReference': { en: 'Payment reference', sw: 'Kumbukumbu ya malipo' },
  'gym.pay.qrAlt': { en: 'QR code for day pass {reference}', sw: 'Msimbo wa QR wa pasi ya siku {reference}' },
  'gym.pay.qrNote': {
    en: 'Reception scans this code to admit you. Screenshot it or keep this page open.',
    sw: 'Mapokezi huchanganua msimbo huu ili kukuruhusu kuingia. Piga picha au weka ukurasa huu wazi.',
  },
  'gym.pay.initError': {
    en: 'We could not start the M-Pesa payment. Please try again.',
    sw: 'Hatukuweza kuanzisha malipo ya M-Pesa. Tafadhali jaribu tena.',
  },
  'gym.pay.waiting': { en: 'Waiting for M-Pesa…', sw: 'Tunasubiri M-Pesa…' },
  'gym.pay.confirmationTitle': {
    en: 'Payment received',
    sw: 'Malipo yamepokelewa',
  },
  'gym.pay.confirmationText': {
    en: 'We are confirming your day pass. The QR code will appear as soon as confirmation is complete.',
    sw: 'Tunathibitisha pasi yako ya siku. Msimbo wa QR utaonekana mara uthibitisho ukikamilika.',
  },
  'gym.pay.cancelledTitle': {
    en: 'Day pass cancelled',
    sw: 'Pasi ya siku imeghairiwa',
  },
  'gym.pay.cancelledText': {
    en: 'This day pass is cancelled. Start a new reservation to try again.',
    sw: 'Pasi hii ya siku imeghairiwa. Anza nafasi mpya ili ujaribu tena.',
  },
  'gym.pay.expiredTitle': {
    en: 'Payment window closed',
    sw: 'Muda wa malipo umekwisha',
  },
  'gym.pay.expiredText': {
    en: 'This payment window has expired. Start a new reservation to try again.',
    sw: 'Muda wa malipo huu umekwisha. Anza nafasi mpya ili ujaribu tena.',
  },
  'gym.pricesPending': {
    en: 'Sample prices — confirm current rates with the front desk.',
    sw: 'Bei za mfano — thibitisha viwango vya sasa na mapokezi.',
  },

  'dash.frontDesk': { en: 'Front desk', sw: 'Mapokezi' },
  'dash.live': { en: 'Live', sw: 'Moja kwa moja' },
  'dash.viewSite': { en: 'View website', sw: 'Tazama tovuti' },
  'dash.eyebrow': { en: 'Front desk dashboard', sw: 'Dashibodi ya mapokezi' },
  'dash.subtitle': { en: 'Here is what needs your attention today.', sw: 'Haya ni mambo yanayohitaji umakini wako leo.' },
  'dash.refresh': { en: 'Refresh', sw: 'Sasisha' },
  'dash.greeting.morning': { en: 'Good morning', sw: 'Habari za asubuhi' },
  'dash.greeting.afternoon': { en: 'Good afternoon', sw: 'Habari za mchana' },
  'dash.greeting.evening': { en: 'Good evening', sw: 'Habari za jioni' },
  'dash.login.title': { en: 'Staff sign in', sw: 'Kuingia kwa wafanyakazi' },
  'dash.login.subtitle': {
    en: 'Front desk tools are for hotel staff only.',
    sw: 'Zana za mapokezi ni kwa wafanyakazi wa hoteli pekee.',
  },
  'dash.login.username': { en: 'Username or email', sw: 'Jina la mtumiaji au barua pepe' },
  'dash.login.password': { en: 'Password', sw: 'Nenosiri' },
  'dash.login.submit': { en: 'Sign in', sw: 'Ingia' },
  'dash.login.submitting': { en: 'Signing in…', sw: 'Inaingia…' },
  'dash.login.error': {
    en: 'We could not sign you in. Check your details and try again.',
    sw: 'Hatukuweza kukuingiza. Angalia taarifa zako na ujaribu tena.',
  },
  'dash.login.note': {
    en: 'Use your hotel staff account. Sign out when you leave the desk.',
    sw: 'Tumia akaunti yako ya wafanyakazi wa hoteli. Toka uondoka dawati.',
  },
  'dash.login.loading': { en: 'Checking your session…', sw: 'Inakagua kipindi chako…' },
  'dash.error.config': {
    en: 'The front desk app cannot reach the hotel API. Ask ICT to set VITE_API_URL to the HTTPS backend address.',
    sw: 'Programu ya mapokezi haiwezi kufikia API ya hoteli. Mwambie ICT aweke VITE_API_URL kwa anwani ya HTTPS ya seva.',
  },
  'dash.error.offline': {
    en: 'We could not reach the hotel server. Check the connection and try again.',
    sw: 'Hatukuweza kufikia seva ya hoteli. Angalia muunganisho na jaribu tena.',
  },
  'dash.error.unauthenticated': {
    en: 'Please sign in to open the front desk.',
    sw: 'Tafadhali ingia ili kufungua mapokezi.',
  },
  'dash.error.forbidden': {
    en: 'This account does not have front desk access.',
    sw: 'Akaunti hii haina ruhusa ya mapokezi.',
  },
  'dash.error.server': {
    en: 'The hotel server is not responding. Try again shortly.',
    sw: 'Seva ya hoteli haijibu. Jaribu tena punde.',
  },
  'dash.error.other': {
    en: 'We could not complete that request. Please try again.',
    sw: 'Hatukuweza kukamilisha ombi hilo. Tafadhali jaribu tena.',
  },
  'dash.login.error.unauthenticated': {
    en: 'Check your username and password, then try again.',
    sw: 'Angalia jina la mtumiaji na nenosiri, kisha jaribu tena.',
  },
  'dash.login.error.forbidden': {
    en: 'This account does not have front desk access.',
    sw: 'Akaunti hii haina ruhusa ya mapokezi.',
  },
  'dash.login.error.other': {
    en: 'We could not sign you in. Check your details and try again.',
    sw: 'Hatukuweza kukuingiza. Angalia taarifa zako na ujaribu tena.',
  },
  'dash.logout': { en: 'Sign out', sw: 'Toka' },
  'dash.logout.error': {
    en: 'We could not sign you out. Please try again.',
    sw: 'Hatukuweza kukuondoa. Tafadhali jaribu tena.',
  },
  'dash.stats.waiting': { en: 'Waiting now', sw: 'Wanasubiri sasa' },
  'dash.stats.waitingNote': { en: '{count} need a decision', sw: '{count} wanahitaji uamuzi' },
  'dash.stats.overdue': { en: 'Past target', sw: 'Wamepitiliza muda' },
  'dash.stats.overdueNote': { en: 'Older than {minutes} minutes', sw: 'Wazee zaidi ya dakika {minutes}' },
  'dash.stats.target': { en: 'Response target', sw: 'Lengo la kujibu' },
  'dash.stats.targetNote': {
    en: 'Confirm or decline within {minutes} minutes',
    sw: 'Thibitisha au kataa ndani ya dakika {minutes}',
  },
  'dash.stats.oldest': { en: 'Oldest wait', sw: 'Muda mrefu zaidi' },
  'dash.stats.oldestNote': { en: 'Longest wait in the queue', sw: 'Muda mrefu zaidi kwenye foleni' },
  'dash.newBooking.alert': {
    en: 'New bookings · {count} received in the last {minutes} minutes.',
    sw: 'Nafasi mpya · {count} zimepokelewa katika dakika {minutes} zilizopita.',
  },
  'dash.sound.enable': {
    en: 'Enable booking sound',
    sw: 'Washa sauti ya nafasi',
  },
  'dash.sound.on': { en: 'Sound on', sw: 'Sauti imewashwa' },
  'dash.sound.toast': {
    en: 'New-booking sound enabled on this device.',
    sw: 'Sauti ya nafasi mpya imewashwa kwenye kifaa hiki.',
  },
  'dash.sound.error': {
    en: 'This browser cannot play the booking sound.',
    sw: 'Kivinjari hiki hakiwezi kutoa sauti ya nafasi.',
  },
  'dash.quick.eyebrow': { en: 'At a glance', sw: 'Kwa muhtasari' },
  'dash.quick.bookings': {
    en: 'New bookings',
    sw: 'Nafasi mpya',
  },
  'dash.quick.arrivals': { en: "Today's arrivals", sw: 'Waliofika leo' },
  'dash.quick.transfers': {
    en: 'Bank transfers pending',
    sw: 'Uhamisho wa benki unasubiri',
  },
  'dash.quick.review': {
    en: 'Payments to review',
    sw: 'Malipo ya kukaguliwa',
  },
  'dash.quick.note': {
    en: 'Open list',
    sw: 'Fungua orodha',
  },
  'dash.queue.eyebrow': { en: 'Live queue', sw: 'Foleni ya moja kwa moja' },
  'dash.queue.title': { en: 'Needs a decision', sw: 'Inahitaji uamuzi' },
  'dash.queue.text': {
    en: 'Confirm or decline each request. Every action has a short undo window.',
    sw: 'Thibitisha au kataa kila ombi. Kila hatua ina muda mfupi wa kutengua.',
  },
  'dash.queue.emptyTitle': { en: 'Queue clear', sw: 'Foleni tupu' },
  'dash.queue.emptyText': {
    en: 'New bookings and facility requests appear here automatically.',
    sw: 'Nafasi mpya na maombi ya vifaa yanaonekana hapa kiotomatiki.',
  },
  'dash.queue.loading': { en: 'Loading the queue…', sw: 'Inapakia foleni…' },
  'dash.queue.error': { en: 'We could not load the queue.', sw: 'Hatukuweza kupakia foleni.' },
  'dash.queue.retry': { en: 'Try again', sw: 'Jaribu tena' },
  'dash.queue.amount': { en: 'Amount', sw: 'Kiasi' },
  'dash.queue.payment': { en: 'Payment', sw: 'Malipo' },
  'dash.queue.received': { en: 'Received {time}', sw: 'Imepokelewa {time}' },
  'dash.queue.due': { en: 'Due in {time}', sw: 'Inadaiwa baada ya {time}' },
  'dash.queue.overdue': { en: 'Overdue {time}', sw: 'Imechelewa {time}' },
  'dash.queue.targetSoon': {
    en: 'Within {minutes} min',
    sw: 'Ndani ya dakika {minutes}',
  },
  'dash.queue.confirmLabel': { en: 'Confirm {name}', sw: 'Thibitisha {name}' },
  'dash.queue.declineLabel': { en: 'Decline {name}', sw: 'Kataa {name}' },
  'dash.queue.callLabel': { en: 'Call {name}', sw: 'Piga simu {name}' },
  'dash.queue.actionError': {
    en: 'We could not update that request. Please try again.',
    sw: 'Hatukuweza kusasisha ombi hilo. Tafadhali jaribu tena.',
  },
  'dash.type.booking': { en: 'Room booking', sw: 'Nafasi ya chumba' },
  'dash.type.table_booking': { en: 'Table booking', sw: 'Nafasi ya meza' },
  'dash.type.conference_enquiry': { en: 'Conference enquiry', sw: 'Ombi la mkutano' },
  'dash.type.gym_pass': { en: 'Gym day pass', sw: 'Pasi ya siku ya mazoezi' },
  'dash.payment.unpaid': { en: 'Unpaid', sw: 'Haijalipwa' },
  'dash.payment.pending': { en: 'Payment pending', sw: 'Malipo yanasubiri' },
  'dash.payment.initiated': { en: 'Awaiting payment', sw: 'Inasubiri malipo' },
  'dash.payment.paid': { en: 'Paid', sw: 'Imelipwa' },
  'dash.payment.succeeded': { en: 'Paid', sw: 'Imelipwa' },
  'dash.payment.failed': { en: 'Payment failed', sw: 'Malipo yameshindikana' },
  'dash.payment.cancelled': { en: 'Payment cancelled', sw: 'Malipo yameghairiwa' },
  'dash.payment.refunded': { en: 'Refunded', sw: 'Yamerejeshwa' },
  'dash.payment.expired': { en: 'Payment expired', sw: 'Malipo yameisha muda' },
  'dash.payment.partially_refunded': { en: 'Partially refunded', sw: 'Yamerejeshwa kwa sehemu' },
  'dash.undo.confirmed': { en: 'Marked as confirmed.', sw: 'Imewekwa kama imethibitishwa.' },
  'dash.undo.declined': { en: 'Marked as declined.', sw: 'Imewekwa kama imekataliwa.' },
  'dash.undo.button': { en: 'Undo', sw: 'Tengua' },
  'dash.undo.window': { en: '{seconds}s left', sw: 'Sekunde {seconds} zimesalia' },
  'dash.undo.error': { en: 'We could not undo that action.', sw: 'Hatukuweza kutengua hatua hiyo.' },
  'dash.undo.toast': {
    en: 'Action undone. The item is back in the queue.',
    sw: 'Hatua imetenguliwa. Kipengele kimerudi kwenye foleni.',
  },
  'dash.escalate.button': { en: 'Escalate overdue', sw: 'Pandisha zilizochelewa' },
  'dash.escalate.busy': { en: 'Escalating…', sw: 'Inapandisha…' },
  'dash.escalate.note': {
    en: 'Alerts the manager about items older than {minutes} minutes.',
    sw: 'Inamjulisha meneja kuhusu vipengele vilivyozidi dakika {minutes}.',
  },
  'dash.escalate.result': { en: 'Escalated {count} item(s).', sw: 'Imepandisha vipengele {count}.' },
  'dash.escalate.none': { en: 'Nothing overdue to escalate.', sw: 'Hakuna kilichochelewa cha kupandisha.' },
  'dash.escalate.error': {
    en: 'We could not escalate overdue items.',
    sw: 'Hatukuweza kupandisha vipengele vilivyochelewa.',
  },
  'dash.activity.eyebrow': { en: 'Recent action', sw: 'Hatua za hivi karibuni' },
  'dash.activity.title': { en: 'Activity log', sw: 'Kumbukumbu za shughuli' },
  'dash.activity.empty': { en: 'No front desk actions yet.', sw: 'Hakuna hatua za mapokezi bado.' },
  'dash.activity.error': {
    en: 'We could not load recent activity.',
    sw: 'Hatukuweza kupakia shughuli za hivi karibuni.',
  },
  'dash.activity.retry': { en: 'Try again', sw: 'Jaribu tena' },
  'dash.activity.line': { en: '{actor} {action} {type}', sw: '{actor} {action} {type}' },
  'dash.activity.confirm': { en: 'confirmed', sw: 'alithibitisha' },
  'dash.activity.decline': { en: 'declined', sw: 'alikataa' },
  'dash.activity.undo': { en: 'undid', sw: 'alitengua' },
  'dash.activity.undone': { en: 'Undone', sw: 'Imetenguliwa' },
  'dash.updated': { en: 'Updated {time}', sw: 'Imesasishwa {time}' },
  'dash.rooms.eyebrow': { en: 'Room inventory', sw: 'Hifadhi ya vyumba' },
  'dash.rooms.title': { en: 'Room status', sw: 'Hali ya vyumba' },
  'dash.rooms.text': {
    en: 'Track room occupancy, checkout, and late-stay holds. Online availability follows the same release hold.',
    sw: 'Fuatilia ukaaji, kutoka, na vizuizi vya kuchelewa. Upatikanaji wa mtandaoni hufuata kizuizi hicho hicho.',
  },
  'dash.rooms.releaseAlert': {
    en: 'Room {number} was not checked out. Verify the guest, record checkout, or mark the room free.',
    sw: 'Chumba {number} hakikutolewa kwa ukaguzi wa kutoka. Hakiki mgeni, rekodi kutoka, au weka chumba kuwa huru.',
  },
  'dash.rooms.checkOut': { en: 'Record checkout', sw: 'Rekodi kutoka' },
  'dash.rooms.checkedOut': { en: 'Checkout recorded', sw: 'Kutoka kumerekodiwa' },
  'dash.rooms.checkOutError': {
    en: 'Could not record checkout.',
    sw: 'Haikuweza kurekodi kutoka.',
  },
  'dash.rooms.hold': { en: 'Extend / hold', sw: 'Ongeza muda / zuia' },
  'dash.rooms.holdReason': { en: 'Reason for hold', sw: 'Sababu ya kuzuia' },
  'dash.rooms.expectedRelease': {
    en: 'Expected release (hotel local time)',
    sw: 'Muda unaotarajiwa wa kuachia (saa za hoteli)',
  },
  'dash.rooms.timezoneUnavailable': {
    en: 'Hotel time zone is unavailable. Try again before setting a room hold.',
    sw: 'Saa za eneo la hoteli hazipatikani. Jaribu tena kabla ya kuweka kizuizi cha chumba.',
  },
  'dash.rooms.saveHold': { en: 'Save hold', sw: 'Hifadhi kizuizi' },
  'dash.rooms.cancelHold': { en: 'Cancel', sw: 'Ghairi' },
  'dash.rooms.holdSaved': { en: 'Room hold updated', sw: 'Kizuizi cha chumba kimesasishwa' },
  'dash.rooms.holdError': {
    en: 'Could not update the room hold.',
    sw: 'Haikuweza kusasisha kizuizi cha chumba.',
  },
  'dash.rooms.allocationAlerts': {
    en: 'No free room to allocate',
    sw: 'Hakuna chumba huru cha kugawa',
  },
  'dash.rooms.noFreeAllocation': {
    en: 'No free room to allocate for {roomType}, {checkin} to {checkout}. Front desk attention is needed.',
    sw: 'Hakuna chumba huru cha kugawa kwa {roomType}, {checkin} hadi {checkout}. Mapokezi yanahitaji kushughulikia.',
  },
  'dash.rooms.free': { en: 'Free', sw: 'Huru' },
  'dash.rooms.occupied': { en: 'Occupied', sw: 'Wanaokaliwa' },
  'dash.rooms.column.room': { en: 'Room', sw: 'Chumba' },
  'dash.rooms.column.type': { en: 'Type', sw: 'Aina' },
  'dash.rooms.column.status': { en: 'Status', sw: 'Hali' },
  'dash.rooms.column.action': { en: 'Action', sw: 'Hatua' },
  'dash.rooms.status.free': { en: 'Free', sw: 'Huru' },
  'dash.rooms.status.occupied': { en: 'Occupied', sw: 'Wanaokaliwa' },
  'dash.rooms.markOccupied': { en: 'Mark occupied', sw: 'Weka wanaokaliwa' },
  'dash.rooms.markFree': { en: 'Mark free', sw: 'Weka huru' },
  'dash.rooms.markOccupied.aria': {
    en: 'Mark occupied — room {number}',
    sw: 'Weka wanaokaliwa — chumba {number}',
  },
  'dash.rooms.markFree.aria': {
    en: 'Mark free — room {number}',
    sw: 'Weka huru — chumba {number}',
  },
  'dash.rooms.markedOccupied': {
    en: 'Room {number} marked occupied',
    sw: 'Chumba {number} kimewekwa wanaokaliwa',
  },
  'dash.rooms.markedFree': {
    en: 'Room {number} marked free',
    sw: 'Chumba {number} kimewekwa huru',
  },
  'dash.rooms.provisional': {
    en: 'TWIN-1 is a placeholder until the hotel confirms the Twin room number.',
    sw: 'TWIN-1 ni alama ya muda hadi hoteli itakapothibitisha namba ya chumba cha Twin.',
  },
  'dash.rooms.loading': { en: 'Loading room status…', sw: 'Inapakia hali ya vyumba…' },
  'dash.rooms.error': {
    en: 'We could not load the room list.',
    sw: 'Hatukuweza kupakia orodha ya vyumba.',
  },
  'dash.rooms.retry': { en: 'Try again', sw: 'Jaribu tena' },
  'dash.rooms.empty': { en: 'No numbered rooms yet.', sw: 'Hakuna vyumba vyenye namba bado.' },
  'dash.rooms.toggleError': {
    en: 'Could not update the room status.',
    sw: 'Haikuweza kusasisha hali ya chumba.',
  },
  'dash.reports.eyebrow': { en: 'Reports & exports', sw: 'Ripoti na upakuaji' },
  'dash.reports.title': { en: 'Today at a glance', sw: 'Leo kwa muhtasari' },
  'dash.reports.text': {
    en: 'Live occupancy and payment totals. Download the CSV to share with accounts.',
    sw: 'Umiaji na jumla za malipo za moja kwa moja. Pakua CSV kwa kushiriki na hesabu.',
  },
  'dash.reports.arrivals': { en: 'Arrivals', sw: 'Wanaowasili' },
  'dash.reports.departures': { en: 'Departures', sw: 'Wanaondoka' },
  'dash.reports.inHouse': { en: 'In-house guests', sw: 'Wageni waliopo' },
  'dash.reports.occupancy': { en: 'Occupancy', sw: 'Umiaji' },
  'dash.reports.rooms': { en: '{count} rooms', sw: 'Vyumba {count}' },
  'dash.reports.guests': { en: '{count} guests', sw: 'Wageni {count}' },
  'dash.reports.revenue': { en: 'Revenue today', sw: 'Mapato leo' },
  'dash.reports.pending': { en: '{count} waiting', sw: '{count} wanasubiri' },
  'dash.reports.paymentsTitle': { en: 'Payments', sw: 'Malipo' },
  'dash.reports.paymentsText': {
    en: 'Every payment in the selected range, including ones marked for review.',
    sw: 'Kila malipo katika kipindi kilichochaguliwa, ikiwa ni pamoja na yaliyowekwa kwa ukaguzi.',
  },
  'dash.reports.occupancyTitle': { en: 'Occupancy', sw: 'Umiaji' },
  'dash.reports.occupancyText': { en: 'Past 7 days', sw: 'Siku 7 zilizopita' },
  'dash.reports.start': { en: 'From', sw: 'Kuanzia' },
  'dash.reports.end': { en: 'To', sw: 'Hadi' },
  'dash.reports.download': { en: 'Download CSV', sw: 'Pakua CSV' },
  'dash.reports.count': { en: '{count} payments', sw: 'Malipo {count}' },
  'dash.reports.total': { en: 'Succeeded total', sw: 'Jumla iliyofanikiwa' },
  'dash.reports.empty': { en: 'No payments in this range.', sw: 'Hakuna malipo katika kipindi hiki.' },
  'dash.reports.loading': { en: 'Loading reports…', sw: 'Inapakia ripoti…' },
  'dash.reports.error': { en: 'We could not load this report.', sw: 'Hatukuweza kupakia ripoti hii.' },
  'dash.reports.retry': { en: 'Try again', sw: 'Jaribu tena' },
  'dash.reports.reference': { en: 'Reference', sw: 'Kumbukumbu' },
  'dash.reports.provider': { en: 'Method', sw: 'Njia' },
  'dash.reports.status': { en: 'Status', sw: 'Hali' },
  'dash.reports.amount': { en: 'Amount', sw: 'Kiasi' },
  'dash.reports.review': { en: 'Review', sw: 'Kagua' },
  'dash.reports.noOccupancy': { en: 'No stays in the past week.', sw: 'Hakuna maka katika wiki iliyopita.' },
  'dash.reports.nights': { en: '{percent}% · {bookings} stays', sw: '{percent}% · maka {bookings}' },
  'dash.payments.eyebrow': { en: 'Payments & transfers', sw: 'Malipo na uhamisho' },
  'dash.payments.title': { en: 'Guest payments', sw: 'Malipo ya wageni' },
  'dash.payments.text': {
    en: 'Check whether money arrived, confirm bank transfers, and review payments that need attention.',
    sw: 'Angalia kama pesa imefika, thibitisha uhamisho wa benki, na kagua malipo yanayohitaji umakini.',
  },
  'dash.payments.loading': { en: 'Loading payments…', sw: 'Inapakia malipo…' },
  'dash.payments.error': { en: 'We could not load payments.', sw: 'Hatukuweza kupakia malipo.' },
  'dash.payments.retry': { en: 'Try again', sw: 'Jaribu tena' },
  'dash.payments.refresh': { en: 'Refresh', sw: 'Sasisha' },
  'dash.payments.bankTitle': { en: 'Bank transfers', sw: 'Uhamisho wa benki' },
  'dash.payments.bankText': {
    en: 'Match each transfer to the bank statement before confirming.',
    sw: 'Linganisha kila uhamisho na taarifa ya benki kabla ya kuthibitisha.',
  },
  'dash.payments.bankEmpty': { en: 'No bank transfers are waiting.', sw: 'Hakuna uhamisho wa benki unaosubiri.' },
  'dash.payments.filterAll': { en: 'All', sw: 'Zote' },
  'dash.payments.filterReview': { en: 'Review', sw: 'Kagua' },
  'dash.payments.filterOverdue': { en: 'Overdue', sw: 'Imechelewa' },
  'dash.payments.guest': { en: 'Guest', sw: 'Mgeni' },
  'dash.payments.booking': { en: 'Booking', sw: 'Uhifadhi' },
  'dash.payments.expected': { en: 'Expected', sw: 'Inatarajiwa' },
  'dash.payments.holdLeft': { en: 'Room held for {time}', sw: 'Chumba kimeshikiliwa kwa {time}' },
  'dash.payments.holdOverdue': { en: 'Hold expired {time} ago', sw: 'Muda wa kushikilia uliisha {time} zilizopita' },
  'dash.payments.noHold': { en: 'No room hold', sw: 'Hakuna kushikilia chumba' },
  'dash.payments.proofs': { en: '{count} proof(s)', sw: 'Uthibitisho {count}' },
  'dash.payments.noProof': { en: 'No proof uploaded', sw: 'Hakuna uthibitisho uliopakiwa' },
  'dash.payments.viewProof': { en: 'View proof', sw: 'Tazama uthibitisho' },
  'dash.payments.bankReference': { en: 'Bank reference', sw: 'Kumbukumbu ya benki' },
  'dash.payments.bankReferenceHint': { en: 'Bank reference', sw: 'Kumbukumbu ya benki' },
  'dash.payments.amountReceived': { en: 'Amount received', sw: 'Kiasi kilichopokelewa' },
  'dash.payments.confirm': { en: 'Confirm', sw: 'Thibitisha' },
  'dash.payments.decline': { en: 'Decline', sw: 'Kataa' },
  'dash.payments.confirmHint': {
    en: 'Enter the exact amount shown on the bank statement. A mismatch goes to review.',
    sw: 'Weka kiasi halisi kilicho kwenye taarifa ya benki. Kiasi kisicholingana hupelekwa kwa ukaguzi.',
  },
  'dash.payments.confirmSuccess': { en: 'Bank transfer confirmed.', sw: 'Uhamisho wa benki umethibitishwa.' },
  'dash.payments.confirmError': { en: 'We could not confirm that transfer.', sw: 'Hatukuweza kuthibitisha uhamisho huo.' },
  'dash.payments.declineSuccess': { en: 'Transfer declined.', sw: 'Uhamisho umekataliwa.' },
  'dash.payments.declineError': { en: 'We could not decline that transfer.', sw: 'Hatukuweza kukataa uhamisho huo.' },
  'dash.payments.reviewTitle': { en: 'Needs review', sw: 'Inahitaji ukaguzi' },
  'dash.payments.reviewText': {
    en: 'Payments flagged by the gateway, a mismatch, or a late arrival.',
    sw: 'Malipo yaliyoainishwa na lango, kutolingana, au kuchelewa.',
  },
  'dash.payments.reviewEmpty': { en: 'Nothing needs review.', sw: 'Hakuna kinachohitaji ukaguzi.' },
  'dash.payments.notLinked': { en: 'Not linked to a booking yet', sw: 'Bado haijunganishwa na uhifadhi' },
  'dash.payments.checkStatus': { en: 'Check status now', sw: 'Angalia hali sasa' },
  'dash.payments.checking': { en: 'Checking…', sw: 'Inaangalia…' },
  'dash.payments.statusChanged': { en: 'Payment status updated.', sw: 'Hali ya malipo imesasishwa.' },
  'dash.payments.statusUnchanged': { en: 'No new status from the provider yet.', sw: 'Hakuna hali mpya kutoka kwa mtoa huduma bado.' },
  'dash.payments.statusFinal': { en: 'This payment is already final.', sw: 'Malipo haya tayari yamekamilika.' },
  'dash.payments.statusManual': {
    en: 'Bank transfers are confirmed manually from the queue.',
    sw: 'Uhamisho wa benki huthibitishwa kwa mkono kutoka kwenye foleni.',
  },
  'dash.payments.statusError': { en: 'The provider could not be reached.', sw: 'Mtoa huduma hakuweza kufikiwa.' },
  'dash.payments.statusUnsupported': { en: 'This payment cannot be checked automatically.', sw: 'Malipo haya hayawezi kuangaliwa kiotomatiki.' },
  'dash.payments.bookingReference': { en: 'Booking reference', sw: 'Kumbukumbu ya uhifadhi' },
  'dash.payments.match': { en: 'Match to booking', sw: 'Linganisha na uhifadhi' },
  'dash.payments.matching': { en: 'Matching…', sw: 'Inalinganisha…' },
  'dash.payments.matchSuccess': { en: 'Payment matched to the booking.', sw: 'Malipo yameunganishwa na uhifadhi.' },
  'dash.payments.matchError': { en: 'We could not match that payment.', sw: 'Hatukuweza kulinganisha malipo hayo.' },
  'dash.footer': {
    en: 'Live queue — refreshes every 5 seconds. Guests are notified as soon as you act.',
    sw: 'Foleni ya moja kwa moja — husasishwa kila sekunde 5. Wageni hujulishwa mara tu unapochukua hatua.',
  },
  'request.confirmed': { en: 'Confirmed', sw: 'Imethibitishwa' },
  'request.declined': { en: 'Declined', sw: 'Imekataliwa' },
  'request.overdue': { en: 'Overdue', sw: 'Imechelewa' },
  'dash.confirm': { en: 'Confirm', sw: 'Thibitisha' },
  'dash.decline': { en: 'Decline', sw: 'Kataa' },
  'dash.call': { en: 'Call', sw: 'Piga simu' },

  'offers.eyebrow': { en: 'Offers & Journal', sw: 'Ofa na Jarida' },
  'offers.title': { en: 'A little more reason to stay.', sw: 'Sababu zaidi kidogo ya kukaa.' },
  'offers.text': { en: 'Direct-only rates, seasonal menus and notes from the neighbourhood. Book something, or just read a while.', sw: 'Bei za moja kwa moja, menyu za msimu na maelezo kutoka kwa jirani. Weka nafasi, au soma kwa muda.' },
  'offers.browse': { en: 'Browse offers & stories', sw: 'Tazama ofa na hadithi' },
  'offers.featured': { en: 'Featured offer', sw: 'Ofa iliyoangaziwa' },
  'offers.minNights': { en: 'Minimum 4 nights', sw: 'Usiku 4 kwa chini' },
  'offers.stories.eyebrow': { en: 'The latest', sw: 'Mpya zaidi' },
  'offers.stories.title': { en: 'Offers, menus and notes from Kapenguria.', sw: 'Ofa, menyu na maelezo kutoka Kapenguria.' },
  'offers.filter.all': { en: 'All', sw: 'Zote' },
  'offers.filter.offers': { en: 'Offers', sw: 'Ofa' },
  'offers.filter.dining': { en: 'Dining', sw: 'Chakula' },
  'offers.filter.meetings': { en: 'Meetings', sw: 'Mikutano' },
  'offers.filter.journal': { en: 'Journal', sw: 'Jarida' },
  'offers.filterEmpty': { en: 'No stories in this category yet. Try another filter.', sw: 'Hakuna hadithi katika kundi hili bado. Jaribu kichujio kingine.' },
  'newsletter.cta': { en: 'Join the list', sw: 'Jiunge na orodha' },
  'journal.readTime': { en: '5 min read', sw: 'Dakika 5 kusoma' },
  'journal.westlands.tag': { en: 'Neighbourhood', sw: 'Jirani' },
  'journal.westlands.title': { en: '48 hours in Kapenguria', sw: 'Saa 48 Kapenguria' },
  'journal.westlands.excerpt': { en: 'Where to walk, eat and buy good coffee when you have a free afternoon.', sw: 'Mahali pa kutembea, kula na kununua kahawa nzuri ukiwa na mchana huru.' },
  'journal.coffee.tag': { en: 'People', sw: 'Watu' },
  'journal.coffee.title': { en: 'The people behind your cup', sw: 'Watu walio nyuma ya kikombe chako' },
  'journal.coffee.excerpt': { en: 'A morning with the co-operative that grows our {cafeName} beans.', sw: 'Asubuhi na ushirika unaolima kahawa ya {cafeName}.' },
  'journal.green.tag': { en: 'Sustainability', sw: 'Uendelevu' },
  'journal.green.title': { en: 'A lighter footprint, slowly', sw: 'Nyayo nyepesi, polepole' },
  'journal.green.excerpt': { en: 'The small changes we have made this year — and the ones still to come.', sw: 'Mabadiliko madogo tuliyofanya mwaka huu — na yajayo.' },
  'article.longStay.body': {
    en: 'Settle into a working rhythm. Stay four nights and the fourth is on us when you book direct — the same room, the same desk, the same team at the front desk.\n\nThe offer includes fibre Wi-Fi, daily housekeeping and cancellation terms shown before payment. Breakfast can be added for KES 1,200 per person, per night.\n\nUse the code LONGSTAY when you book, or just choose four nights on the booking page and the rate adjusts automatically.',
    sw: 'Jipange kwa mzunguko wa kazi. Kaa usiku nne na wa nne ni zawadi yetu ukiweka nafasi moja kwa moja — chumba kilekile, dawati lilelile, timu ileile ya mapokezi.\n\nOfa inajumuisha Wi-Fi ya fibre, usafi wa kila siku na masharti ya kughairi yanayoonyeshwa kabla ya malipo. Kifungua kinywa kinaweza kuongezwa kwa KES 1,200 kwa mtu, kwa usiku.\n\nTumia msimbo LONGSTAY unapoweka nafasi, au chagua usiku nne kwenye ukurasa wa kuweka nafasi na bei itabadilika yenyewe.',
  },
  'article.ngo.body': {
    en: 'Field teams need a reliable base: secure parking, a generator that keeps the WiFi on, and a front desk that answers at 5am.\n\nNGO staff receive 15% off our Superior Rooms all year. Show your NGO ID at check-in. We can issue a single invoice for a group and hold rooms with a purchase order.\n\nFor teams of five or more, ask about our meeting-room bundle with {hallName} and working lunch.',
    sw: 'Timu za shambani zinahitaji kituo cha kuaminika: maegesho salama, jenereta inayoweka WiFi hewani, na mapokezi yanayojibu saa 11 alfajiri.\n\nWafanyakazi wa NGO wanapata punguzo la 15% kwenye vyumba vya Superior mwaka mzima. Onyesha kitambulisho cha NGO wakati wa kuingia. Tunaweza kutoa ankara moja kwa kikundi na kuhifadhi vyumba kwa order ya ununuzi.\n\nKwa timu za watano au zaidi, uliza kuhusu kifurushi chetu cha {hallName} na chakula cha mchana cha kazi.',
  },
  'article.brunch.body': {
    en: 'Sunday moves slowly at {restaurantName}. From 11:30am to 3pm, the buffet is generous: a live omelette station, nyama choma, salads, fresh chapati and a table of small sweets.\n\nBottomless Kenyan coffee is included. Children under 6 eat free, and there is a quiet corner for anyone who needs it.\n\nKES 2,500 per person. Book a table online or call the front desk — walk-ins are welcome, subject to space.',
    sw: 'Jumapili huenda polepole huko {restaurantName}. Kuanzia 11:30am hadi 3pm, buffet ni kingi: kituo cha omelette papo hapo, nyama choma, saladi, chapati mbichi na meza ya vitafunio vitamu.\n\nKahawa ya Kenya bila kikomo imejumuishwa. Watoto chini ya miaka 6 wanakula bure, na kuna kona tulivu kwa anayehitaji.\n\nKES 2,500 kwa mtu. Weka meza mtandaoni au piga mapokezi — karibu bila miadi, kulingana na nafasi.',
  },
  'article.meetings.body': {
    en: 'Bring the team together without moving between venues. When you book five or more bedrooms, we take 10% off conference hall hire for your workshop or offsite.\n\nThe room seats up to 100 theatre-style or 24 boardroom-style. Projector, sound, flipchart and fibre Wi-Fi are included, and {restaurantName} can cater tea breaks and lunch.\n\nTell us the dates and format and we will send a written quote within one working day.',
    sw: 'Kuleta timu pamoja bila kuhama kati ya maeneo. Unapoweka vyumba vitano au zaidi, tunapunguza 10% kwenye kodi ya ukumbi wa mikutano kwa warsha au offsite yako.\n\nChumba kinachukua hadi 100 kwa mtindo wa theatre au 24 kwa mtindo wa bodi. Projekta, sauti, flipchart na Wi-Fi ya fibre vimejumuishwa, na {restaurantName} inaweza kutoa chai na chakula cha mchana.\n\nTuambie tarehe na muundo na tutatuma bei ya maandishi ndani ya siku moja ya kazi.',
  },
  'article.westlands.body': {
    en: 'Start with coffee. {cafeName} opens at 6am and the corner table gets the morning light. From there, walk into Kapenguria town centre and browse the small shops along the main street.\n\nFor lunch, {restaurantName} does a proper nyama choma platter. In the afternoon, the Kapenguria Museum is a short ride away, or stay close and use the hotel gym.\n\nFinish with a slow dinner and an early night. Kapenguria is lively in the best way — but our rooms face the garden.',
    sw: 'Anza na kahawa. {cafeName} hufungua 6am na meza ya kona hupata mwanga wa asubuhi. Kutoka hapo, tembea katikati ya mji wa Kapenguria na uangalie maduka madogo kando ya barabara kuu.\n\nKwa chakula cha mchana, {restaurantName} ina sahani nzuri ya nyama choma. Mchana, Jumba la Makumbusho la Kapenguria liko mbali kidogo, au baki karibu na utumie mazoezi ya hoteli.\n\nMaliza na chakula cha jioni cha polepole na kulala mapema. Kapenguria ina shughuli nzuri — lakini vyumba vyetu vinaelekea bustani.',
  },
  'article.coffee.body': {
    en: 'Our beans come from a small co-operative in Nyeri, where the same families have been growing SL28 and Ruiru 11 for three generations.\n\nWe buy through a Kenyan roaster who pays above the auction price and shares the roast profiles with us. Every Monday, the café team cups the new batch before it goes on the menu.\n\nNext time you order a pour-over, ask for the name of the farm. We keep it on the board behind the bar.',
    sw: 'Kahawa yetu inatoka kwa ushirika mdogo Nyeri, ambako familia zilezile zimekuwa wakilima SL28 na Ruiru 11 kwa vizazi vitatu.\n\nTunanunua kupitia roaster wa Kenya anayelipa zaidi ya bei ya mnada na kushiriki maelezo ya kuchoma nasi. Kila Jumatatu, timu ya mkahawa huonja mzigo mpya kabla ya kuingia menyuni.\n\nUkipenda kahawa ya pour-over wakati mwingine, uliza jina la shamba. Tunaweka kwenye ubao nyuma ya baa.',
  },
  'article.green.body': {
    en: 'Sustainability here is not a slogan. It is a list of small things we can actually finish.\n\nThis year we replaced single-use bathroom bottles with refillable dispensers, moved to LED lighting in the corridors and started separating glass, plastic and food waste with a local recycler.\n\nNext year we want to install solar water heating and plant more shade on the garden side. We will keep the list here, including the things that are taking longer than we hoped.',
    sw: 'Uendelevu hapa si kauli mbiu. Ni orodha ya mambo madogo tunayoweza kumaliza kwa kweli.\n\nMwaka huu tulibadilisha chupa za bafuni zinazotumika mara moja na dispenser zinazojazwa tena, tukahamia taa za LED kwenye korido na kuanza kutenganisha kioo, plastiki na taka za chakula na mrejelezaji wa ndani.\n\nMwaka ujao tunataka kuweka joto la maji la jua na kupanda vivuli zaidi upande wa bustani. Tutaendelea kuweka orodha hapa, pamoja na mambo yanayochukua muda mrefu kuliko tulivyotarajia.',
  },

  'contact.eyebrow': { en: 'Contact', sw: 'Mawasiliano' },
  'contact.title': { en: 'Talk to a real person.', sw: 'Zungumza na mtu halisi.' },
  'contact.text': { en: 'Questions about a stay, a table or the hall? The front desk is here 24 hours — call, message or send a note below.', sw: 'Maswali kuhusu kukaa, meza au ukumbi? Mapokezi yapo saa 24 — piga simu, tuma ujumbe au andika hapa chini.' },
  'contact.callUs': { en: 'Call us', sw: 'Tupigie' },
  'contact.whatsapp': { en: 'WhatsApp', sw: 'WhatsApp' },
  'contact.emailLabel': { en: 'Email', sw: 'Barua pepe' },
  'contact.visit': { en: 'Visit', sw: 'Tembelea' },
  'contact.form.eyebrow': { en: 'Send a message', sw: 'Tuma ujumbe' },
  'contact.form.title': { en: 'How can we help?', sw: 'Tunaweza kusaidiaje?' },
  'contact.form.text': { en: 'We reply within one working day — sooner if you call.', sw: 'Tunajibu ndani ya siku moja ya kazi — mapema ukituita.' },
  'contact.name': { en: 'Your name', sw: 'Jina lako' },
  'contact.phone': { en: 'Phone (optional)', sw: 'Simu (si lazima)' },
  'contact.topic': { en: 'What is this about?', sw: 'Hii inahusu nini?' },
  'contact.message': { en: 'Message', sw: 'Ujumbe' },
  'contact.messagePlaceholder': { en: 'Dates, numbers, dietary needs or anything else…', sw: 'Tarehe, namba, mahitaji ya chakula au jambo lingine…' },
  'contact.submit': { en: 'Send message', sw: 'Tuma ujumbe' },
  'contact.submitError': { en: 'Message not sent. Please try again or call us.', sw: 'Ujumbe haujatumwa. Tafadhali jaribu tena au tupigie.' },
  'contact.response': { en: 'We reply within one working day.', sw: 'Tunajibu ndani ya siku moja ya kazi.' },
  'contact.successTitle': { en: 'Message sent.', sw: 'Ujumbe umetumwa.' },
  'contact.successText': { en: 'Thank you — the front desk will reply within one working day. For anything urgent, call {phone}.', sw: 'Asante — mapokezi yatajibu ndani ya siku moja ya kazi. Kwa jambo la haraka, piga {phone}.' },
  'contact.topicLabel': { en: 'Topic', sw: 'Mada' },
  'contact.another': { en: 'Send another message', sw: 'Tuma ujumbe mwingine' },
  'contact.details.title': { en: 'Find us', sw: 'Tupate' },
  'contact.directions': { en: 'Get directions', sw: 'Pata maelekezo' },
  'contact.hours.title': { en: 'Opening hours', sw: 'Saa za kufungua' },
  'contact.hours.frontDesk': { en: 'Front desk', sw: 'Mapokezi' },
  'contact.hours.open24': { en: 'Open 24 hours', sw: 'Wazi saa 24' },
  'contact.getting.title': { en: 'Getting here', sw: 'Kufika hapa' },
  'contact.getting.text': { en: 'Five minutes from Kapenguria town centre, just off the Kitale–Lodwar road. Secure parking on site.', sw: 'Dakika tano kutoka katikati ya mji wa Kapenguria, kando ya barabara ya Kitale–Lodwar. Maegesho salama yapo.' },
  'contact.parking': { en: 'Secure parking', sw: 'Maegesho salama' },
  'contact.mapTitle': { en: 'Map of {name} in {town}, {county}', sw: 'Ramani ya {name} {town}, {county}' },
  'topic.general': { en: 'General enquiry', sw: 'Swali la jumla' },
  'topic.booking': { en: 'A booking', sw: 'Nafasi ya kukaa' },
  'topic.dining': { en: 'Restaurant or café', sw: 'Mgahawa au mkahawa' },
  'topic.conference': { en: 'Conference halls', sw: 'Vikumbi vya mikutano' },
  'topic.gym': { en: 'Gym & membership', sw: 'Mazoezi na uanachama' },
  'topic.group': { en: 'Group stay', sw: 'Kukaa kwa kikundi' },

  // --- Page meta titles & descriptions -----------------------------------
  // NOTE: the Swahili meta strings below are machine-translated and still
  // need a marketing review before launch (see docs/LAUNCH-CHECKLIST.md).
  'meta.home.title': { en: '{name} — A warm welcome in {town}, {county}', sw: '{name} — Karibu kwenye utulivu wa {town}, {county}' },
  'meta.home.description': {
    en: '{name} is a warm, independent hotel in {town}, {county} for NGO teams, business travellers and local residents. Book direct and review your cancellation terms before payment.',
    sw: '{name} ni hoteli huru yenye ukarimu huko {town}, {county} kwa timu za NGO, wasafiri wa biashara na wakazi wa eneo. Weka nafasi moja kwa moja na ukague masharti ya kughairi kabla ya malipo.',
  },
  'meta.rooms.title': { en: 'Rooms — {name}, {town}', sw: 'Vyumba — {name}, {town}' },
  'meta.rooms.description': {
    en: 'Four room types at {name} in {town}: Superior Room, Deluxe Room, Twin Room and En-suite Room. Strong WiFi and direct-booking rates with cancellation terms shown before payment.',
    sw: 'Aina nne za vyumba kwenye {name} huko {town}: Superior, Deluxe, Twin na En-suite. WiFi imara na bei za moja kwa moja; masharti ya kughairi yanaonyeshwa kabla ya malipo.',
  },
  'meta.booking.title': { en: 'Book Direct — {name}, {town}', sw: 'Weka Nafasi Moja kwa Moja — {name}, {town}' },
  'meta.booking.description': {
    en: 'Book direct with {name} in {town}. Review your cancellation terms and full booking amount before paying by M-Pesa, card or bank transfer.',
    sw: 'Weka nafasi moja kwa moja na {name} huko {town}. Kagua masharti ya kughairi na kiasi chote cha nafasi kabla ya kulipa kwa M-Pesa, kadi au uhamisho wa benki.',
  },
  'meta.manage.title': { en: 'Manage your booking — {name}', sw: 'Simamia nafasi yako — {name}' },
  'meta.manage.description': {
    en: 'Look up your booking at {name} with your reference and contact detail. Review your stay, check payment and cancel online.',
    sw: 'Tafuta nafasi yako kwenye {name} kwa kumbukumbu na taarifa ya mawasiliano. Kagua kukaa kwako, angalia malipo na ughairi mtandaoni.',
  },
  'meta.facilities.title': { en: 'Facilities — {name}, {town}', sw: 'Huduma — {name}, {town}' },
  'meta.facilities.description': {
    en: 'Restaurant, coffee shop, conference hall and gym at {name} in {town}. Open to hotel guests and local residents.',
    sw: 'Mgahawa, mkahawa, ukumbi wa mikutano na chumba cha mazoezi kwenye {name} huko {town}. Wazi kwa wageni wa hoteli na wakazi wa eneo.',
  },
  'meta.dining.title': { en: 'Dining — {name}, {town}', sw: 'Chakula — {name}, {town}' },
  'meta.dining.description': {
    en: '{restaurantName} and {cafeName} at {name} in {town}. All-day dining, Kenyan coffee and table reservations.',
    sw: '{restaurantName} na {cafeName} kwenye {name} huko {town}. Chakula cha siku nzima, kahawa ya Kenya na uwekaji meza.',
  },
  'meta.conference.title': { en: 'Conference & Events — {name}, {town}', sw: 'Mikutano na Hafla — {name}, {town}' },
  'meta.conference.description': {
    en: 'Hire one of our conference halls — {hallList} — at {name} in {town}. Flexible layouts, fibre Wi-Fi, projector, sound and catering. Check availability or request a quote.',
    sw: 'Kodi mojawapo ya vikumbi vyetu vya mikutano — {hallList} — kwenye {name} huko {town}. Mipangilio inayobadilika, Wi-Fi ya fibre, projekta, sauti na huduma ya chakula. Angalia upatikanaji au ombi bei.',
  },
  'meta.gym.title': { en: '{gymName} — {name}, {town}', sw: '{gymName} — Mazoezi, {name}, {town}' },
  'meta.gym.description': {
    en: '{gymName} in {town}. Day passes, monthly and annual memberships, cardio, weights and group classes. Open early and late for guests and residents.',
    sw: '{gymName} huko {town}. Pasi za siku, uanachama wa mwezi na mwaka, mazoezi ya moyo, uzito na madarasa ya kikundi. Wazi asubuhi na jioni kwa wageni na wakazi.',
  },
  'meta.offers.title': { en: 'Offers & Journal — {name}, {town}', sw: 'Ofa na Jarida — {name}, {town}' },
  'meta.offers.description': {
    en: 'Direct-only rates, seasonal menus and notes from the neighbourhood at {name} in {town}.',
    sw: 'Bei za moja kwa moja, menyu za msimu na maelezo kutoka kwa jirani kwenye {name} huko {town}.',
  },
  'meta.contact.title': { en: 'Contact — {name}, {town}', sw: 'Mawasiliano — {name}, {town}' },
  'meta.contact.description': {
    en: 'Contact {name} in {town}. Call, WhatsApp or email the 24-hour front desk for stays, dining, conferences and gym membership.',
    sw: 'Wasiliana na {name} huko {town}. Piga simu, WhatsApp au barua pepe kwa mapokezi ya saa 24 kwa kukaa, chakula, mikutano na uanachama wa mazoezi.',
  },
  'meta.notFound.title': { en: 'Page not found - {name}, {town}', sw: 'Ukurasa haupatikani - {name}, {town}' },
  'meta.privacy.title': { en: 'Privacy notice - {name}', sw: 'Taarifa ya faragha - {name}' },
  'meta.privacy.description': {
    en: 'How {name} collects, uses, stores and protects guest personal data.',
    sw: 'Jinsi {name} inavyokusanya, kutumia, kuhifadhi na kulinda taarifa za wageni.',
  },
  'meta.terms.title': { en: 'Booking terms - {name}', sw: 'Masharti ya kuweka nafasi - {name}' },
  'meta.terms.description': {
    en: 'Booking, payment, cancellation and stay terms for {name}.',
    sw: 'Masharti ya kuweka nafasi, malipo, kughairi na kukaa kwa {name}.',
  },
  'meta.cancellation.title': { en: 'Cancellation policy - {name}', sw: 'Sera ya kughairi - {name}' },
  'meta.cancellation.description': {
    en: 'Cancellation deadlines, charges and refunds for bookings at {name}.',
    sw: 'Muda wa kughairi, ada na marejesho kwa nafasi zilizowekwa {name}.',
  },
  'meta.dashboard.title': { en: 'Front Desk Dashboard — {name}', sw: 'Dashibodi ya Mapokezi — {name}' },
  'meta.contentReview.title': {
    en: 'Content needing confirmation — {name}',
    sw: 'Maudhui yanayohitaji uthibitisho — {name}',
  },
  'contentReview.eyebrow': { en: 'Operations', sw: 'Uendeshaji' },
  'contentReview.title': {
    en: 'Content needing confirmation',
    sw: 'Maudhui yanayohitaji uthibitisho',
  },
  'contentReview.text': {
    en: 'CMS records still flagged for hotel review. Confirm or correct them in Django admin; this page is read-only.',
    sw: 'Rekodi za CMS bado zilizoashiriwa kukaguliwa na hoteli. Thibitisha au urekebishe kwenye Django admin; ukurasa huu ni wa kusoma tu.',
  },
  'contentReview.total': {
    en: '{count} items flagged',
    sw: 'Vitu {count} vimeashiriwa',
  },
  'contentReview.loading': { en: 'Loading content review…', sw: 'Inapakia maudhui…' },
  'contentReview.error': {
    en: 'The review list could not be loaded.',
    sw: 'Orodha ya ukaguzi haikuweza kupakiwa.',
  },
  'contentReview.retry': { en: 'Try again', sw: 'Jaribu tena' },
  'contentReview.empty': {
    en: 'Nothing is flagged right now.',
    sw: 'Hakuna kilichoashiriwa kwa sasa.',
  },
  'contentReview.inactive': { en: 'Hidden', sw: 'Imefichwa' },
  'contentReview.gate.title': { en: 'Staff sign-in required', sw: 'Inahitajika kuingia kwa wafanyakazi' },
  'contentReview.gate.text': {
    en: 'Sign in on the front desk dashboard, then return here.',
    sw: 'Ingia kwenye dashibodi ya mapokezi, kisha urudi hapa.',
  },
  'contentReview.dashboard': { en: 'Open front desk dashboard', sw: 'Fungua dashibodi ya mapokezi' },
  'dash.contentReview': { en: 'Content review', sw: 'Ukaguzi wa maudhui' },
  'contentReview.column.kind': { en: 'Type', sw: 'Aina' },
  'contentReview.column.item': { en: 'Item', sw: 'Kipengee' },
  'contentReview.column.updated': { en: 'Updated / status', sw: 'Imeisasishwa / hali' },
  'contentReview.column.id': { en: 'ID', sw: 'Kitambulisho' },
  'contentReview.kind.blog-post': { en: 'Journal', sw: 'Jarida' },
  'contentReview.kind.offer': { en: 'Offer', sw: 'Ofa' },
  'contentReview.kind.policy-page': { en: 'Policy', sw: 'Sera' },
  'contentReview.kind.review': { en: 'Review', sw: 'Maoni' },
  'contentReview.kind.room-type': { en: 'Room type', sw: 'Aina ya chumba' },
  'contentReview.kind.menu-item': { en: 'Menu item', sw: 'Kipengee cha menyu' },

  'policy.analytics': {
    en: 'Analytics: this site uses privacy-friendly, cookieless Plausible page analytics to understand which pages are visited. No advertising trackers are loaded.',
    sw: 'Uchambuzi: tovuti hii hutumia Plausible ya kufuatilia kurasa bila vidakuzi ili kuelewa ni kurasa zipi zinazotembelewa. Hakuna waangalizi wa matangazo wanaopakiwa.',
  },
  'policy.unavailable': {
    en: 'This policy is temporarily unavailable. Please contact the hotel and we will send you the current wording.',
    sw: 'Sera hii haipatikani kwa sasa. Tafadhali wasiliana na hoteli na tutakutumia maneno ya sasa.',
  },
  'policy.version': {
    en: 'Policy version {version}. This page is stored in the hotel content system.',
    sw: 'Toleo la sera {version}. Ukurasa huu unahifadhiwa kwenye mfumo wa maudhui wa hoteli.',
  },
  'notFound.title': { en: 'This page has checked out.', sw: 'Ukurasa huu umeondoka.' },
  'notFound.text': {
    en: 'The page you were looking for is not here. Head back to the lobby, or book a room for your next stay.',
    sw: 'Ukurasa ulioudata hauko hapa. Rudi kwenye ukumbi, au weka nafasi ya chumba kwa kukaa kwako ijayo.',
  },
  'notFound.ctaHome': { en: 'Back to home', sw: 'Rudi nyumbani' },
  'notFound.ctaRooms': { en: 'View rooms', sw: 'Tazama vyumba' },
  'notFound.ctaContact': { en: 'Contact us', sw: 'Wasiliana nasi' },

  'validation.name': { en: 'Enter your name.', sw: 'Weka jina lako.' },
  'validation.fullName': { en: 'Enter your first and last name.', sw: 'Weka jina lako la kwanza na la mwisho.' },
  'validation.date': { en: 'Choose a valid date.', sw: 'Chagua tarehe sahihi.' },
  'validation.time': { en: 'Please choose a time.', sw: 'Tafadhali chagua muda.' },
  'validation.partySize': { en: 'Party size must be between 1 and 20.', sw: 'Idadi ya watu lazima iwe kati ya 1 na 20.' },
  'validation.guests': { en: 'Enter a number between 4 and 120.', sw: 'Weka namba kati ya 4 na 120.' },
  'validation.hall': { en: 'Choose a conference hall.', sw: 'Chagua ukumbi wa mkutano.' },
  'validation.message': { en: 'Please write a short message.', sw: 'Tafadhali andika ujumbe mfupi.' },
  'toast.hallBooked': { en: 'Hall request received. The events team will confirm shortly.', sw: 'Ombi la ukumbi limepokelewa. Timu ya hafla itathibitisha hivi karibuni.' },
  'toast.quoteSent': { en: 'Quote request sent. We will reply within one working day.', sw: 'Ombi la bei limetumwa. Tutajibu ndani ya siku moja ya kazi.' },
  'toast.dayPass': { en: 'Day pass reserved. Pay at the front desk when you arrive.', sw: 'Pasi ya siku imehifadhiwa. Lipa mapokezi utakapofika.' },
  'toast.requestConfirmed': { en: 'Request confirmed. The guest has been notified.', sw: 'Ombi limethibitishwa. Mgeni amejulishwa.' },
  'toast.requestDeclined': { en: 'Request declined. The guest has been notified.', sw: 'Ombi limekataliwa. Mgeni amejulishwa.' },

  'meta.blog.title': { en: 'Journal — {name}, {town}', sw: 'Jarida — {name}, {town}' },
  'meta.blog.description': {
    en: 'Notes, offers and stories from {name} in {town}, written for guests and neighbours.',
    sw: 'Maelezo, ofa na hadithi kutoka {name} huko {town}, kwa wageni na majirani.',
  },
  'meta.blogPost.title': { en: '{title} — {name}', sw: '{title} — {name}' },
  'meta.blogPost.description': { en: '{excerpt}', sw: '{excerpt}' },
  'blog.eyebrow': { en: 'From the hotel', sw: 'Kutoka hotelini' },
  'blog.title': { en: 'The journal', sw: 'Jarida' },
  'blog.text': {
    en: 'Small notes from Kapenguria — seasonal menus, local tips and news from the hotel.',
    sw: 'Maelezo mafupi kutoka Kapenguria — menyu za msimu, ushauri wa eneo na habari za hoteli.',
  },
  'blog.readPost': { en: 'Read story', sw: 'Soma hadithi' },
  'blog.back': { en: 'Back to the journal', sw: 'Rudi kwenye jarida' },
  'blog.empty': {
    en: 'No stories have been published yet. Please check back soon.',
    sw: 'Hakuna hadithi zilizochapishwa bado. Tafadhali angalia tena hivi karibuni.',
  },
  'blog.error': {
    en: 'The journal is temporarily unavailable. Please contact the hotel for the latest stories.',
    sw: 'Jarida halipatikani kwa sasa. Tafadhali wasiliana na hoteli kwa hadithi za hivi karibuni.',
  },
  'blog.notFound': {
    en: 'That story is not available. Browse the journal instead.',
    sw: 'Hadithi hiyo haipatikani. Angalia jarida badala yake.',
  },
  'blog.draft': {
    en: 'Draft story — pending marketing review.',
    sw: 'Hadithi ya rasimu — inasubiri kupitiwa na idara ya masoko.',
  },

  'pwa.install': { en: 'Install app', sw: 'Sakinisha programu' },
  'pwa.install.ios': {
    en: 'On iPhone or iPad, tap Share → Add to Home Screen.',
    sw: 'Kwenye iPhone au iPad, bonyeza Share → Ongeza kwenye Skrini ya Nyumbani.',
  },
  'pwa.update.title': { en: 'New version available', sw: 'Toleo jipya linapatikana' },
  'pwa.update.button': { en: 'Refresh', sw: 'Onyesha upya' },
  'pwa.offline.title': { en: 'You are offline', sw: 'Huna muunganisho' },
  'pwa.offline.body': {
    en: 'Bookings and payments need an internet connection. Reconnect, then try again.',
    sw: 'Nafasi na malipo zinahitaji muunganisho wa intaneti. Ungana tena, kisha jaribu.',
  },
  'pwa.offline.retry': { en: 'Try again', sw: 'Jaribu tena' },
};

export const translations = entries as Record<string, Entry>;

function readStoredLanguage(): Language | null {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'en' || value === 'sw' ? value : null;
  } catch {
    return null;
  }
}

// The URL is the source of truth. A stored preference never triggers a
// redirect, so crawlers and direct links get the language in the path.
let currentLanguage: Language =
  typeof window !== 'undefined' && typeof window.location !== 'undefined'
    ? languageFromPath(window.location.pathname)
    : readStoredLanguage() ??
      (typeof document !== 'undefined' && document.documentElement.lang === 'sw' ? 'sw' : 'en');

export function getCurrentLanguage(): Language {
  return currentLanguage;
}

/** Replace {token} placeholders using brand values plus per-call extras. */
function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!template.includes('{')) {
    return template;
  }
  const merged: Record<string, string | number> = { ...brandTemplateVars(), ...vars };
  return template.replace(/\{(\w+)\}/g, (match, token: string) =>
    token in merged ? String(merged[token]) : match,
  );
}

export function t(key: string, vars?: Record<string, string | number>): string {
  const entry = translations[key];
  const template = entry ? entry[currentLanguage] ?? entry.en : key;
  return interpolate(template, vars);
}

function translateElement(element: HTMLElement, language: Language): void {
  const key = element.dataset.i18n;
  if (key) {
    element.textContent = t(key);
  }

  const placeholderKey = element.dataset.i18nPlaceholder;
  if (placeholderKey) {
    const entry = translations[placeholderKey];
    if (entry && (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement)) {
      element.placeholder = interpolate(entry[language] ?? entry.en);
    }
  }

  const ariaKey = element.dataset.i18nAria;
  if (ariaKey) {
    const entry = translations[ariaKey];
    if (entry) {
      element.setAttribute('aria-label', interpolate(entry[language] ?? entry.en));
    }
  }

  const titleKey = element.dataset.i18nTitle;
  if (titleKey) {
    const entry = translations[titleKey];
    if (entry) {
      element.setAttribute('title', interpolate(entry[language] ?? entry.en));
    }
  }
}

export function applyLanguage(language: Language): void {
  currentLanguage = language;

  // Prerendering calls this on the server; there is no DOM to translate there.
  if (typeof document === 'undefined') return;

  document.documentElement.lang = language;

  document.querySelectorAll<HTMLElement>('[data-i18n]').forEach((element) => {
    translateElement(element, language);
  });
  document.querySelectorAll<HTMLElement>('[data-i18n-placeholder]').forEach((element) => {
    translateElement(element, language);
  });
  document.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((element) => {
    translateElement(element, language);
  });
  document.querySelectorAll<HTMLElement>('[data-i18n-title]').forEach((element) => {
    translateElement(element, language);
  });

  document.querySelectorAll<HTMLElement>('[data-language-switch]').forEach((button) => {
    const en = button.querySelector<HTMLElement>('[data-lang="en"]');
    const sw = button.querySelector<HTMLElement>('[data-lang="sw"]');
    en?.classList.toggle('text-gold', language === 'en');
    en?.classList.toggle('text-white/60', language !== 'en');
    sw?.classList.toggle('text-gold', language === 'sw');
    sw?.classList.toggle('text-white/60', language !== 'sw');
  });
}

export function setLanguage(language: Language, notify = true): void {
  currentLanguage = language;
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Storage may be unavailable in private browsing.
    }
  }

  applyLanguage(language);

  if (notify && typeof document !== 'undefined') {
    const detail: LanguageChangeDetail = { language };
    document.dispatchEvent(new CustomEvent<LanguageChangeDetail>(LANGUAGE_CHANGE_EVENT, { detail }));
  }
}

export function initI18n(): void {
  applyLanguage(currentLanguage);
}

export function formatMoney(amount: number): string {
  return new Intl.NumberFormat(currentLanguage === 'sw' ? 'sw-KE' : 'en-KE', {
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDate(iso: string): string {
  if (!iso) {
    return '—';
  }
  const date = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(currentLanguage === 'sw' ? 'sw-KE' : 'en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}
