// Logomarca do Prumo: o "P" com as duas hastes em ascensão.
// Desenho vetorizado do arquivo de marca; a cor vem de currentColor.
export const MARK_PATH =
  "M95.2 224.0 L94.0 224.2 L3.0 278.5 L0.8 280.5 L0.0 282.0 L0.2 385.2 L95.0 385.5 L95.5 385.0 L95.8 230.2ZM21.0 0.5 L21.0 162.8 L21.5 163.2 L65.8 136.8 L161.0 78.5 L164.8 77.0 L169.0 76.0 L302.8 76.0 L305.5 76.8 L308.5 78.5 L311.0 81.2 L312.5 84.5 L313.0 176.8 L312.2 181.5 L309.8 187.8 L304.8 194.8 L298.0 201.0 L229.2 246.8 L228.5 246.0 L228.5 141.2 L228.0 140.8 L226.8 141.0 L129.8 203.2 L126.2 207.0 L125.0 209.8 L125.0 385.2 L144.0 385.5 L152.2 385.0 L165.5 382.2 L173.8 379.5 L184.0 374.5 L192.0 369.5 L199.8 363.2 L208.0 354.8 L215.5 344.5 L219.5 337.2 L223.5 328.0 L226.5 317.8 L228.5 303.5 L228.5 267.2 L229.2 266.5 L290.2 266.5 L300.0 265.8 L312.0 263.8 L320.2 261.8 L335.2 256.8 L352.0 248.8 L364.2 240.8 L372.8 234.0 L382.8 224.5 L390.0 215.8 L396.8 206.2 L402.8 196.0 L408.8 183.0 L411.8 174.0 L414.5 163.8 L416.8 150.0 L417.0 128.2 L416.2 119.5 L413.0 102.8 L409.8 91.5 L406.8 83.5 L398.8 67.8 L391.5 57.0 L384.8 48.5 L375.8 39.0 L364.2 29.2 L351.8 20.8 L344.0 16.5 L330.8 10.2 L315.8 5.2 L302.2 2.2 L285.5 0.2 L21.5 0.0Z";

export const MARK_VIEWBOX = { w: 417, h: 385.5 };

export function LogoMark({ className = "", title }: { className?: string; title?: string }) {
  return (
    <svg viewBox={`0 0 ${MARK_VIEWBOX.w} ${MARK_VIEWBOX.h}`} className={className} fill="currentColor" role={title ? "img" : undefined} aria-hidden={title ? undefined : true}>
      {title && <title>{title}</title>}
      <path d={MARK_PATH} />
    </svg>
  );
}

/** Ícone do app: quadrado verde (gradiente da marca) com o P creme, igual ao ícone instalado. */
export function LogoIcon({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center justify-center bg-gradient-to-br from-brand to-brand-2 text-brand-cream ${className}`} aria-hidden>
      <LogoMark className="w-[56%]" />
    </span>
  );
}
