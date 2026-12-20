import {
  ArrowDownLeft,
  Car,
  CreditCard,
  Fuel,
  GraduationCap,
  HeartPulse,
  House,
  PawPrint,
  Plane,
  Repeat,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Ticket,
  UtensilsCrossed,
  Wallet,
  Zap,
  type LucideIcon,
} from "lucide-react";

/** Palavras (pt e en, como vêm da Pluggy) → ícone da lista de transações. */
const RULES: [RegExp, LucideIcon][] = [
  [/restaur|aliment|food|delivery|ifood|lanche|padaria|bar\b|caf[eé]|drink/i, UtensilsCrossed],
  [/mercado|supermerc|grocer|hortifruti|atacad/i, ShoppingCart],
  [/combust|posto|gas station|fuel|shell|ipiranga/i, Fuel],
  [/transp|uber|99|taxi|t[aá]xi|estaciona|parking|ped[aá]gio|toll|mobilid/i, Car],
  [/sa[uú]de|health|farm[aá]c|drug|pharm|hospital|m[eé]dic|clinic|dent/i, HeartPulse],
  [/viag|travel|a[eé]re|airline|hotel|hosped|airbnb|booking/i, Plane],
  [/assinat|subscr|stream|netflix|spotify|digital|servi[cç]os? digit|software/i, Repeat],
  [/educa|curso|escola|school|universi|livr|book/i, GraduationCap],
  [/lazer|entret|leisure|cinema|show|ingress|ticket|game|jogo/i, Ticket],
  [/casa|moradia|housing|aluguel|rent|condom|m[oó]vel|home/i, House],
  [/energia|luz|[aá]gua|utilit|internet|telefon|celular|telecom/i, Zap],
  [/vestu|roupa|cloth|moda|fashion|cal[cç]ad/i, Shirt],
  [/pet|veterin/i, PawPrint],
  [/eletr[oô]n|electronic|tecnolog/i, Smartphone],
  [/compra|shopping|loja|store|varejo|retail|marketplace/i, ShoppingBag],
  [/transfer|pix|saque|tarifa|juros|fee|banc/i, Wallet],
];

export function categoryIcon(category: string, isCredit = false): LucideIcon {
  if (isCredit) return ArrowDownLeft;
  return RULES.find(([re]) => re.test(category))?.[1] ?? CreditCard;
}
