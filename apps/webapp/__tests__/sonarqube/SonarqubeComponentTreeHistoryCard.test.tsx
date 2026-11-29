import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SonarqubeComponentTreeHistoryCard from '@/components/charts/sonarqube/SonarqubeComponentTreeHistoryCard';
import { SonarqubeComponentBuilder } from '../builders/api-response/sonarqube-component.builder';
import { SonarqubeComponentTreeHistoryEntryBuilder } from '../builders/api-response/sonarqube-component-history.builder';
import { renderWithProviders } from '../utils/test-providers';

const files = [
  new SonarqubeComponentBuilder().withKey('src/file-1.ts').withName('file-1.ts').build(),
  new SonarqubeComponentBuilder().withKey('src/file-2.ts').withName('file-2.ts').build(),
  new SonarqubeComponentBuilder().withKey('src/file-3.ts').withName('file-3.ts').build(),
  new SonarqubeComponentBuilder().withKey('src/file-4.ts').withName('file-4.ts').build(),
  new SonarqubeComponentBuilder().withKey('src/file-5.ts').withName('file-5.ts').build(),
  new SonarqubeComponentBuilder().withKey('src/file-6.ts').withName('file-6.ts').build(),
  new SonarqubeComponentBuilder().withKey('src/file-7.ts').withName('file-7.ts').build(),
];

const history = [
  new SonarqubeComponentTreeHistoryEntryBuilder()
    .withFetchedAt('2026-01-01T00:00:00.000Z')
    .withData([])
    .build(),
];

describe('SonarqubeComponentTreeHistoryCard', () => {
  it('selects the first five files by default', () => {
    renderWithProviders(<SonarqubeComponentTreeHistoryCard files={files} history={history} />);

    expect(screen.getByRole('checkbox', { name: 'file-1.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-2.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-3.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-4.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-5.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-6.ts' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-7.ts' })).not.toBeChecked();
  });

  it('keeps the selected files when switching to cognitive complexity', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SonarqubeComponentTreeHistoryCard files={files} history={history} />);

    await user.click(screen.getByRole('tab', { name: 'Cognitive complexity' }));

    expect(screen.getByRole('checkbox', { name: 'file-1.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-2.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-3.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-4.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-5.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-6.ts' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-7.ts' })).not.toBeChecked();
  });

  it('filters the checklist with the file search', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SonarqubeComponentTreeHistoryCard files={files} history={history} />);

    await user.type(screen.getByLabelText('Search files'), 'file-7');

    expect(screen.queryByRole('checkbox', { name: 'file-1.ts' })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'file-7.ts' })).toBeInTheDocument();
  });

  it('restores the top five selection after clearing', async () => {
    const user = userEvent.setup();
    renderWithProviders(<SonarqubeComponentTreeHistoryCard files={files} history={history} />);

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getByRole('checkbox', { name: 'file-1.ts' })).not.toBeChecked();

    await user.click(screen.getByRole('button', { name: 'Select top 5' }));

    expect(screen.getByRole('checkbox', { name: 'file-1.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-2.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-3.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-4.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-5.ts' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-6.ts' })).not.toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'file-7.ts' })).not.toBeChecked();
  });

  it('reports how many files are visible', () => {
    renderWithProviders(<SonarqubeComponentTreeHistoryCard files={files} history={history} />);

    expect(screen.getByText('Showing 5 of 7 files.')).toBeInTheDocument();
  });
});
