import { Provider } from 'react-redux';
import { RouterProvider } from 'react-router';
import { Toaster } from './components/ui/sonner';
import { store } from './store/store';
import { router } from './routes';
import { UnderDevelopment } from './components/UnderDevelopment';

export default function App() {
  // On by default in every build; set VITE_UNDER_DEVELOPMENT=false to show the real app.
  if (import.meta.env.VITE_UNDER_DEVELOPMENT !== 'false') {
    return <UnderDevelopment />;
  }

  return (
    <Provider store={store}>
      <RouterProvider router={router} />
      <Toaster position="bottom-right" />
    </Provider>
  );
}
