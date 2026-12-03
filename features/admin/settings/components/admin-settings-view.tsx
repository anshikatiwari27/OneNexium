"use client"

import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/shared/components/ui/tabs"
import { AdminPage, AdminPageHeader } from "@/features/admin/ui/admin-page"

import type {
  AdminFormTemplateListRow,
  AdminFormTemplateDetail,
} from "@/server/admin/form-templates"
import type { PaginatedResult } from "@/server/admin/types"
import { AdminFormTemplatesTab } from "./admin-form-templates-tab"

type Props = {
  formTemplatesData: PaginatedResult<AdminFormTemplateListRow>
  loadFormTemplateDetail: (id: string) => Promise<AdminFormTemplateDetail | null>
}

export function AdminSettingsView({ formTemplatesData, loadFormTemplateDetail }: Props) {
  return (
    <AdminPage>
      <AdminPageHeader
        eyebrow="Platform"
        title="Settings"
        description="Configure platform-wide settings and form templates."
      />

      <Tabs defaultValue="forms">
        <TabsList>
          <TabsTrigger value="forms">Form Configuration</TabsTrigger>
        </TabsList>

        <TabsContent value="forms">
          <AdminFormTemplatesTab
            data={formTemplatesData}
            loadDetail={loadFormTemplateDetail}
          />
        </TabsContent>
      </Tabs>
    </AdminPage>
  )
}
