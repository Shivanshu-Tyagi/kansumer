import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { login, clearError } from '../store/authSlice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { ErrorMessage } from '../components/ErrorMessage';
import { ShoppingBag, Mail, Lock, ArrowRight, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

export const LoginPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { loading, error } = useSelector((state: RootState) => state.auth);
  
  const [credentials, setCredentials] = useState({
    email: '',
    password: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    dispatch(clearError());

    try {
      await dispatch(login(credentials)).unwrap();
      toast.success('Welcome back!');
      navigate('/');
    } catch (err: any) {
      if (err?.code === 'EMAIL_NOT_VERIFIED') {
        toast.info('Please verify your email to continue. We sent you a code.');
        navigate(`/verify-email?email=${encodeURIComponent(err.email || credentials.email)}`);
        return;
      }
      toast.error(err?.message || err || 'Login failed. Please check your credentials.');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--secondary)] flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Decorative Elements */}
      <div className="absolute top-0 left-0 w-full h-full -z-10 overflow-hidden">
        <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-[var(--accent-tint)] rounded-full blur-3xl opacity-50 animate-pulse"></div>
        <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-[var(--border)] rounded-full blur-3xl opacity-50 animate-pulse" style={{ animationDelay: '1s' }}></div>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="text-center mb-10">
          <Link to="/" className="inline-flex items-center justify-center bg-[var(--foreground)] text-white p-4 rounded-lg mb-6 shadow-xl shadow-[var(--accent)]/20 hover:scale-105 transition-transform">
            <ShoppingBag className="h-10 w-10 font-bold" />
          </Link>
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-[var(--accent)] mb-2">KANSUMER</p>
          <h2 className="text-4xl font-bold text-[var(--foreground)] tracking-tight">Sign In</h2>
          <p className="mt-3 text-[var(--muted-foreground)] font-medium">Welcome back — pick up where you left off.</p>
        </div>

        <div className="bg-white py-10 px-8 sm:px-10 rounded-lg border border-[var(--border)] shadow-sm">
          {error && <ErrorMessage message={error} onClose={() => dispatch(clearError())} />}

          <form onSubmit={handleSubmit} className="space-y-8">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Email Address</Label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                <Input
                  id="email"
                  name="email"
                  type="email"
                  value={credentials.email}
                  onChange={(e) =>
                    setCredentials({ ...credentials, email: e.target.value })
                  }
                  placeholder="name@example.com"
                  className="h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all text-lg font-bold"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between ml-1">
                <Label htmlFor="password" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)]">Password</Label>
                <Link
                  to={`/forgot-password${credentials.email ? `?email=${encodeURIComponent(credentials.email)}` : ''}`}
                  className="text-xs font-bold text-[var(--accent)] hover:text-[var(--primary-hover)]"
                >
                  Forgot?
                </Link>
              </div>
              <div className="relative">
                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                <Input
                  id="password"
                  name="password"
                  type="password"
                  value={credentials.password}
                  onChange={(e) =>
                    setCredentials({ ...credentials, password: e.target.value })
                  }
                  placeholder="••••••••"
                  className="h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all text-lg font-bold"
                  required
                />
              </div>
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                className="w-full h-16 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold text-xl shadow-xl shadow-[var(--accent)]/20 active:scale-95 transition-all"
                disabled={loading}
              >
                {loading ? (
                    <div className="flex items-center gap-2">
                        <span className="h-5 w-5 border-4 border-white border-t-transparent rounded-full animate-spin"></span>
                        Signing in...
                    </div>
                ) : (
                    <div className="flex items-center justify-center gap-3">
                        Sign In
                        <ArrowRight className="h-6 w-6" />
                    </div>
                )}
              </Button>
            </div>
          </form>

          <div className="mt-10">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[var(--border)]" />
              </div>
              <div className="relative flex justify-center text-sm font-bold uppercase tracking-widest text-[var(--muted-foreground)]">
                <span className="px-4 bg-white">New here?</span>
              </div>
            </div>

            <div className="mt-8">
              <Link to="/signup">
                <button className="w-full h-14 rounded-lg border-2 border-dashed border-[var(--border)] text-[var(--muted-foreground)] font-bold hover:border-[var(--foreground)] hover:text-[var(--accent)] hover:bg-[var(--accent-tint)] transition-all">
                  Create an Account
                </button>
              </Link>
            </div>
          </div>
          
          <div className="mt-10 flex items-center justify-center gap-1.5 text-[var(--muted-foreground)]">
             <ShieldCheck className="h-4 w-4" />
             <span className="text-[10px] font-bold uppercase tracking-widest">Secure sign-in</span>
          </div>
        </div>
      </div>
    </div>
  );
};
