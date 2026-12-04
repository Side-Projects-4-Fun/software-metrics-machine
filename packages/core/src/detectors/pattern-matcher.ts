export interface PatternDefinition {
  id: string;
  label: string;
  pattern: RegExp;
}

export interface PatternMatch {
  patternId: string;
  label: string;
  captures?: Record<string, string>;
}

export function matchPatterns(text: string, patterns: PatternDefinition[]): PatternMatch[] {
  const matches: PatternMatch[] = [];

  for (const definition of patterns) {
    const match = definition.pattern.exec(text);

    if (!match) {
      continue;
    }

    matches.push({
      patternId: definition.id,
      label: definition.label,
      ...(match.groups ? { captures: { ...match.groups } } : {}),
    });
  }

  return matches;
}
