import { Redirect, useLocalSearchParams } from 'expo-router';

import { withProducerRoute } from '@/src/lib/route-guard';
import { projectEditHref } from '@/src/lib/retired-project-routes';
import { ProjectForm } from '@/src/screens/projects/ProjectForm';

// New project: the same one form as Edit project (ProjectForm), with "Next:
// create role" and "Save as draft". The old details edit, /projects/new?id=,
// now opens Edit project (src/lib/retired-project-routes.ts).
function NewProjectScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  if (typeof id === 'string' && id.length > 0) return <Redirect href={projectEditHref(id) as never} />;
  return <ProjectForm projectId={null} />;
}

export default withProducerRoute(NewProjectScreen);
