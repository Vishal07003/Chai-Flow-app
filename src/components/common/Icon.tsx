import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ArrowLeftRight from 'lucide-react-native/icons/arrow-left-right';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import Banknote from 'lucide-react-native/icons/banknote';
import Bell from 'lucide-react-native/icons/bell';
import BellOff from 'lucide-react-native/icons/bell-off';
import Bike from 'lucide-react-native/icons/bike';
import BookOpen from 'lucide-react-native/icons/book-open';
import Calendar from 'lucide-react-native/icons/calendar';
import CalendarDays from 'lucide-react-native/icons/calendar-days';
import Camera from 'lucide-react-native/icons/camera';
import ChartColumn from 'lucide-react-native/icons/chart-column';
import ChartColumnBig from 'lucide-react-native/icons/chart-column-big';
import ChartLine from 'lucide-react-native/icons/chart-line';
import Check from 'lucide-react-native/icons/check';
import CheckCheck from 'lucide-react-native/icons/check-check';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import ChevronUp from 'lucide-react-native/icons/chevron-up';
import Circle from 'lucide-react-native/icons/circle';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import CircleCheckBig from 'lucide-react-native/icons/circle-check-big';
import CircleEllipsis from 'lucide-react-native/icons/circle-ellipsis';
import CircleExclamationPoint from 'lucide-react-native/icons/circle-exclamation-point';
import CirclePause from 'lucide-react-native/icons/circle-pause';
import CirclePlay from 'lucide-react-native/icons/circle-play';
import CirclePlus from 'lucide-react-native/icons/circle-plus';
import CircleQuestionMark from 'lucide-react-native/icons/circle-question-mark';
import CircleUser from 'lucide-react-native/icons/circle-user';
import CircleX from 'lucide-react-native/icons/circle-x';
import Clock from 'lucide-react-native/icons/clock';
import CloudOff from 'lucide-react-native/icons/cloud-off';
import CloudUpload from 'lucide-react-native/icons/cloud-upload';
import Coffee from 'lucide-react-native/icons/coffee';
import Download from 'lucide-react-native/icons/download';
import Ellipsis from 'lucide-react-native/icons/ellipsis';
import Eye from 'lucide-react-native/icons/eye';
import FileText from 'lucide-react-native/icons/file-text';
import GitCommitHorizontal from 'lucide-react-native/icons/git-commit-horizontal';
import Globe from 'lucide-react-native/icons/globe';
import Hand from 'lucide-react-native/icons/hand';
import Hourglass from 'lucide-react-native/icons/hourglass';
import House from 'lucide-react-native/icons/house';
import Smartphone from 'lucide-react-native/icons/smartphone';
import Image from 'lucide-react-native/icons/image';
import Images from 'lucide-react-native/icons/images';
import Inbox from 'lucide-react-native/icons/inbox';
import Info from 'lucide-react-native/icons/info';
import Languages from 'lucide-react-native/icons/languages';
import LayoutGrid from 'lucide-react-native/icons/layout-grid';
import List from 'lucide-react-native/icons/list';
import LocateFixed from 'lucide-react-native/icons/locate-fixed';
import Lock from 'lucide-react-native/icons/lock';
import LogOut from 'lucide-react-native/icons/log-out';
import Mail from 'lucide-react-native/icons/mail';
import Map from 'lucide-react-native/icons/map';
import MapPin from 'lucide-react-native/icons/map-pin';
import Menu from 'lucide-react-native/icons/menu';
import MessageCircle from 'lucide-react-native/icons/message-circle';
import Minus from 'lucide-react-native/icons/minus';
import Navigation from 'lucide-react-native/icons/navigation';
import Newspaper from 'lucide-react-native/icons/newspaper';
import Package from 'lucide-react-native/icons/package';
import Pause from 'lucide-react-native/icons/pause';
import Pencil from 'lucide-react-native/icons/pencil';
import Phone from 'lucide-react-native/icons/phone';
import Play from 'lucide-react-native/icons/play';
import Plus from 'lucide-react-native/icons/plus';
import Power from 'lucide-react-native/icons/power';
import Radio from 'lucide-react-native/icons/radio';
import Receipt from 'lucide-react-native/icons/receipt';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import Repeat from 'lucide-react-native/icons/repeat';
import Save from 'lucide-react-native/icons/save';
import Search from 'lucide-react-native/icons/search';
import Settings from 'lucide-react-native/icons/settings';
import Share from 'lucide-react-native/icons/share';
import Share2 from 'lucide-react-native/icons/share-2';
import Shield from 'lucide-react-native/icons/shield';
import ShieldCheck from 'lucide-react-native/icons/shield-check';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import ShoppingBasket from 'lucide-react-native/icons/shopping-basket';
import ShoppingCart from 'lucide-react-native/icons/shopping-cart';
import Signpost from 'lucide-react-native/icons/signpost';
import SlidersHorizontal from 'lucide-react-native/icons/sliders-horizontal';
import Square from 'lucide-react-native/icons/square';
import SquareCheck from 'lucide-react-native/icons/square-check';
import SquarePen from 'lucide-react-native/icons/square-pen';
import Store from 'lucide-react-native/icons/store';
import Tag from 'lucide-react-native/icons/tag';
import Trash from 'lucide-react-native/icons/trash';
import TrendingUp from 'lucide-react-native/icons/trending-up';
import TriangleExclamationPoint from 'lucide-react-native/icons/triangle-exclamation-point';
import Type from 'lucide-react-native/icons/type';
import Undo2 from 'lucide-react-native/icons/undo-2';
import User from 'lucide-react-native/icons/user';
import UserPlus from 'lucide-react-native/icons/user-plus';
import Users from 'lucide-react-native/icons/users';
import Utensils from 'lucide-react-native/icons/utensils';
import UtensilsCrossed from 'lucide-react-native/icons/utensils-crossed';
import Volume1 from 'lucide-react-native/icons/volume-1';
import Volume2 from 'lucide-react-native/icons/volume-2';
import Wallet from 'lucide-react-native/icons/wallet';
import X from 'lucide-react-native/icons/x';
import Zap from 'lucide-react-native/icons/zap';

