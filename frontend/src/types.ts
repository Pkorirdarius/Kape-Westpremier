export type Language = 'en' | 'sw';

export interface LanguageChangeDetail {
  language: Language;
}

export type PageId =
  | 'home'
  | 'rooms'
  | 'booking'
  | 'facilities'
  | 'dining'
  | 'conference'
  | 'gym'
  | 'dashboard'
  | 'offers'
  | 'contact';

export interface RoomType {
  id: string;
  nameKey: string;
  sleeps: number;
  bedKey: string;
  image: string;
  bestForKey: string;
}

export const ROOMS: RoomType[] = [
  {
    id: 'superior',
    nameKey: 'room.superior.name',
    sleeps: 2,
    bedKey: 'room.superior.bed',
    image: '/images/room-superior-3.webp',
    bestForKey: 'room.superior.bestFor',
  },
  {
    id: 'deluxe',
    nameKey: 'room.deluxe.name',
    sleeps: 2,
    bedKey: 'room.deluxe.bed',
    image: '/images/room-deluxe-2.webp',
    bestForKey: 'room.deluxe.bestFor',
  },
  {
    id: 'twin',
    nameKey: 'room.twin.name',
    sleeps: 2,
    bedKey: 'room.twin.bed',
    image: '/images/room-twin-4.webp',
    bestForKey: 'room.twin.bestFor',
  },
  {
    id: 'en-suite',
    nameKey: 'room.ensuite.name',
    sleeps: 2,
    bedKey: 'room.ensuite.bed',
    image: '/images/room-mara.webp',
    bestForKey: 'room.ensuite.bestFor',
  },
];

export type MealPlanId = 'room-only' | 'breakfast' | 'dinner' | 'half-board' | 'full-board';

export interface MealPlan {
  id: MealPlanId;
  labelKey: string;
  noteKey: string;
}

export const MEAL_PLANS: MealPlan[] = [
  { id: 'room-only', labelKey: 'meal.roomOnly', noteKey: 'meal.roomOnlyNote' },
  { id: 'breakfast', labelKey: 'meal.breakfast', noteKey: 'meal.breakfastNote' },
  { id: 'dinner', labelKey: 'meal.dinner', noteKey: 'meal.dinnerNote' },
  { id: 'half-board', labelKey: 'meal.halfBoard', noteKey: 'meal.halfBoardNote' },
  { id: 'full-board', labelKey: 'meal.fullBoard', noteKey: 'meal.fullBoardNote' },
];
