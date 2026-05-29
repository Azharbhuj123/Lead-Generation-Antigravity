import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import './index.css';
import App from './App.jsx';
import { queryClient } from './lib/queryClient';
import { refreshApiBaseUrls } from './services/api';

window.addEventListener('growth-os-backend-changed', () => {
  refreshApiBaseUrls();
  queryClient.clear();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>
);
