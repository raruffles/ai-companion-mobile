import type { Metadata } from "next";
import { PcControllerClient } from "@/components/PcControllerClient";

export const metadata: Metadata = {
  title: "Lyra — Estúdio Dress-Up & Controle PC",
  description:
    "Estúdio PC de troca de roupas 3D, vozes HD naturais, histórico, memória, agenda e sincronização instantânea com o celular.",
};

export default function PcControllerPage() {
  return <PcControllerClient />;
}
