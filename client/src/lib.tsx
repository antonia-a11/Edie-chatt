import {
Briefcase,
Cake,
Camera,
Candy,
Car,
Castle,
Cherry,
Coffee,
Coins,
Crown,
Diamond,
Flower2,
Gem,
Gift,
Glasses,
Globe,
Guitar,
Headphones,
Heart,
Helicopter,
Home,
Image as ImageIcon,
Key,
Music,
Plane,
Rocket,
Sailboat,
Shirt,
Sparkles,
Star,
Sun,
Trophy,
Video,
Watch,
Wine,
type LucideIcon,
} from "lucide-react";
import { api, type ApiResponse } from "./api";
import { localeOf, yesterdayWord } from "./i18n-ui";

// The currently selected UI language, mirrored here by the settings
// provider so the plain formatting helpers below (used all over the
// views) format dates and amounts in the language the person picked.
let uiLang = "sk";
export function setUiLang(lang: string): void {
  uiLang = lang;
}
export function getUiLang(): string {
  return uiLang;
}
import eur10 from "./assets/edie-bankovka-10.png";
import eur20 from "./assets/edie-bankovka-20.png";
import eur30 from "./assets/edie-bankovka-30.jpg";
import eur40 from "./assets/edie-bankovka-40.jpg";
import eur50 from "./assets/edie-bankovka-50.png";
import eur60 from "./assets/edie-bankovka-60.jpg";
import eur70 from "./assets/edie-bankovka-70.jpg";
import eur80 from "./assets/edie-bankovka-80.jpg";
import eur100 from "./assets/edie-bankovka-100.png";
import eur150 from "./assets/edie-bankovka-150.jpg";
import eur200 from "./assets/edie-bankovka-200.png";
import eur250 from "./assets/edie-bankovka-250.jpg";
import eur300 from "./assets/edie-bankovka-300.jpg";
import eur350 from "./assets/edie-bankovka-350.jpg";
import eur400 from "./assets/edie-bankovka-400.jpg";
import eur450 from "./assets/edie-bankovka-450.jpg";
import eur500 from "./assets/edie-bankovka-500.png";
import tancujuceMyskyVideo from "./assets/tancujuce-mysky.mp4";
import tancujuceMyskyPoster from "./assets/tancujuce-mysky.jpg";
import zlatyKlavirImage from "./assets/zlaty-klavir.jpg";

export type Contact = ApiResponse<typeof api, "listContacts">["contacts"][number];
export type Person = ApiResponse<typeof api, "searchPeople">["people"][number];
export type FriendRequest = ApiResponse<
  typeof api,
  "listFriendRequests"
>["requests"][number];
export type CurrentUser = NonNullable<ApiResponse<typeof api, "me">["user"]>;
export type Message = ApiResponse<typeof api, "listMessages">["messages"][number];
export type Room = ApiResponse<typeof api, "listRooms">["rooms"][number];
export type RoomMessage = ApiResponse<
  typeof api,
  "listRoomMessages"
>["messages"][number];
export type RoomMember = ApiResponse<
  typeof api,
  "listRoomMembers"
>["members"][number];
export type RoomCallParticipant = ApiResponse<
  typeof api,
  "joinRoomCall"
>["participants"][number];
export type GiftDef = ApiResponse<typeof api, "getShop">["gifts"][number];
export type PackDef = ApiResponse<typeof api, "getShop">["packs"][number];
export type CallRow = ApiResponse<typeof api, "listCalls">["calls"][number];
export type IncomingCall = NonNullable<
  ApiResponse<typeof api, "getIncomingCall">["call"]
>;
export type CallInvite = NonNullable<
  ApiResponse<typeof api, "getCallInvite">["invite"]
>;
export type CallParticipant = ApiResponse<
  typeof api,
  "joinGroupCall"
>["participants"][number];
export type SentCallInvite = ApiResponse<
  typeof api,
  "pollGroupCall"
>["invites"][number];
export type Transaction = ApiResponse<
  typeof api,
  "listTransactions"
>["transactions"][number];
export type HotelRoomTile = ApiResponse<
  typeof api,
  "getHotel"
>["rooms"][number];
export type HotelAccess = ApiResponse<typeof api, "enterHotelRoom">;
export type HotelMessage = ApiResponse<
  typeof api,
  "listHotelMessages"
>["messages"][number];
export type HotelCallParticipant = ApiResponse<
  typeof api,
  "joinHotelCall"
>["participants"][number];
export type Marketplace = ApiResponse<typeof api, "getMarketplace">;
export type ShopCurrency = Marketplace["currencies"][number];
export type ShopPartner = Marketplace["partners"][number];
export type ShopProduct = ShopPartner["products"][number];
export type ShopOrder = Marketplace["orders"][number];

