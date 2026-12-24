import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './styles.css';

// Lets the till reopen without a connection; see public/seller-sw.js.
if (
  import.meta.env.PROD &&
  'serviceWorker' in navigator &&
  window.location.pathname.startsWith('/seller')
)
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/seller-sw.js', { scope: '/seller' })
      .catch(() => {});
  });
createRoot(document.getElementById('root')!).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
