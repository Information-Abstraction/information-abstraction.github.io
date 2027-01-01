export function retiredSchemePaths(): string[] {
  const paths = ["en", "graph", "en/graph", "writing", "en/writing", "writing/license", "en/writing/license"];
  const counts = [4, 5, 9, 13];
  for (const prefix of ["", "en/"]) {
    counts.forEach((count, chapter) => {
      for (let index = 1; index <= count; index += 1) {
        paths.push(`${prefix}writing/${chapter + 1}-${index}`);
      }
    });
  }
  return paths;
}