export const GIFT_ICONS: Record<string, LucideIcon> = {
  heart: Heart,
  flower: Flower2,
  coffee: Coffee,
  cherry: Cherry,
  candy: Candy,
  music: Music,
  star: Star,
  cake: Cake,
  gift: Gift,
  wine: Wine,
  crown: Crown,
  gem: Gem,
  video: Video,
  image: ImageIcon,
  // Luxury series icons.
  watch: Watch,
  diamond: Diamond,
  coins: Coins,
  sparkles: Sparkles,
  car: Car,
  sailboat: Sailboat,
  plane: Plane,
  helicopter: Helicopter,
  home: Home,
  castle: Castle,
  rocket: Rocket,
  globe: Globe,
  camera: Camera,
  guitar: Guitar,
  trophy: Trophy,
  key: Key,
  briefcase: Briefcase,
  glasses: Glasses,
  shirt: Shirt,
  sun: Sun,
  headphones: Headphones,
};

// Edie chatt's OWN play banknotes, keyed by gift id: original artwork
// drawn for the app — a wavy, distorted cartoon note with the kitten
// mascot, the EDIECHATT brand and the words "HRACIA BANKOVKA — NIE JE
// PLATIDLO" (play banknote — not legal tender) baked in. The design
// deliberately looks nothing like a real euro banknote, so it can
// never be mistaken for real money, and the series runs in
// denominations that do not exist in the real world (10–500,
// including 30, 40, 60, 70, 80, 150, 250, 300, 350, 400 and 450).
// The number on a note IS its price: a note costs its face value in
// coins, and the recipient is credited that value minus the
// founder's flat 3.50 EUR share (taken from every gift).
export const BANKNOTE_IMAGES: Record<string, string> = {
  "banka-10": eur10,
  "banka-20": eur20,
  "banka-30": eur30,
  "banka-40": eur40,
  "banka-50": eur50,
  "banka-60": eur60,
  "banka-70": eur70,
  "banka-80": eur80,
  "banka-100": eur100,
  "banka-150": eur150,
  "banka-200": eur200,
  "banka-250": eur250,
  "banka-300": eur300,
  "banka-350": eur350,
  "banka-400": eur400,
  "banka-450": eur450,
  "banka-500": eur500,
};

export function banknoteImage(giftId: string | null | undefined): string | null {
  if (!giftId) return null;
  return BANKNOTE_IMAGES[giftId] ?? null;
}

// Real pixel size of each play-banknote picture — the original seven
// notes are drawn at 1200 × 750, the eleven added denominations at
// 1200 × 800. Rendered at natural size (the gift gallery cards and
// the gift sheet) the <img> carries these as width/height attributes,
// so the browser reserves the picture's exact box before its bytes
// arrive — without them every lazy picture popped in at full height
// while scrolling and the whole gallery jumped under the reader's
// finger.
export const BANKNOTE_DIMS: Record<string, { w: number; h: number }> = {
  "banka-10": { w: 1200, h: 750 },
  "banka-20": { w: 1200, h: 750 },
  "banka-30": { w: 1200, h: 800 },
  "banka-40": { w: 1200, h: 800 },
  "banka-50": { w: 1200, h: 750 },
  "banka-60": { w: 1200, h: 800 },
  "banka-70": { w: 1200, h: 800 },
  "banka-80": { w: 1200, h: 800 },
  "banka-100": { w: 1200, h: 750 },
  "banka-150": { w: 1200, h: 800 },
  "banka-200": { w: 1200, h: 750 },
  "banka-250": { w: 1200, h: 800 },
  "banka-300": { w: 1200, h: 800 },
  "banka-350": { w: 1200, h: 800 },
  "banka-400": { w: 1200, h: 800 },
  "banka-450": { w: 1200, h: 800 },
  "banka-500": { w: 1200, h: 750 },
};

export function banknoteDims(
  giftId: string | null | undefined,
): { w: number; h: number } | null {
  if (!giftId) return null;
  return BANKNOTE_DIMS[giftId] ?? null;
}

// Video gifts in the catalog, keyed by gift id: the clip itself and a
// still poster frame. "Tancujúce myšky" is the video the owner sent to
// be added to the gift gallery — two animated mice dancing. The bytes
// are bundled with the app (a web-optimised re-encode of the owner's
// original file), so the gift plays the same for everyone.
export const GIFT_VIDEOS: Record<string, { src: string; poster: string }> = {
  "tancujuce-mysky": {
    src: tancujuceMyskyVideo,
    poster: tancujuceMyskyPoster,
  },
};

export function giftVideo(
  giftId: string | null | undefined,
): { src: string; poster: string } | null {
  if (!giftId) return null;
  return GIFT_VIDEOS[giftId] ?? null;
}

