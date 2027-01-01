import type { QuoteResult } from './combo-engine';

export type BookingMode = 'hourly' | 'overnight' | 'daily';

export interface CalendarDaySummary {
  availableRoomCount: number;
  totalRooms: number;
  minDailyPrice: number | null; // lowest DAILY price among available rooms (null if 0 available)
  isWeekend: boolean;
  isPast: boolean;
  freeRoomIds: string[];
}

export interface CalendarBranchCount {
  name: string;
  totalRooms: number;
}

export interface CalendarAvailabilityResponse {
  startMonth: string; // "YYYY-MM"
  months: number; // 1..3
  weekendDays: number[];
  losDiscount3NightsPct: number;
  losDiscount7NightsPct: number;
  dates: Record<string, CalendarDaySummary>;
  branchCounts?: Record<string, CalendarBranchCount>;
}

export interface RoomPricingOverrideSummary {
  comboId: string;
  comboCode?: string;
  weekdayPrice: number;
  weekendPrice: number;
}

export interface SearchRoomCardData {
  id: string;
  name: string;
  nameEn?: string | null;
  roomType: string;
  propertyId: string;
  propertySlug?: string;
  propertyName: string;
  propertyNameEn?: string | null;
  propertyAddress?: string | null;
  images: string[];
  description?: string | null;
  descriptionEn?: string | null;
  amenities?: unknown;
  area?: string | null;
  areaLabel?: string | null;
  areaSqm?: number;
  bedType?: string | null;
  bedTypeEn?: string | null;
  capacity: number;
  price: number;
  highlights: string[];
  allTags?: string[];
  roomPricingOverrides?: RoomPricingOverrideSummary[];
}

export interface BookingModePropertyOption {
  id: string;
  slug: string;
  name: string;
  nameEn?: string | null;
  totalRooms?: number;
}

/** Lane A: src/components/booking/DateRangePriceCalendar.tsx */
export interface DateRangePriceCalendarProps {
  checkInDate: string; // "YYYY-MM-DD" (VN)
  checkOutDate: string; // "YYYY-MM-DD" (VN), strictly > checkInDate
  onChangeRange: (checkInDate: string, checkOutDate: string) => void;
  calendarData: CalendarAvailabilityResponse | null;
  isLoading?: boolean;
  visibleMonth: string; // "YYYY-MM"
  onChangeVisibleMonth: (month: string) => void;
  locale: string;
  todayStr?: string; // "YYYY-MM-DD" (VN)
  losDiscount3NightsPct?: number;
  losDiscount7NightsPct?: number;
  maxNights?: number;
  onClose?: () => void;
  className?: string;
}

/** Lane A: src/components/booking/BookingModeBar.tsx */
export interface BookingModeBarProps {
  mode: BookingMode;
  onChangeMode: (mode: BookingMode) => void;
  checkInDate: string; // "YYYY-MM-DD"
  checkOutDate: string; // "YYYY-MM-DD"
  onChangeDateRange: (checkInDate: string, checkOutDate: string) => void;
  checkInTime?: string; // "HH:mm" (used in hourly mode)
  durationHours?: number; // e.g. 3 | 4 | 9 (used in hourly mode)
  onChangeCheckInTime?: (time: string) => void;
  onChangeDurationHours?: (hours: number) => void;
  guests: number;
  onChangeGuests: (guests: number) => void;
  selectedProperty: string; // 'all' or property slug/id
  properties: BookingModePropertyOption[];
  onChangeProperty: (property: string) => void;
  calendarData?: CalendarAvailabilityResponse | null;
  isCalendarLoading?: boolean;
  visibleMonth?: string; // "YYYY-MM"
  onChangeVisibleMonth?: (month: string) => void;
  losDiscount3NightsPct?: number;
  losDiscount7NightsPct?: number;
  locale: string;
  todayStr?: string;
  className?: string;
}

/** Lane B: src/components/booking/RoomPhotoCarousel.tsx */
export interface RoomPhotoCarouselProps {
  images: string[];
  roomName: string;
  badge?: string | null;
  aspectClassName?: string;
  onImageClick?: (index: number) => void;
  priority?: boolean;
  className?: string;
}

/** Lane B: src/components/booking/RoomDetailDrawer.tsx */
export interface RoomDetailDrawerProps {
  room: SearchRoomCardData | null;
  isOpen: boolean;
  onClose: () => void;
  quote?: QuoteResult | null;
  mode?: BookingMode;
  checkInDisplay?: string;
  checkOutDisplay?: string;
  isAvailable?: boolean;
  unavailableReason?: string | null;
  onBook?: (roomId: string) => void;
  zaloUrl?: string | null;
  cancellationPolicy?: string | null;
  locale: string;
}

/** Lane B: src/components/booking/MiniDateStrip.tsx */
export interface MiniDateStripProps {
  roomId: string;
  startDate: string; // "YYYY-MM-DD"
  daysCount?: number; // default 7
  selectedCheckIn?: string; // "YYYY-MM-DD"
  selectedCheckOut?: string; // "YYYY-MM-DD"
  calendarData: CalendarAvailabilityResponse | null;
  onSelectDate?: (dateStr: string) => void;
  locale: string;
  className?: string;
}
