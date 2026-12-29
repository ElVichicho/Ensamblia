import { CircuitBoard, Cpu, Fan, Gpu, HardDrive, MemoryStick, PcCase, Plug, type LucideIcon } from "lucide-react";
import type { BuilderFilters, ComponentCategory } from "@/types/pc-builder";

export const parts: { id: ComponentCategory; label: string; icon: LucideIcon }[] = [
  { id: "cpu", label: "Procesador", icon: Cpu },
  { id: "motherboard", label: "Placa madre", icon: CircuitBoard },
  { id: "ram", label: "Memoria RAM", icon: MemoryStick },
  { id: "gpu", label: "Tarjeta de video", icon: Gpu },
  { id: "storage", label: "Almacenamiento", icon: HardDrive },
  { id: "psu", label: "Fuente de poder", icon: Plug },
  { id: "case", label: "Gabinete", icon: PcCase },
  { id: "cooler", label: "Refrigeración", icon: Fan },
];
export const useOptions: { id: BuilderFilters["useCase"]; label: string }[] = [
  { id: "gaming", label: "Videojuegos" }, { id: "creative", label: "Diseño y edición" },
  { id: "dev_data", label: "Desarrollo y datos" }, { id: "home_study", label: "Hogar y estudio" }, { id: "office", label: "Oficina" },
];
