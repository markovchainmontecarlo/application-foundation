import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient,QueryClientProvider } from '@tanstack/react-query';
import { ProductFeature } from '@application-foundation/feature/app';
const client=new QueryClient();
createRoot(document.getElementById('root')!).render(<StrictMode><QueryClientProvider client={client}><ProductFeature/></QueryClientProvider></StrictMode>);
