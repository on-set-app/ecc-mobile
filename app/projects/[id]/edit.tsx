import { useLocalSearchParams } from 'expo-router';

import { withProducerRoute } from '@/src/lib/route-guard';
import { ProjectForm } from '@/src/screens/projects/ProjectForm';

// Edit project: the one form for a project's details, dates and location
// (src/screens/projects/ProjectForm.tsx). Opened from the project page's
// "…" menu, the board's menu, the review screen and a draft's next step.
function EditProjectScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProjectForm key={id} projectId={id ?? null} />;
}

export default withProducerRoute(EditProjectScreen);
