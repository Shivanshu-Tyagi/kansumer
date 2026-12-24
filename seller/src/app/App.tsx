import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router';
import { store } from './store';
import { router } from './routes';
import { UnderDevelopment } from './components/UnderDevelopment';
import { Toaster } from './components/ui/sonner';

export default function App() {
  // On by default in every build; set VITE_UNDER_DEVELOPMENT=false to show the real app.
  if (import.meta.env.VITE_UNDER_DEVELOPMENT !== 'false') {
    return <UnderDevelopment />;
  }

  return (
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster position="top-right" />
    </Provider>
  );
}
