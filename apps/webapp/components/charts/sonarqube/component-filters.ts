import type { SonarqubeComponentChartData } from './types';

export function isFileComponent(component: SonarqubeComponentChartData): boolean {
  const componentType = component.type || component.qualifier;
  return !componentType || componentType === 'FIL';
}
