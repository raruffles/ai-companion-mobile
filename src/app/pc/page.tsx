import type { Metadata } from "next";
import { PcControllerClient } from "@/components/PcControllerClient";

export const metadata: Metadata = {
  title: "AINE — Estúdio 3D & Central PC",
  description:
    "Central PC da AINE: avatares VRM, estilos de cabelo 3D, vozes HD naturais, agenda iCal, integrações opcionais, ponte local do PC e sincronização em tempo real com o celular.",
};

export default function PcControllerPage() {
  return <PcControllerClient />;
}
