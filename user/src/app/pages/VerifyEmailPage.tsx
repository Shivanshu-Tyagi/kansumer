import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { verifyEmail, clearError } from '../store/authSlice';
import { authAPI } from '../services/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { ErrorMessage } from '../components/ErrorMessage';
import { OtpCodeInput, useResendCountdown, retryAfterFrom } from '../components/OtpCodeInput';
import { MailCheck, ArrowRight, RefreshCw, Mail } from 'lucide-react';
import { toast } from 'sonner';

export const VerifyEmailPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const [params] = useSearchParams();
  const { loading, error, isAuthenticated } = useSelector((state: RootState) => state.auth);

  const [email, setEmail] = useState(params.get('email') || '');
  const [otp, setOtp] = useState('');
  const [resending, setResending] = useState(false);
  // A code was just sent by signup/login, so start with the cooldown running
  const { seconds, restart } = useResendCountdown(params.get('email') ? 60 : 0);

  useEffect(() => {
    if (isAuthenticated) navigate('/');
  }, [isAuthenticated, navigate]);

  const handleVerify = async (e?: React.FormEvent) => {
    e?.preventDefault();
    dispatch(clearError());
    if (!email) {
      toast.error('Enter the email you signed up with');
      return;
    }
    if (otp.length !== 6) {
      toast.error('Enter the 6-digit code from your email');
      return;
    }
    try {
      await dispatch(verifyEmail({ email, otp })).unwrap();
      toast.success('Email verified — welcome aboard!');
      navigate('/');
    } catch (err: any) {
      if (err?.code === 'ALREADY_VERIFIED') {
        toast.info('This email is already verified. Please sign in.');
        navigate('/login');
        return;
      }
      setOtp('');
      toast.error(err?.message || 'Verification failed');
    }
  };

  const handleResend = async () => {
    if (!email) {
      toast.error('Enter your email first');
      return;
    }
    setResending(true);
    try {
      const res = await authAPI.resendOtp(email);
      toast.success(res.data?.message || 'A new code has been sent');
      restart(60);
      setOtp('');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Could not resend the code');
      restart(retryAfterFrom(err));
    } finally {
      setResending(false);
    }
  };

  // Auto-submit once all six digits are in
  useEffect(() => {
    if (otp.length === 6 && email && !loading) handleVerify();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [otp]);

  return (
    <div className="min-h-screen bg-[var(--secondary)] flex flex-col justify-center py-12 sm:px-6 lg:px-8 relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-full -z-10 overflow-hidden">
        <div className="absolute top-[-10%] right-[-10%] w-[40%] h-[40%] bg-[var(--accent-tint)] rounded-full blur-3xl opacity-50 animate-pulse"></div>
        <div className="absolute bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-emerald-100 rounded-full blur-3xl opacity-50 animate-pulse" style={{ animationDelay: '1s' }}></div>
      </div>

      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="text-center mb-10">
          <Link to="/" className="inline-flex items-center justify-center bg-[var(--foreground)] text-white p-4 rounded-lg mb-6 shadow-xl shadow-[var(--accent)]/20 hover:scale-105 transition-transform">
            <MailCheck className="h-10 w-10" />
          </Link>
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-[var(--accent)] mb-2">KANSUMER</p>
          <h2 className="text-4xl font-bold text-[var(--foreground)] tracking-tight">Verify your email</h2>
          <p className="mt-3 text-[var(--muted-foreground)] font-medium">
            We sent a 6-digit code to{' '}
            <span className="font-bold text-[var(--primary-hover)]">{email || 'your inbox'}</span>. It expires in 10 minutes.
          </p>
        </div>

        <div className="bg-white py-10 px-8 sm:px-10 rounded-lg border border-[var(--border)] shadow-sm">
          {error && <ErrorMessage message={error} onClose={() => dispatch(clearError())} />}

          <form onSubmit={handleVerify} className="space-y-8">
            {!params.get('email') && (
              <div className="space-y-2">
                <Label htmlFor="email" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Email Address</Label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all text-lg font-bold"
                    required
                  />
                </div>
              </div>
            )}

            <div className="space-y-3">
              <Label className="block text-center text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)]">Verification code</Label>
              <OtpCodeInput value={otp} onChange={setOtp} disabled={loading} />
            </div>

            <Button
              type="submit"
              className="w-full h-16 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold text-xl shadow-xl shadow-[var(--accent)]/20 active:scale-95 transition-all"
              disabled={loading || otp.length !== 6}
            >
              {loading ? (
                <div className="flex items-center gap-2">
                  <span className="h-5 w-5 border-4 border-white border-t-transparent rounded-full animate-spin"></span>
                  Verifying...
                </div>
              ) : (
                <div className="flex items-center justify-center gap-3">
                  Verify & Continue
                  <ArrowRight className="h-6 w-6" />
                </div>
              )}
            </Button>
          </form>

          <div className="mt-8 text-center">
            <p className="text-sm text-[var(--muted-foreground)] font-medium">Didn't get the email? Check your spam folder, or</p>
            <button
              type="button"
              onClick={handleResend}
              disabled={resending || seconds > 0}
              className="mt-2 inline-flex items-center gap-2 text-sm font-bold text-[var(--accent)] hover:text-[var(--primary-hover)] disabled:text-[var(--muted-foreground)] disabled:cursor-not-allowed"
            >
              <RefreshCw className={`h-4 w-4 ${resending ? 'animate-spin' : ''}`} />
              {seconds > 0 ? `Resend code in ${seconds}s` : 'Resend code'}
            </button>
          </div>

          <div className="mt-8 pt-6 border-t border-[var(--border)] text-center">
            <Link to="/login" className="text-sm font-bold text-[var(--muted-foreground)] hover:text-[var(--primary-hover)]">
              Back to sign in
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
