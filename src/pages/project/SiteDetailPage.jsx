import { useParams } from "react-router-dom";
import ProjectShell from "@/components/ProjectShell";
import SiteDetail from "@/components/SiteDetail";

export default function SiteDetailPage() {
  const { id: projectId, siteId } = useParams();
  return (
    <ProjectShell>
      <SiteDetail projectId={projectId} siteId={siteId} variant="page" />
    </ProjectShell>
  );
}
