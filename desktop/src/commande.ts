// Une apostrophe ferme puis rouvre la chaîne du shell.
export function montageCommand(path: string) {
  if (!path.startsWith('/') || !path.endsWith('/montage.sh') || /\p{Cc}/u.test(path)) return;
  return `bash '${path.replaceAll("'", "'\\''")}'`;
}
