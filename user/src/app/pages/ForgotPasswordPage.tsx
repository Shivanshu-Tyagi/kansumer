import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { authAPI } from '../services/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { ErrorMessage } from '../components/ErrorMessage';
import { OtpCodeInput, useResendCountdown, retryAfterFrom } from '../components/OtpCodeInput';
import { KeyRound, Mail, Lock, ArrowRight, RefreshCw, CheckCircle2, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';

type Step = 'email' | 'otp' | 'password' | 'done';

const STEPS: { id: Step; label: string }[] = [
  { id: 'email', label: 'Email' },
  { id: 'otp', label: 'Code' },
  { id: 'password', label: 'New password' },
];

export const ForgotPasswordPage = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState(params.get('email') || '');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { seconds, restart } = useResendCountdown(0);

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  const sendCode = async () => {
    setError('');
    if (!email) {
      setError('Enter your email address');
      return;
    }
    setLoading(true);
    try {
      const res = await authAPI.forgotPassword(email);
      toast.success(res.data?.message || 'If an account exists, a code has been sent');
      restart(60);
      setOtp('');
      setStep('otp');
    } catch (err: any) {
      const status = err.response?.status;
      if (status === 429) {
        // Still on cooldown from a previous request — let them enter the code they already have
        toast.info(err.response?.data?.message);
        restart(retryAfterFrom(err));
        setStep('otp');
      } else {
        setError(err.response?.data?.message || 'Could not send the code. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    if (otp.length !== 6) {
      setError('Enter the 6-digit code from your email');
      return;
    }
    setLoading(true);
    try {
      const res = await authAPI.verifyResetOtp(email, otp);
      setResetToken(res.data.data.resetToken);
      toast.success('Code verified. Choose a new password.');
      setStep('password');
    } catch (err: any) {
      setOtp('');
      setError(err.response?.data?.message || 'Invalid code');
    } finally {
      setLoading(false);
    }
  };

  const submitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await authAPI.resetPassword(resetToken, password, confirmPassword);
      setStep('done');
      toast.success('Password updated!');
    } catch (err: any) {
      const msg = err.response?.data?.message || 'Could not reset the password';
      setError(msg);
      if (err.response?.status === 401) {
        // Reset token expired — start over
        setStep('email');
        setOtp('');
        setResetToken('');
      }
    } finally {
      setLoading(false);
    }
  };

  const inputClass = 'h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all text-lg font-bold';

  return (
    <div className="min-h-screen bg-[var(--secondary)] flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-full -z-10 overflow-hidden">
        <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-amber-100 rounded-full blur-3xl opacity-50 animate-pulse"></div>
        <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-[var(--accent-tint)] rounded-full blur-3xl opacity-50 animate-pulse" style={{ animationDelay: '1s' }}></div>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="text-center mb-10">
          <Link to="/" className="inline-flex items-center justify-center bg-[var(--foreground)] text-white p-4 rounded-lg mb-6 shadow-xl shadow-[var(--accent)]/20 hover:scale-105 transition-transform">
            <KeyRound className="h-10 w-10" />
          </Link>
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-[var(--accent)] mb-2">KANSUMER</p>
          <h2 className="text-4xl font-bold text-[var(--foreground)] tracking-tight">
            {step === 'done' ? 'All set!' : 'Reset password'}
          </h2>
          <p className="mt-3 text-[var(--muted-foreground)] font-medium">
            {step === 'email' && "Enter your email and we'll send you a 6-digit code."}
            {step === 'otp' && (<>Enter the code we sent to <span className="font-bold text-[var(--primary-hover)]">{email}</span>.</>)}
            {step === 'password' && 'Choose a strong new password for your account.'}
            {step === 'done' && 'Your password has been changed. Sign in with your new password.'}
          </p>
        </div>

        <div className="bg-white py-10 px-8 sm:px-10 rounded-lg border border-[var(--border)] shadow-sm">
          {/* Stepper */}
          {step !== 'done' && (
            <ol className="flex items-center justify-between mb-8">
              {STEPS.map((s, i) => {
                const state = i < stepIndex ? 'done' : i === stepIndex ? 'active' : 'todo';
                return (
                  <li key={s.id} className="flex-1 flex items-center">
                    <div className="flex flex-col items-center flex-1">
                      <span
                        className={`h-8 w-8 rounded-full flex items-center justify-center text-sm font-bold ${
                          state === 'done' ? 'bg-emerald-500 text-white' : state === 'active' ? 'bg-[var(--primary)] text-white' : 'bg-[var(--secondary)] text-[var(--muted-foreground)]'
                        }`}
                      >
                        {state === 'done' ? <CheckCircle2 className="h-4 w-4" /> : i + 1}
                      </span>
                      <span className={`mt-1 text-[10px] font-bold uppercase tracking-widest ${state === 'todo' ? 'text-[var(--border)]' : 'text-[var(--muted-foreground)]'}`}>{s.label}</span>
                    </div>
                    {i < STEPS.length - 1 && <div className={`h-0.5 flex-1 -mt-5 ${i < stepIndex ? 'bg-emerald-400' : 'bg-[var(--secondary)]'}`} />}
                  </li>
                );
              })}
            </ol>
          )}

          {error && <div className="mb-6"><ErrorMessage message={error} onClose={() => setError('')} /></div>}

          {step === 'email' && (
            <form onSubmit={(e) => { e.preventDefault(); sendCode(); }} className="space-y-8">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                  <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" className={inputClass} required autoFocus />
                </div>
              </div>
              <Button type="submit" disabled={loading} className="w-full h-16 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold text-xl shadow-xl shadow-[var(--accent)]/20 active:scale-95 transition-all">
                {loading ? 'Sending...' : (<span className="flex items-center gap-3">Send code <ArrowRight className="h-6 w-6" /></span>)}
              </Button>
            </form>
          )}

          {step === 'otp' && (
            <form onSubmit={verifyCode} className="space-y-8">
              <div className="space-y-3">
                <Label className="block text-center text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)]">Reset code</Label>
                <OtpCodeInput value={otp} onChange={setOtp} disabled={loading} />
              </div>
              <Button type="submit" disabled={loading || otp.length !== 6} className="w-full h-16 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold text-xl shadow-xl shadow-[var(--accent)]/20 active:scale-95 transition-all">
                {loading ? 'Checking...' : (<span className="flex items-center gap-3">Verify code <ArrowRight className="h-6 w-6" /></span>)}
              </Button>
              <div className="text-center">
                <button type="button" onClick={sendCode} disabled={loading || seconds > 0} className="inline-flex items-center gap-2 text-sm font-bold text-[var(--accent)] hover:text-[var(--primary-hover)] disabled:text-[var(--muted-foreground)] disabled:cursor-not-allowed">
                  <RefreshCw className="h-4 w-4" /> {seconds > 0 ? `Resend code in ${seconds}s` : 'Resend code'}
                </button>
                <span className="mx-3 text-[var(--border)]">·</span>
                <button type="button" onClick={() => { setStep('email'); setOtp(''); setError(''); }} className="text-sm font-bold text-[var(--muted-foreground)] hover:text-[var(--primary-hover)]">
                  Change email
                </button>
              </div>
            </form>
          )}

          {step === 'password' && (
            <form onSubmit={submitPassword} className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="password" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">New password</Label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                  <Input id="password" type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" className={`${inputClass} pr-12`} autoComplete="new-password" required autoFocus />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-4 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-[var(--muted-foreground)]">
                    {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Confirm password</Label>
                <div className="relative">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                  <Input id="confirmPassword" type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Repeat the new password" className={inputClass} autoComplete="new-password" required />
                </div>
                {confirmPassword && confirmPassword !== password && (
                  <p className="text-xs font-bold text-red-500 ml-1">Passwords do not match</p>
                )}
              </div>
              <Button type="submit" disabled={loading} className="w-full h-16 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold text-xl shadow-xl shadow-[var(--accent)]/20 active:scale-95 transition-all">
                {loading ? 'Saving...' : (<span className="flex items-center gap-3">Set new password <ArrowRight className="h-6 w-6" /></span>)}
              </Button>
            </form>
          )}

          {step === 'done' && (
            <div className="text-center space-y-6">
              <div className="mx-auto h-20 w-20 rounded-full bg-emerald-50 flex items-center justify-center">
                <CheckCircle2 className="h-10 w-10 text-emerald-500" />
              </div>
              <Button onClick={() => navigate('/login')} className="w-full h-16 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold text-xl shadow-xl shadow-[var(--accent)]/20">
                Go to sign in
              </Button>
            </div>
          )}

          {step !== 'done' && (
            <div className="mt-8 pt-6 border-t border-[var(--border)] text-center">
              <Link to="/login" className="text-sm font-bold text-[var(--muted-foreground)] hover:text-[var(--primary-hover)]">Back to sign in</Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
