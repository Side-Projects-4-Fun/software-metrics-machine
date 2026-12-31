import { screen } from '@testing-library/react';
import SettingsPage from '@/app/settings/page';
import { renderWithProviders } from './utils/test-providers';

describe('SettingsPage', () => {
  it('explains that the REST API cache TTL is configured in smm_config.json', async () => {
    renderWithProviders(<SettingsPage />);

    expect(await screen.findByText(/rest_cache_ttl_seconds/)).toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });
});
