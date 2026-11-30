import type { Metadata } from "next";
import { DesktopOverlayClient } from "@/components/DesktopOverlayClient";

export const metadata: Metadata = {
  title: "AINE • Modo Pet Tela PC",
  description:
    "Assistente 3D flutuante compacta para sobreposição na tela do computador com movimentação autônoma.",
};

export default function DesktopOverlayPage() {
  return <DesktopOverlayClient />;
}
