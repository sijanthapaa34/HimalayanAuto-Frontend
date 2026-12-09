"use client";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BrandsTab } from "./brands-tab";
import { ModelsTab } from "./models-tab";
import { VariantsTab } from "./variants-tab";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { useAuth } from "@/lib/store";
import { Library } from "lucide-react";

export function CatalogView() {
  const role = useAuth((state) => state.user?.role);
  if (role !== "ADMIN") {
    return (
      <EmptyState
        icon={Library}
        title="Catalog access restricted"
        description="Only administrators can manage brands, models and variants."
      />
    );
  }
  return (
    <div>
      <PageHeader
        title="Motorcycle Catalog"
        description="Create brands, models and variants (color and price) used in purchase orders."
      />
      <Tabs defaultValue="brands">
        <TabsList>
          <TabsTrigger value="brands">Brands</TabsTrigger>
          <TabsTrigger value="models">Models</TabsTrigger>
          <TabsTrigger value="variants">Variants &amp; Specs</TabsTrigger>
        </TabsList>
        <TabsContent value="brands"><BrandsTab /></TabsContent>
        <TabsContent value="models"><ModelsTab /></TabsContent>
        <TabsContent value="variants"><VariantsTab /></TabsContent>
      </Tabs>
    </div>
  );
}