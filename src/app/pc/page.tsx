import type { Metadata } from "next";
import { PcControllerClient } from "@/components/PcControllerClient";

export const metadata: Metadata = {
  title: "KORA • Controle PC (Sem Avatar 3D)",
  description:
    "Painel leve no computador para controlar roupas, ações, histórico de conversa, memória, agenda e rastreamento do seu assistente 3D no celular.",
};

export default function PcControllerPage() {
  return <PcControllerClient />;
}
