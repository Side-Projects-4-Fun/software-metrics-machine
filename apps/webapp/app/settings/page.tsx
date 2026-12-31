import * as React from 'react';
import Link from 'next/link';
import Box from '@mui/material/Box';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

export default function SettingsPage() {
  return (
    <div className="relative min-h-screen py-12 px-4">
      <div className="fixed inset-0 -z-10 bg-gradient-to-br from-blue-50 to-indigo-100" />
      <div className="max-w-3xl mx-auto">
        <Link
          href="/"
          className="inline-flex items-center gap-1 text-gray-600 hover:text-gray-900 font-medium mb-6"
        >
          ← Back to Home
        </Link>
        <Box sx={{ maxWidth: 760 }}>
          <Stack spacing={3}>
            <Box>
              <Typography variant="h4" component="h1" sx={{ fontWeight: 700 }}>
                Settings
              </Typography>
            </Box>

            <Paper elevation={1} sx={{ borderRadius: 1, p: 3 }}>
              <Stack spacing={2}>
                <Typography variant="h6" component="h2">
                  REST API cache
                </Typography>
                <Typography variant="body1" color="text.secondary">
                  The REST API caches GET responses in memory. Set how long a cached response stays
                  valid with <code>rest_cache_ttl_seconds</code> in your project&apos;s{' '}
                  <code>smm_config.json</code>, or with the project-specific environment variable
                  <code> REST_CACHE_TTL_SECONDS</code> (for example{' '}
                  <code>YOUR_ORG_FRONTEND_APP_REST_CACHE_TTL_SECONDS</code>). The default suggested
                  value is 43200 seconds (12 hours). Leave it unset or set it to 0 to disable the
                  cache. The configuration is read when the REST API starts, so restart it after
                  changing the value.
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Cache entries are keyed by the request path and every query filter, and are
                  invalidated when saved filters are updated. The configuration and version
                  endpoints are never cached.
                </Typography>
              </Stack>
            </Paper>
          </Stack>
        </Box>
      </div>
    </div>
  );
}
