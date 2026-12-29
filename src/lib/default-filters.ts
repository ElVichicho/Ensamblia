import type { BuilderFilters } from "@/types/pc-builder";

export const defaultFilters: BuilderFilters = {
  budgetCLP: 1000000, useCase: "gaming", cpuPreference: "any", gpuPreference: "any",
  storageCapacity: "1tb", storageType: "nvme", ramCapacity: "16gb", wifiRequired: false,
  coolingPreference: "air", caseSize: "standard", customInstructions: "", consolidateStores: false,
};
