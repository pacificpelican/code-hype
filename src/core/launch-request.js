export function parseLaunchRequest(search) {
  const params = new URLSearchParams(search);
  const projectPath = params.get('project')?.trim() || '';
  const filePath = params.get('file')?.trim() || '';
  if (!projectPath) return null;
  return { projectPath, filePath };
}

export function projectNameFromPath(path) {
  const normalized = path.replace(/[\\/]+$/, '');
  return normalized.split(/[\\/]/).pop() || '';
}

export function matchesLaunchProject(projectName, projectPath) {
  return projectName.toLocaleLowerCase() === projectNameFromPath(projectPath).toLocaleLowerCase();
}
