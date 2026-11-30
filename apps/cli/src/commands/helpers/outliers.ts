export type OutlierBounds = {
  value: number;
  timestamp: string;
  lowerBound: number;
  upperBound: number;
};

type OutlierScreen = {
  printLine(message?: string): void;
};

export type OutlierPrinter<T> = (outliers?: T[]) => void;

const MAX_VISIBLE_OUTLIERS = 10;

export function createOutlierPrinter<T extends OutlierBounds>(
  screen: OutlierScreen,
  formatOutlier: (outlier: T) => string,
  options: { indent?: boolean } = {}
): OutlierPrinter<T> {
  const indentation = options.indent ? '  ' : '';

  return (outliers?: T[]): void => {
    if (!outliers || outliers.length === 0) {
      return;
    }

    const visibleOutliers = outliers.slice(0, MAX_VISIBLE_OUTLIERS);
    const hiddenOutlierCount = outliers.length - visibleOutliers.length;

    screen.printLine(`${indentation}Outliers: ${outliers.length}`);
    for (const outlier of visibleOutliers) {
      screen.printLine(formatOutlier(outlier));
    }
    if (hiddenOutlierCount > 0) {
      screen.printLine(`    ...and ${hiddenOutlierCount} more`);
    }
  };
}
