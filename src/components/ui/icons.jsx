import { FaWhatsapp } from "react-icons/fa";
import {
  LuArrowLeft,
  LuArrowRight,
  LuBatteryFull,
  LuBanknote,
  LuBell,
  LuBike,
  LuBoxes,
  LuBraces,
  LuCalendar,
  LuCamera,
  LuChartLine,
  LuCheck,
  LuChevronDown,
  LuChevronLeft,
  LuChevronRight,
  LuClock,
  LuCopy,
  LuDownload,
  LuEye,
  LuEyeOff,
  LuFileText,
  LuFlashlight,
  LuFolder,
  LuGrid3X3,
  LuGripVertical,
  LuHistory,
  LuImage,
  LuIndianRupee,
  LuInfo,
  LuKeyRound,
  LuLayoutDashboard,
  LuLightbulb,
  LuLink,
  LuListChecks,
  LuLock,
  LuLogOut,
  LuMapPin,
  LuMenu,
  LuMinus,
  LuMonitor,
  LuPackage,
  LuPencil,
  LuPhone,
  LuPlus,
  LuPower,
  LuPrinter,
  LuRefreshCw,
  LuRocket,
  LuRuler,
  LuSearch,
  LuSend,
  LuSettings,
  LuSignal,
  LuShieldCheck,
  LuSmartphone,
  LuStar,
  LuTag,
  LuTicketPercent,
  LuTrash2,
  LuChartColumn,
  LuTrendingDown,
  LuTrendingUp,
  LuTriangleAlert,
  LuTruck,
  LuUndo2,
  LuUpload,
  LuUsers,
  LuVideo,
  LuWallet,
  LuWifi,
  LuZap,
  LuX,
} from "react-icons/lu";

import { cn } from "@/utils/cn";

/**
 * Every icon in the panel comes from react-icons (Lucide outline set; the WhatsApp logo from
 * Font Awesome). The names are the panel's own, so a page asks for `customers` or `delivery`
 * and never cares which set it comes from. Swapping one is a one-line change here.
 */
const ICONS = {
  alert: LuTriangleAlert,
  arrowLeft: LuArrowLeft,
  arrowRight: LuArrowRight,
  battery: LuBatteryFull,
  bell: LuBell,
  braces: LuBraces,
  bulb: LuLightbulb,
  calendar: LuCalendar,
  camera: LuCamera,
  call: LuPhone,
  cash: LuBanknote,
  categories: LuTag,
  chart: LuChartLine,
  check: LuCheck,
  chevronDown: LuChevronDown,
  chevronLeft: LuChevronLeft,
  chevronRight: LuChevronRight,
  clock: LuClock,
  close: LuX,
  copy: LuCopy,
  coupon: LuTicketPercent,
  customers: LuUsers,
  dashboard: LuLayoutDashboard,
  download: LuDownload,
  delivery: LuTruck,
  edit: LuPencil,
  event: LuZap,
  eye: LuEye,
  eyeOff: LuEyeOff,
  flashlight: LuFlashlight,
  folder: LuFolder,
  grid: LuGrid3X3,
  grip: LuGripVertical,
  history: LuHistory,
  image: LuImage,
  info: LuInfo,
  inventory: LuBoxes,
  key: LuKeyRound,
  link: LuLink,
  location: LuMapPin,
  lock: LuLock,
  logout: LuLogOut,
  menu: LuMenu,
  minus: LuMinus,
  monitor: LuMonitor,
  orders: LuListChecks,
  phone: LuSmartphone,
  plus: LuPlus,
  power: LuPower,
  print: LuPrinter,
  products: LuPackage,
  refresh: LuRefreshCw,
  rider: LuBike,
  returns: LuUndo2,
  rocket: LuRocket,
  ruler: LuRuler,
  rupee: LuIndianRupee,
  search: LuSearch,
  send: LuSend,
  settings: LuSettings,
  signal: LuSignal,
  staff: LuShieldCheck,
  star: LuStar,
  template: LuFileText,
  trash: LuTrash2,
  insights: LuChartColumn,
  trendDown: LuTrendingDown,
  trendUp: LuTrendingUp,
  upload: LuUpload,
  video: LuVideo,
  wallet: LuWallet,
  whatsapp: FaWhatsapp,
  wifi: LuWifi,
};

/**
 * Drawn by hand, for an icon that react-icons does not have. Empty today: add the 24x24 path
 * here under a new name and `Icon` will use it.
 */
const CUSTOM_PATHS = {};

export function Icon({ name, className }) {
  const classes = cn("h-5 w-5 shrink-0", className);
  const Component = ICONS[name];
  if (Component) return <Component aria-hidden="true" className={classes} />;
  const path = CUSTOM_PATHS[name];
  if (!path) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={classes}
    >
      <path d={path} />
    </svg>
  );
}
