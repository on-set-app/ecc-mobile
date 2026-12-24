/** The field's name for screen readers, then its prefix box: "Mobile number, +20". */
export function spokenName(name: string | undefined, prefix: string | undefined): string | undefined {
  if (!prefix) return name;
  return name ? `${name}, ${prefix}` : prefix;
}
