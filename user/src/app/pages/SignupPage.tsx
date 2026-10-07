import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { signup, clearError } from '../store/authSlice';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { ErrorMessage } from '../components/ErrorMessage';
import { ShoppingBag, User, Mail, Lock, ShieldCheck, ArrowRight, UserPlus, Fingerprint } from 'lucide-react';
import { toast } from 'sonner';

export const SignupPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { loading, error } = useSelector((state: RootState) => state.auth);
  
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [formError, setFormError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    dispatch(clearError());
    setFormError('');

    // Validation
    if (formData.password !== formData.confirmPassword) {
      setFormError('Passwords do not match');
      toast.error('Passwords do not match');
      return;
    }

    if (formData.password.length < 8) {
      setFormError('Password must be at least 8 characters');
      toast.error('Password too short');
      return;
    }

    try {
      const result = await dispatch(signup({
        name: formData.name,
        email: formData.email,
        password: formData.password
      })).unwrap();

      if (result.requiresVerification) {
        toast.success('Account created! Check your inbox for the verification code.');
        navigate(`/verify-email?email=${encodeURIComponent(result.email)}`);
        return;
      }

      toast.success('Account created successfully!');
      navigate('/');
    } catch (err: any) {
      toast.error(err || 'Registration failed. Try a different email.');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--secondary)] flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      {/* Background Decorative Elements */}
      <div className="absolute top-0 right-0 w-full h-full -z-10 overflow-hidden">
        <div className="absolute top-[20%] left-[-5%] w-[35%] h-[35%] bg-[var(--accent-tint)] rounded-full blur-3xl opacity-30 animate-pulse"></div>
        <div className="absolute top-[-5%] right-[10%] w-[30%] h-[30%] bg-[var(--accent-tint)] rounded-full blur-3xl opacity-40 animate-pulse" style={{ animationDelay: '2s' }}></div>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="text-center mb-8">
          <Link to="/" className="inline-flex items-center justify-center bg-[var(--foreground)] text-white p-4 rounded-lg mb-6 shadow-xl shadow-[var(--accent)]/20 hover:scale-105 transition-transform">
            <UserPlus className="h-10 w-10 font-bold" />
          </Link>
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-[var(--accent)] mb-2">KANSUMER</p>
          <h2 className="text-4xl font-bold text-[var(--foreground)] tracking-tight">Create Account</h2>
          <p className="mt-3 text-[var(--muted-foreground)] font-medium">Join the KANSUMER community of shoppers</p>
        </div>

        <div className="bg-white py-10 px-8 sm:px-10 rounded-lg border border-[var(--border)] shadow-sm relative">
          <div className="absolute top-8 right-8 text-[var(--accent-tint)]"><Fingerprint className="h-12 w-12" /></div>
          
          {(error || formError) && (
            <ErrorMessage
              message={error || formError}
              onClose={() => {
                dispatch(clearError());
                setFormError('');
              }}
            />
          )}

          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="name" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Full Name</Label>
              <div className="relative">
                <User className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                <Input
                  id="name"
                  name="name"
                  type="text"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                  placeholder="Full Name"
                  className="h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="email" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Email Address</Label>
              <div className="relative">
                <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                <Input
                  id="email"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) =>
                    setFormData({ ...formData, email: e.target.value })
                  }
                  placeholder="name@example.com"
                  className="h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
               <div className="space-y-2">
                <Label htmlFor="password" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Password</Label>
                <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--border)]" />
                    <Input
                    id="password"
                    name="password"
                    type="password"
                    value={formData.password}
                    onChange={(e) =>
                        setFormData({ ...formData, password: e.target.value })
                    }
                    placeholder="••••••••"
                    className="h-14 pl-10 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold"
                    required
                    />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Confirm Password</Label>
                <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--border)]" />
                    <Input
                    id="confirmPassword"
                    name="confirmPassword"
                    type="password"
                    value={formData.confirmPassword}
                    onChange={(e) =>
                        setFormData({ ...formData, confirmPassword: e.target.value })
                    }
                    placeholder="••••••••"
                    className="h-14 pl-10 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold"
                    required
                    />
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3 bg-[var(--accent-tint)]/50 p-4 rounded-lg">
              <input
                id="terms"
                name="terms"
                type="checkbox"
                required
                className="h-5 w-5 text-[var(--accent)] focus:ring-[var(--accent)] border-[var(--border)] rounded mt-0.5"
              />
              <label htmlFor="terms" className="text-xs font-bold text-[var(--primary-hover)]/70 leading-relaxed">
                I agree to the{' '}
                <Link to="/terms" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-[var(--accent)]">Terms of Service</Link>{' '}
                and{' '}
                <Link to="/privacy" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-[var(--accent)]">Privacy Policy</Link>.
              </label>
            </div>

            <Button
              type="submit"
              className="w-full h-16 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold text-xl shadow-xl shadow-[var(--accent)]/20 active:scale-95 transition-all"
              disabled={loading}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                    <span className="h-5 w-5 border-4 border-white border-t-transparent rounded-full animate-spin"></span>
                    Initializing Account...
                </div>
              ) : (
                <div className="flex items-center justify-center gap-3">
                    Create Account
                    <ArrowRight className="h-6 w-6" />
                </div>
              )}
            </Button>
          </form>

          <div className="mt-8">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-[var(--border)]" />
              </div>
              <div className="relative flex justify-center text-sm font-bold uppercase tracking-widest text-[var(--muted-foreground)]">
                <span className="px-4 bg-white">Already have an account?</span>
              </div>
            </div>

            <div className="mt-8">
              <Link to="/login" className="block">
                <button className="w-full h-14 rounded-lg border-2 border-[var(--border)] text-[var(--muted-foreground)] font-bold hover:border-[var(--foreground)] hover:text-[var(--accent)] hover:bg-[var(--accent-tint)] transition-all flex items-center justify-center gap-2">
                   Log in
                </button>
              </Link>
            </div>
          </div>
          
          <div className="mt-8 flex items-center justify-center gap-4 py-2 opacity-50">
             <ShieldCheck className="h-4 w-4 text-green-500" />
             <span className="text-[10px] font-bold uppercase tracking-widest text-[var(--muted-foreground)]">Military-Grade Encryption Active</span>
          </div>
        </div>
      </div>
    </div>
  );
};
