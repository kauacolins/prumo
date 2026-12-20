import { ImageResponse } from "next/og";
import { MARK_PATH, MARK_VIEWBOX } from "@/components/logo";

/**
 * Ícone do app: a logomarca (o "P" creme) no quadrado verde, como o da tela de login.
 * `fullBleed` preenche tudo (iOS e ícone maskable, que o sistema recorta sozinho).
 */
export function appIcon(size: number, { fullBleed = false }: { fullBleed?: boolean } = {}) {
  // No maskable só os 80% centrais aparecem com certeza: a letra fica menor.
  const mark = size * (fullBleed ? 0.46 : 0.56);
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #043d20 0%, #0b6b3a 100%)",
          borderRadius: fullBleed ? 0 : size * 0.22,
        }}
      >
        <svg width={mark} height={(mark * MARK_VIEWBOX.h) / MARK_VIEWBOX.w} viewBox={`0 0 ${MARK_VIEWBOX.w} ${MARK_VIEWBOX.h}`}>
          <path fill="#f3f2f0" d={MARK_PATH} />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
