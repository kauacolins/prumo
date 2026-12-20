import { ImageResponse } from "next/og";

/**
 * Ícone do app: o "P" branco e encorpado no quadrado verde, como o da tela de login.
 * O "P" é desenhado em vetor (a fonte padrão do gerador de imagens só tem peso normal).
 * `fullBleed` preenche tudo (iOS e ícone maskable, que o sistema recorta sozinho).
 */
export function appIcon(size: number, { fullBleed = false }: { fullBleed?: boolean } = {}) {
  // No maskable só os 80% centrais aparecem com certeza: a letra fica menor.
  const letter = size * (fullBleed ? 0.5 : 0.62);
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
        <svg width={letter} height={letter} viewBox="0 0 100 100">
          <path
            fill="white"
            fillRule="evenodd"
            d="M26 14h28a22 22 0 0 1 0 44H42v28H26z M42 28v16h11a8 8 0 0 0 0-16z"
          />
        </svg>
      </div>
    ),
    { width: size, height: size },
  );
}