/**
 * App icon set (Lucide). Takes the old Ionicons-style names so existing screens
 * did not need rewriting: "call", "call-outline" and "call-sharp" all map to Phone.
 * Each icon is imported from its own file so only these icons ship in the bundle.
 * Add an icon: import it above and add its name to ICONS.
 */
const ICONS: Record<string, React.ComponentType<any>> = {
  add: Plus,
  'add-circle': CirclePlus,
  'alert-circle': CircleExclamationPoint,
  analytics: ChartLine,
  'arrow-back': ArrowLeft,
  'arrow-forward': ArrowRight,
  'arrow-undo': Undo2,
  'bag-check': ShoppingBag,
  'bar-chart': ChartColumn,
  basket: ShoppingBasket,
  bicycle: Bike,
  book: BookOpen,
  cafe: Coffee,
  calendar: Calendar,
  call: Phone,
  camera: Camera,
  cart: ShoppingCart,
  cash: Banknote,
  chatbubble: MessageCircle,
  checkbox: SquareCheck,
  checkmark: Check,
  'checkmark-circle': CircleCheck,
  'checkmark-done': CheckCheck,
  'checkmark-done-circle': CircleCheckBig,
  'chevron-back': ChevronLeft,
  'chevron-down': ChevronDown,
  'chevron-forward': ChevronRight,
  'chevron-up': ChevronUp,
  close: X,
  'close-circle': CircleX,
  'cloud-offline': CloudOff,
  'cloud-upload': CloudUpload,
  create: SquarePen,
  cube: Package,
  'document-text': FileText,
  download: Download,
  ellipse: Circle,
  'ellipsis-horizontal': Ellipsis,
  'ellipsis-horizontal-circle': CircleEllipsis,
  eye: Eye,
  'fast-food': UtensilsCrossed,
  'file-tray': Inbox,
  flash: Zap,
  'git-commit': GitCommitHorizontal,
  globe: Globe,
  grid: LayoutGrid,
  'hand-left': Hand,
  help: CircleQuestionMark,
  home: House,
  'help-circle': CircleQuestionMark,
  hourglass: Hourglass,
  image: Image,
  images: Images,
  'information-circle': Info,
  language: Languages,
  list: List,
  locate: LocateFixed,
  location: MapPin,
  'lock-closed': Lock,
  'log-out': LogOut,
  'logo-whatsapp': MessageCircle,
  mail: Mail,
  map: Map,
  menu: Menu,
  navigate: Navigation,
  'navigate-circle': Navigation,
  newspaper: Newspaper,
  notifications: Bell,
  'notifications-off': BellOff,
  options: SlidersHorizontal,
  pause: Pause,
  'pause-circle': CirclePause,
  pencil: Pencil,
  'phone-portrait': Smartphone,
  people: Users,
  person: User,
  'person-add': UserPlus,
  'person-circle': CircleUser,
  play: Play,
  'play-circle': CirclePlay,
  power: Power,
  pricetag: Tag,
  radio: Radio,
  receipt: Receipt,
  refresh: RefreshCw,
  remove: Minus,
  repeat: Repeat,
  restaurant: Utensils,
  save: Save,
  search: Search,
  settings: Settings,
  share: Share,
  'share-social': Share2,
  shield: Shield,
  'shield-checkmark': ShieldCheck,
  square: Square,
  'stats-chart': ChartColumnBig,
  storefront: Store,
  'swap-horizontal': ArrowLeftRight,
  text: Type,
  time: Clock,
  today: CalendarDays,
  'trail-sign': Signpost,
  trash: Trash,
  'trending-up': TrendingUp,
  'volume-high': Volume2,
  'volume-medium': Volume1,
  wallet: Wallet,
  warning: TriangleExclamationPoint,
};

export interface IconProps {
  name: string;
  size?: number;
  color?: string;
  style?: StyleProp<ViewStyle>;
  strokeWidth?: number;
}

export default function Icon({
  name,
  size = 24,
  color = '#111827',
  style,
  strokeWidth,
}: IconProps) {
  const base = name.replace(/-(outline|sharp)$/, '');
  const Glyph = ICONS[base];
  if (!Glyph) {
    if (__DEV__) console.warn(`[Icon] no icon mapped for "${name}"`);
    return null;
  }
  // Ionicons "filled" names (no -outline) were used for selected states: draw them a bit bolder.
  const weight = strokeWidth ?? (name === base ? 2.25 : 1.9);
  return <Glyph size={size} color={color} strokeWidth={weight} style={style} />;
}
