import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from '@/context/AuthContext';
import IdleGuard from '@/components/IdleGuard';
import AppRouter from '@/routes/AppRouter';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <IdleGuard />
        <AppRouter />
      </AuthProvider>
    </BrowserRouter>
  );
}