import { screen } from '@testing-library/react';
import SonarqubeComplexityHotspotsCard from '@/components/charts/sonarqube/SonarqubeComplexityHotspotsCard';
import { SonarqubeComponentBuilder } from '../builders/api-response/sonarqube-component.builder';
import { renderWithProviders } from '../utils/test-providers';

describe('SonarqubeComplexityHotspotsCard', () => {
  it('renders the title, description and severity legend', () => {
    renderWithProviders(
      <SonarqubeComplexityHotspotsCard data={[new SonarqubeComponentBuilder().build()]} />
    );

    expect(screen.getByText('Complexity Hotspots')).toBeInTheDocument();
    expect(
      screen.getByText(/severity bands are heuristics for prioritisation/i)
    ).toBeInTheDocument();
    expect(screen.getByText('Low (<10)')).toBeInTheDocument();
    expect(screen.getByText('Moderate (10–24)')).toBeInTheDocument();
    expect(screen.getByText('High (≥25)')).toBeInTheDocument();
  });

  it('reports the plotted file count when nothing is truncated', () => {
    renderWithProviders(
      <SonarqubeComplexityHotspotsCard
        data={[
          new SonarqubeComponentBuilder()
            .withKey('src/a.ts')
            .withName('a.ts')
            .withComplexity(4)
            .withNcloc(120)
            .build(),
          new SonarqubeComponentBuilder()
            .withKey('src/b.ts')
            .withName('b.ts')
            .withComplexity(18)
            .withNcloc(240)
            .build(),
          new SonarqubeComponentBuilder()
            .withKey('src/c.ts')
            .withName('c.ts')
            .withComplexity(42)
            .withNcloc(360)
            .build(),
        ]}
      />
    );

    expect(screen.getByText('3 files plotted.')).toBeInTheDocument();
  });

  it('caps the plotted bubbles and reports the truncation', () => {
    renderWithProviders(
      <SonarqubeComplexityHotspotsCard
        maxBubbles={2}
        data={[
          new SonarqubeComponentBuilder()
            .withKey('src/a.ts')
            .withName('a.ts')
            .withComplexity(4)
            .withNcloc(120)
            .build(),
          new SonarqubeComponentBuilder()
            .withKey('src/b.ts')
            .withName('b.ts')
            .withComplexity(18)
            .withNcloc(240)
            .build(),
          new SonarqubeComponentBuilder()
            .withKey('src/c.ts')
            .withName('c.ts')
            .withComplexity(42)
            .withNcloc(360)
            .build(),
        ]}
      />
    );

    expect(
      screen.getByText('Showing 2 of 3 files with the highest complexity.')
    ).toBeInTheDocument();
  });

  it('shows the empty state when no component data is available', () => {
    renderWithProviders(<SonarqubeComplexityHotspotsCard data={[]} />);

    expect(screen.getByText('No component data available.')).toBeInTheDocument();
  });

  it('excludes folder rows from the plotted file count', () => {
    renderWithProviders(
      <SonarqubeComplexityHotspotsCard
        data={[
          new SonarqubeComponentBuilder()
            .withKey('src/a.ts')
            .withName('a.ts')
            .withComplexity(12)
            .withNcloc(200)
            .build(),
          new SonarqubeComponentBuilder()
            .withKey('src')
            .withName('src')
            .withType('DIR')
            .withComplexity(90)
            .withNcloc(5000)
            .build(),
        ]}
      />
    );

    expect(screen.getByText('1 files plotted.')).toBeInTheDocument();
  });
});