// Picture gifts in the catalog, keyed by gift id: a full picture the
// gift shows everywhere instead of an icon. "Zlatý klavír" is the
// demo gift from the picture the owner sent to try out — a golden
// piano / organ with sheet music and golden notes. The bytes are
// bundled with the app (the owner's own file), so the gift looks the
// same for everyone.
export const GIFT_IMAGES: Record<string, string> = {
  "zlaty-klavir": zlatyKlavirImage,
};

export function giftImage(giftId: string | null | undefined): string | null {
  if (!giftId) return null;
  return GIFT_IMAGES[giftId] ?? null;
}

/**
 * The visual for one catalog gift tile: the looping muted clip for a
 * video gift, the gift's own picture for a picture gift, the gift's
 * Lucide icon otherwise. Shared by every gift catalog (gallery, chat
 * sheet, room, hotel, call panel) so the video and picture gifts look
 * the same everywhere.
 */
export function GiftTileVisual({
  giftId,
  icon,
  size = 36,
}: {
  giftId: string;
  icon: string;
  size?: number;
}) {
  const video = giftVideo(giftId);
  if (video) {
    return (
      <video
        src={video.src}
        poster={video.poster}
        className={`w-full rounded-2xl object-cover ${
          size <= 20 ? "h-5" : size <= 30 ? "h-10" : "h-[4.5rem]"
        }`}
        muted
        loop
        autoPlay
        playsInline
        preload="metadata"
        aria-hidden="true"
      />
    );
  }
  const image = giftImage(giftId);
  if (image) {
    return (
      <img
        src={image}
        alt=""
        className={`w-full rounded-2xl object-cover ${
          size <= 20 ? "h-5" : size <= 30 ? "h-10" : "h-[4.5rem]"
        }`}
        loading="lazy"
        draggable={false}
        aria-hidden="true"
      />
    );
  }
  const Icon = GIFT_ICONS[icon] ?? Gift;
  return <Icon size={size} strokeWidth={1.6} />;
}

export type PaymentMethodId =
  | "card"
  | "transfer"
  | "paypal"
  | "apple_pay"
  | "google_pay";

export const PAYMENT_METHODS: {
  id: PaymentMethodId;
  label: string;
  hint: string;
}[] = [
  { id: "card", label: "Platobná karta", hint: "Visa, Mastercard, Maestro" },
  { id: "transfer", label: "Bankový prevod", hint: "Zo svojho bankového účtu" },
  { id: "paypal", label: "PayPal", hint: "Z tvojho PayPal účtu" },
  { id: "apple_pay", label: "Apple Pay", hint: "Rýchla platba cez Apple Pay" },
  { id: "google_pay", label: "Google Pay", hint: "Rýchla platba cez Google Pay" },
];

const AVATAR_GRADIENTS: Record<string, string> = {
  blue: "linear-gradient(135deg,#38B6FF,#0066E8)",
  violet: "linear-gradient(135deg,#B18CFF,#6D28F0)",
  pink: "linear-gradient(135deg,#FF8FBF,#E0245E)",
  orange: "linear-gradient(135deg,#FFB25E,#F76707)",
  teal: "linear-gradient(135deg,#3EDAD8,#0B7285)",
  green: "linear-gradient(135deg,#7BD88F,#2B8A3E)",
  red: "linear-gradient(135deg,#FF8787,#D6336C)",
  indigo: "linear-gradient(135deg,#91A7FF,#3B5BDB)",
};

export function avatarGradient(color: string): string {
  return AVATAR_GRADIENTS[color] ?? AVATAR_GRADIENTS.blue ?? "";
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "?";
  const second = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "";
  return (first + second).toUpperCase();
}

export function formatEur(cents: number): string {
  return (cents / 100).toLocaleString(localeOf(uiLang), {
    style: "currency",
    currency: "EUR",
  });
}

export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString(localeOf(uiLang), {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatListTime(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return formatClock(iso);
  const diffDays = Math.floor(
    (new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() -
      new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) /
      86400000,
  );
  if (diffDays === 1) return yesterdayWord(uiLang);
  if (diffDays > 1 && diffDays < 7)
    return d.toLocaleDateString(localeOf(uiLang), { weekday: "short" });
  return d.toLocaleDateString(localeOf(uiLang), {
    day: "numeric",
    month: "numeric",
    year: "2-digit",
  });
}

export function formatFullDate(iso: string): string {
  return new Date(iso).toLocaleDateString(localeOf(uiLang), {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
}

export function formatDuration(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  if (m === 0) return `${s} s`;
  return `${m} min ${s.toString().padStart(2, "0")} s`;
}

export function formatCallTimer(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  const h = Math.floor(m / 60);
  const mm = h > 0 ? m % 60 : m;
  const base = `${mm.toString().padStart(2, "0")}:${s
    .toString()
    .padStart(2, "0")}`;
  return h > 0 ? `${h}:${base}` : base;
}
