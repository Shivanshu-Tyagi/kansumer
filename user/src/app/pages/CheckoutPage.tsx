import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { createOrder } from '../store/ordersSlice';
import { clearCart, fetchCart } from '../store/cartSlice';
import { ordersAPI, authAPI } from '../services/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Checkbox } from '../components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '../components/ui/radio-group';
import { getImageUrl } from '../utils/imageHelper';
import { CreditCard, Wallet, CheckCircle, ShieldCheck, MapPin, Phone, Mail, User, ArrowLeft, ArrowRight, Tag, X, Check, Pencil, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useShippingQuote } from '../hooks/useShippingQuote';
import { usePincodeLookup } from '../hooks/usePincodeLookup';

interface SavedAddress {
  _id: string;
  label?: string;
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  isDefault?: boolean;
}

type CheckoutStep = 'address' | 'payment' | 'review';
const STEPS: { key: CheckoutStep; label: string }[] = [
  { key: 'address', label: 'Address' },
  { key: 'payment', label: 'Payment' },
  { key: 'review', label: 'Review' },
];

export const CheckoutPage = () => {
  const navigate = useNavigate();
  const dispatch = useDispatch<AppDispatch>();
  const { isAuthenticated, user } = useSelector((state: RootState) => state.auth);
  const { items, total } = useSelector((state: RootState) => state.cart);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      dispatch(fetchCart());
    }
  }, [dispatch, isAuthenticated]);

  // Form states with user defaults
  const [shippingInfo, setShippingInfo] = useState({
    fullName: user?.name || '',
    email: user?.email || '',
    phone: '',
    address: '',
    city: '',
    state: '',
    zipCode: '',
    country: 'India',
  });

  const [paymentMethod, setPaymentMethod] = useState('cod');

  // Saved address book — real, persisted addresses (see backend Address
  // book endpoints). 'new' means the manual fields below are the source of
  // truth for this order; any other value is a saved address's _id.
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('new');
  const [saveNewAddress, setSaveNewAddress] = useState(false);
  const [addressesLoaded, setAddressesLoaded] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    authAPI
      .getAddresses()
      .then((res: any) => {
        const list: SavedAddress[] = res.data?.data || [];
        setSavedAddresses(list);
        const preferred = list.find((a) => a.isDefault) || list[0];
        if (preferred) {
          setSelectedAddressId(preferred._id);
          setShippingInfo((prev) => ({
            ...prev,
            address: preferred.street,
            city: preferred.city,
            state: preferred.state,
            zipCode: preferred.zipCode,
            country: preferred.country || 'India',
          }));
        }
      })
      .catch(() => setSavedAddresses([]))
      .finally(() => setAddressesLoaded(true));
  }, [isAuthenticated]);

  const applySavedAddress = (addr: SavedAddress) => {
    pinTyped.current = false;
    setSelectedAddressId(addr._id);
    setShippingInfo((prev) => ({
      ...prev,
      address: addr.street,
      city: addr.city,
      state: addr.state,
      zipCode: addr.zipCode,
      country: addr.country || 'India',
    }));
  };

  const useNewAddress = () => {
    setSelectedAddressId('new');
    setShippingInfo((prev) => ({ ...prev, address: '', city: '', state: '', zipCode: '' }));
  };

  // One key per visit to this page — stable across retries of the same
  // checkout attempt (a network error, a double-click, a resubmit after
  // the tab was backgrounded), so the backend can tell "retry" from "new
  // order" even if this component's state resets in between. A fresh key
  // only appears on the next fresh visit (after success, this page unmounts).
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponLoading, setCouponLoading] = useState(false);

  const [step, setStep] = useState<CheckoutStep>('address');
  const stepIndex = STEPS.findIndex((s) => s.key === step);

  // Must match orderService.createOrder's real pricing exactly (backend
  // services/orderService.js: `cart.totalAmount > 499 ? 0 : 50`, discount
  // applied before shipping, no tax line) — this used to show a ₹1000
  // free-shipping threshold and a fabricated 12% "GST" charge that the
  // backend never actually applied, so the total shown here right before
  // "Confirm Order" didn't match what the order was actually charged.
  const subtotal = total;
  const shipping = useShippingQuote(subtotal, items.length).cost;
  const discount = appliedCoupon?.discount || 0;
  const finalTotal = subtotal - discount + shipping;

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    setCouponLoading(true);
    try {
      const response = await ordersAPI.applyCoupon(couponInput.trim());
      const { discount: discountValue } = response.data.data;
      setAppliedCoupon({ code: couponInput.trim().toUpperCase(), discount: discountValue });
      toast.success(`Coupon applied — you save ₹${discountValue.toLocaleString()}`);
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Invalid coupon code');
      setAppliedCoupon(null);
    } finally {
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setShippingInfo({
      ...shippingInfo,
      [e.target.name]: e.target.value,
    });
  };

  // Fill city/state only when the customer typed a new pincode — a saved address keeps its own wording
  const pinTyped = useRef(false);
  const pin = usePincodeLookup(shippingInfo.zipCode, (info) => {
    if (pinTyped.current) setShippingInfo((prev) => ({ ...prev, city: info.city, state: info.state }));
  });

  const validateForm = () => {
    if (!/^[1-9][0-9]{5}$/.test(shippingInfo.zipCode)) {
      toast.error('Enter a valid 6-digit pincode');
      return false;
    }
    if (pin.blocking) {
      toast.error(pin.status === 'invalid' ? pin.message : 'Checking your pincode, one moment');
      return false;
    }
    const required = ['fullName', 'email', 'phone', 'address', 'city', 'state', 'zipCode'];
    for (const field of required) {
      if (!shippingInfo[field as keyof typeof shippingInfo]) {
        toast.error(`Please fill in your ${field.replace(/([A-Z])/g, ' $1').toLowerCase()}`);
        return false;
      }
    }
    return true;
  };

  const handleContinue = async () => {
    if (step === 'address') {
      if (!validateForm()) return;
      // Saving is best-effort and never blocks checkout — a failed save
      // shouldn't stop someone from placing their order.
      if (selectedAddressId === 'new' && saveNewAddress) {
        try {
          await authAPI.addAddress({
            street: shippingInfo.address,
            city: shippingInfo.city,
            state: shippingInfo.state,
            zipCode: shippingInfo.zipCode,
            country: shippingInfo.country,
          });
        } catch {
          toast.error("Couldn't save this address for later, but your order will still go through");
        }
      }
      setStep('payment');
    } else if (step === 'payment') {
      setStep('review');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBack = () => {
    const prevIndex = Math.max(0, stepIndex - 1);
    setStep(STEPS[prevIndex].key);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();

    if (step !== 'review') {
      handleContinue();
      return;
    }

    if (!validateForm()) return;
    if (items.length === 0) {
      toast.error('Your cart is empty');
      return;
    }

    setLoading(true);
    try {
      const orderData = {
        shippingAddress: {
          name: shippingInfo.fullName,
          phone: shippingInfo.phone,
          street: shippingInfo.address,
          city: shippingInfo.city,
          state: shippingInfo.state,
          zipCode: shippingInfo.zipCode,
          country: shippingInfo.country,
        },
        paymentMethod: paymentMethod, // 'cod' or 'online'
        ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
        idempotencyKey,
      };

      const result = await dispatch(createOrder(orderData)).unwrap();
      
      // Clear cart on success
      dispatch(clearCart());
      
      toast.success('Order placed successfully!');
      navigate(`/order-success/${result._id || result.id}`, { state: { orderNumber: result.orderNumber } });
    } catch (err: any) {
      toast.error(err || 'Failed to place order. Try again.');
    } finally {
      setLoading(false);
    }
  };

  if (!isAuthenticated) {
     return (
      <div className="min-h-screen bg-[var(--secondary)] flex items-center justify-center p-6">
        <div className="bg-white rounded-lg border border-[var(--border)] p-12 text-center max-w-lg shadow-2xl shadow-[var(--accent)]/5">
          <div className="h-24 w-24 bg-[var(--accent-tint)] rounded-full flex items-center justify-center mx-auto mb-8 text-[var(--accent)]">
             <User className="h-10 w-10" />
          </div>
          <h2 className="text-4xl font-bold text-[var(--foreground)] mb-4 tracking-tight">Please log in</h2>
          <p className="text-[var(--muted-foreground)] mb-10 text-lg leading-relaxed">
            Please log in to your account to securely process your order and save your shipping details.
          </p>
          <div className="flex flex-col gap-3">
             <Button onClick={() => navigate('/login')} className="h-16 text-xl font-bold bg-[var(--primary)] hover:bg-[var(--primary-hover)] rounded-lg shadow-xl shadow-[var(--accent)]/20">
                Sign In to Continue
             </Button>
             <button onClick={() => navigate('/products')} className="font-bold text-[var(--muted-foreground)] hover:text-[var(--muted-foreground)] transition-colors">Return to Shop</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--secondary)] pb-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex items-center gap-4 mb-10">
           <button onClick={() => navigate('/cart')} aria-label="Back to cart" className="h-12 w-12 rounded-lg bg-white flex items-center justify-center border border-[var(--border)] shadow-sm hover:shadow-md transition-all">
              <ArrowLeft className="h-6 w-6 text-[var(--muted-foreground)]" />
           </button>
           <h1 className="font-display text-4xl text-[var(--foreground)] tracking-tight">Finalize Order</h1>
        </div>

        {/* Stepper */}
        <div className="flex items-center justify-center gap-2 sm:gap-4 mb-10">
          {STEPS.map((s, i) => {
            const isDone = i < stepIndex;
            const isCurrent = i === stepIndex;
            return (
              <div key={s.key} className="flex items-center gap-2 sm:gap-4">
                <button
                  type="button"
                  onClick={() => isDone && setStep(s.key)}
                  disabled={!isDone}
                  className={`flex items-center gap-2.5 ${isDone ? 'cursor-pointer' : 'cursor-default'}`}
                >
                  <span
                    className={`h-9 w-9 rounded-full flex items-center justify-center font-bold text-sm shrink-0 transition-all ${
                      isCurrent
                        ? 'bg-[var(--primary)] text-white shadow-lg shadow-[var(--accent)]/30'
                        : isDone
                        ? 'bg-[var(--accent-tint)] text-[var(--accent)]'
                        : 'bg-[var(--secondary)] text-[var(--muted-foreground)]'
                    }`}
                  >
                    {isDone ? <Check className="h-4 w-4" /> : i + 1}
                  </span>
                  <span className={`hidden sm:inline text-sm font-bold uppercase tracking-widest ${isCurrent ? 'text-[var(--foreground)]' : isDone ? 'text-[var(--accent)]' : 'text-[var(--muted-foreground)]'}`}>
                    {s.label}
                  </span>
                </button>
                {i < STEPS.length - 1 && <div className={`h-px w-8 sm:w-16 ${isDone ? 'bg-[#8ec9c2]' : 'bg-[var(--border)]'}`} />}
              </div>
            );
          })}
        </div>

        <form onSubmit={handlePlaceOrder}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Checkout Form */}
            <div className="lg:col-span-8 space-y-8">
              {/* Step 1: Shipping Information */}
              {step === 'address' && (
              <div className="bg-white rounded-lg border border-[var(--border)] p-10 shadow-sm">
                <div className="flex items-center gap-4 mb-8">
                   <div className="h-12 w-12 bg-[var(--accent-tint)] rounded-lg flex items-center justify-center text-[var(--accent)]"><MapPin className="h-6 w-6" /></div>
                   <h2 className="text-2xl font-bold text-[var(--foreground)] tracking-tight">Shipping Destination</h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="md:col-span-2 space-y-2">
                    <Label htmlFor="fullName" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Full Delivery Name</Label>
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                      <Input
                        id="fullName"
                        name="fullName"
                        value={shippingInfo.fullName}
                        onChange={handleInputChange}
                        placeholder="John Doe"
                        className="h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all text-lg font-bold"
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
                        value={shippingInfo.email}
                        onChange={handleInputChange}
                        placeholder="john@example.com"
                        className="h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold"
                        required
                        />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Phone Number</Label>
                    <div className="relative">
                         <Phone className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                        <Input
                        id="phone"
                        name="phone"
                        type="tel"
                        value={shippingInfo.phone}
                        onChange={handleInputChange}
                        placeholder="+91 00000 00000"
                        className="h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold"
                        required
                        />
                    </div>
                  </div>
                </div>

                {/* Saved address book — only shown once addresses have
                    actually loaded, so this never flashes an empty state */}
                {addressesLoaded && savedAddresses.length > 0 && selectedAddressId !== 'new' && (
                  <div className="mt-8">
                    <Label className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1 mb-3 block">Deliver to</Label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {savedAddresses.map((addr) => (
                        <button
                          type="button"
                          key={addr._id}
                          onClick={() => applySavedAddress(addr)}
                          className={`text-left rounded-lg border-2 p-5 transition-all ${
                            selectedAddressId === addr._id
                              ? 'border-[var(--foreground)] bg-[var(--accent-tint)]/30'
                              : 'border-[var(--border)] hover:border-[var(--accent)]/30 bg-[var(--secondary)]/30'
                          }`}
                        >
                          <div className="flex items-center gap-2 mb-1.5">
                            <span className="font-bold text-[var(--foreground)]">{addr.label || 'Address'}</span>
                            {addr.isDefault && (
                              <span className="text-[10px] font-mono uppercase tracking-widest text-[var(--accent)] bg-[var(--accent-tint)] px-2 py-0.5 rounded-full">Default</span>
                            )}
                          </div>
                          <p className="text-sm text-[var(--muted-foreground)] leading-relaxed">
                            {addr.street}, {addr.city}, {addr.state} {addr.zipCode}, {addr.country}
                          </p>
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={useNewAddress}
                        className="flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[var(--border)] p-5 text-[var(--muted-foreground)] hover:border-[var(--foreground)]/30 hover:text-[var(--foreground)] transition-all font-semibold"
                      >
                        <Plus className="h-4 w-4" /> Add a new address
                      </button>
                    </div>
                  </div>
                )}

                {/* Manual entry — shown when adding a new address, or when
                    there's no saved address book yet */}
                {(!addressesLoaded || savedAddresses.length === 0 || selectedAddressId === 'new') && (
                  <div className="mt-8">
                    {savedAddresses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => applySavedAddress(savedAddresses.find((a) => a.isDefault) || savedAddresses[0])}
                        className="flex items-center gap-2 text-sm font-bold text-[var(--accent)] hover:text-[var(--primary-hover)] mb-4"
                      >
                        <ArrowLeft className="h-4 w-4" /> Choose a saved address instead
                      </button>
                    )}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div className="md:col-span-2 space-y-2">
                        <Label htmlFor="address" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Complete House/Street Address</Label>
                        <Input
                          id="address"
                          name="address"
                          value={shippingInfo.address}
                          onChange={handleInputChange}
                          placeholder="123 Luxury Villa, Golden Street"
                          className="h-14 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="zipCode" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Pincode</Label>
                        <Input
                          id="zipCode"
                          name="zipCode"
                          value={shippingInfo.zipCode}
                          onChange={(e) => { pinTyped.current = true; handleInputChange({ ...e, target: { ...e.target, name: 'zipCode', value: e.target.value.replace(/\D/g, '').slice(0, 6) } } as any); }}
                          placeholder="400001"
                          className="h-14 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold"
                          required
                          inputMode="numeric"
                          maxLength={6}
                          aria-invalid={pin.status === 'invalid'}
                        />
                        {pin.status === 'checking' && <p className="text-xs text-[var(--muted-foreground)] ml-1">Checking pincode…</p>}
                        {pin.status === 'invalid' && <p role="alert" className="text-xs font-semibold text-red-600 ml-1">{pin.message}</p>}
                        {pin.status === 'valid' && <p className="text-xs text-[var(--muted-foreground)] ml-1">City and state filled in from your pincode</p>}
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="city" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">City</Label>
                        <Input
                          id="city"
                          name="city"
                          value={shippingInfo.city}
                          onChange={handleInputChange}
                          placeholder="Mumbai"
                          className="h-14 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="state" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">State / Province</Label>
                        <Input
                          id="state"
                          name="state"
                          value={shippingInfo.state}
                          onChange={handleInputChange}
                          placeholder="Maharashtra"
                          className="h-14 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="country" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Country</Label>
                        <Input
                          id="country"
                          name="country"
                          value={shippingInfo.country}
                          onChange={handleInputChange}
                          disabled
                          className="h-14 rounded-lg border-[var(--border)] bg-[var(--secondary)] cursor-not-allowed font-bold"
                        />
                      </div>
                    </div>
                    <label className="flex items-center gap-2.5 mt-6 cursor-pointer w-fit">
                      <Checkbox checked={saveNewAddress} onCheckedChange={(v) => setSaveNewAddress(!!v)} />
                      <span className="text-sm font-medium text-[var(--muted-foreground)]">Save this address for next time</span>
                    </label>
                  </div>
                )}
              </div>
              )}

              {/* Step 2: Payment Method */}
              {step === 'payment' && (
              <div className="bg-white rounded-lg border border-[var(--border)] p-10 shadow-sm">
                <button
                  type="button"
                  onClick={handleBack}
                  className="flex items-center gap-2 text-sm font-bold text-[var(--muted-foreground)] hover:text-[var(--foreground)] mb-8"
                >
                  <ArrowLeft className="h-4 w-4" /> Back to address
                </button>
                <div className="flex items-center gap-4 mb-8">
                   <div className="h-12 w-12 bg-green-50 rounded-lg flex items-center justify-center text-green-600"><Wallet className="h-6 w-6" /></div>
                   <h2 className="text-2xl font-bold text-[var(--foreground)] tracking-tight">Payment Method</h2>
                </div>

                <RadioGroup value={paymentMethod} onValueChange={setPaymentMethod}>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className={`relative flex items-center space-x-3 border-2 rounded-lg p-6 cursor-pointer transition-all ${paymentMethod === 'cod' ? 'border-[var(--foreground)] bg-[var(--accent-tint)]/30' : 'border-[var(--border)] hover:border-[var(--accent)]/30 bg-[var(--secondary)]/30'}`}>
                      <RadioGroupItem value="cod" id="cod" className="w-6 h-6 border-2" />
                      <Label htmlFor="cod" className="flex items-center gap-4 cursor-pointer flex-1">
                        <div className="bg-white p-3 rounded-lg shadow-sm"><Wallet className="h-6 w-6 text-[var(--accent)]" /></div>
                        <div>
                          <p className="text-[var(--foreground)] font-bold text-lg">Cash on Delivery</p>
                          <p className="text-sm text-[var(--muted-foreground)] font-medium">Verify & Pay at doorstep</p>
                        </div>
                      </Label>
                    </div>
                    
                    <div className={`relative flex items-center space-x-3 border-2 rounded-lg p-6 cursor-pointer transition-all opacity-60 ${paymentMethod === 'online' ? 'border-[var(--foreground)] bg-[var(--accent-tint)]/30' : 'border-[var(--border)] bg-[var(--secondary)]/30'}`}>
                      <RadioGroupItem value="online" id="online" className="w-6 h-6 border-2" />
                      <Label htmlFor="online" className="flex items-center gap-4 cursor-pointer flex-1">
                        <div className="bg-white p-3 rounded-lg shadow-sm"><CreditCard className="h-6 w-6 text-[var(--primary-hover)]" /></div>
                        <div>
                          <p className="text-[var(--foreground)] font-bold text-lg">Online Payment</p>
                          <p className="text-sm text-[var(--muted-foreground)] tracking-tighter uppercase font-bold">Coming Soon</p>
                        </div>
                      </Label>
                    </div>
                  </div>
                </RadioGroup>
              </div>
              )}

              {/* Step 3: Review */}
              {step === 'review' && (
                <div className="space-y-8">
                  <button
                    type="button"
                    onClick={handleBack}
                    className="flex items-center gap-2 text-sm font-bold text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  >
                    <ArrowLeft className="h-4 w-4" /> Back to payment
                  </button>
                  <div className="bg-white rounded-lg border border-[var(--border)] p-10 shadow-sm">
                    <div className="flex items-center justify-between mb-8">
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 bg-[var(--accent-tint)] rounded-lg flex items-center justify-center text-[var(--accent)]"><MapPin className="h-6 w-6" /></div>
                        <h2 className="text-2xl font-bold text-[var(--foreground)] tracking-tight">Shipping Destination</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStep('address')}
                        className="flex items-center gap-2 text-sm font-bold text-[var(--accent)] hover:text-[var(--primary-hover)]"
                      >
                        <Pencil className="h-4 w-4" /> Edit
                      </button>
                    </div>
                    <p className="text-lg font-bold text-[var(--foreground)]">{shippingInfo.fullName}</p>
                    <p className="text-[var(--muted-foreground)] font-medium mt-1">{shippingInfo.address}, {shippingInfo.city}, {shippingInfo.state} {shippingInfo.zipCode}, {shippingInfo.country}</p>
                    <div className="flex flex-wrap gap-x-6 gap-y-1 mt-3 text-sm text-[var(--muted-foreground)] font-medium">
                      <span className="flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" /> {shippingInfo.phone}</span>
                      <span className="flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" /> {shippingInfo.email}</span>
                    </div>
                  </div>

                  <div className="bg-white rounded-lg border border-[var(--border)] p-10 shadow-sm">
                    <div className="flex items-center justify-between mb-8">
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 bg-green-50 rounded-lg flex items-center justify-center text-green-600"><Wallet className="h-6 w-6" /></div>
                        <h2 className="text-2xl font-bold text-[var(--foreground)] tracking-tight">Payment Method</h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setStep('payment')}
                        className="flex items-center gap-2 text-sm font-bold text-[var(--accent)] hover:text-[var(--primary-hover)]"
                      >
                        <Pencil className="h-4 w-4" /> Edit
                      </button>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="bg-[var(--secondary)] p-3 rounded-lg"><Wallet className="h-6 w-6 text-[var(--accent)]" /></div>
                      <p className="text-lg font-bold text-[var(--foreground)]">{paymentMethod === 'cod' ? 'Cash on Delivery' : 'Online Payment'}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Order Summary Sidebar */}
            <div className="lg:col-span-4">
              <div className="bg-white rounded-lg border border-[var(--border)] p-8 sticky top-24 shadow-sm overflow-hidden">
                <div className="absolute top-0 right-0 h-40 w-40 bg-[var(--foreground)] opacity-[0.03] rounded-full translate-x-1/2 -translate-y-1/2"></div>
                
                <h2 className="text-2xl font-bold text-[var(--foreground)] mb-8 pb-4 border-b border-[var(--secondary)] tracking-tight">Order Snapshot</h2>

                {/* Items Mini List */}
                <div className="space-y-4 mb-8 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
                  {items.map((item) => (
                    <div key={item._id || item.id} className="flex gap-4 items-center">
                      <div className="h-14 w-14 rounded-xl bg-[var(--secondary)] overflow-hidden flex-shrink-0 border border-[var(--border)]">
                         <img src={getImageUrl(item.image || item.productId?.images?.[0])} alt="" className="h-full w-full object-cover" />
                      </div>
                      <div className="flex-1 min-w-0">
                         <p className="text-sm font-bold text-[var(--foreground)] line-clamp-1">{item.name || item.title || item.productId?.title}</p>
                         <p className="text-xs font-bold text-[var(--muted-foreground)]">{item.variantLabel ? `${item.variantLabel} · ` : ''}{item.quantity} × ₹{item.price.toLocaleString()}</p>
                      </div>
                      <span className="font-bold text-[var(--foreground)] text-sm">₹{(item.price * item.quantity).toLocaleString()}</span>
                    </div>
                  ))}
                </div>

                {/* Coupon */}
                <div className="mb-6">
                  {appliedCoupon ? (
                    <div className="flex items-center justify-between bg-green-50 border-2 border-green-200 rounded-lg px-5 py-4">
                      <div className="flex items-center gap-3">
                        <Tag className="h-5 w-5 text-green-600" />
                        <div>
                          <p className="font-bold text-green-700 text-sm">{appliedCoupon.code}</p>
                          <p className="text-xs font-bold text-green-600">You saved ₹{appliedCoupon.discount.toLocaleString()}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleRemoveCoupon}
                        className="h-8 w-8 rounded-full bg-white flex items-center justify-center text-[var(--muted-foreground)] hover:text-red-600 transition-colors"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Input
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        placeholder="Coupon code"
                        className="h-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold"
                      />
                      <Button
                        type="button"
                        onClick={handleApplyCoupon}
                        disabled={couponLoading || !couponInput.trim()}
                        className="h-12 px-6 rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] font-bold shrink-0"
                      >
                        {couponLoading ? '...' : 'Apply'}
                      </Button>
                    </div>
                  )}
                </div>

                <div className="space-y-4 mb-8 bg-[var(--secondary)] p-6 rounded-xl">
                  <div className="flex justify-between text-sm">
                    <span className="text-[var(--muted-foreground)] font-bold uppercase tracking-widest text-[10px]">Items Subtotal</span>
                    <span className="font-bold text-[var(--foreground)]">₹{subtotal.toLocaleString()}</span>
                  </div>
                  {discount > 0 && (
                    <div className="flex justify-between text-sm">
                      <span className="text-green-600 font-bold uppercase tracking-widest text-[10px]">Coupon Discount</span>
                      <span className="font-bold text-green-600">-₹{discount.toLocaleString()}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm">
                    <span className="text-[var(--muted-foreground)] font-bold uppercase tracking-widest text-[10px]">Shipping</span>
                    <span>
                      {shipping === 0 ? (
                        <span className="text-green-600 font-bold">FREE</span>
                      ) : (
                        <span className="font-bold">₹{shipping.toLocaleString()}</span>
                      )}
                    </span>
                  </div>
                  <div className="border-t border-[var(--border)] pt-4 mt-4 flex justify-between items-center">
                    <span className="font-bold text-[var(--foreground)]">Payable Amount</span>
                    <span className="text-2xl font-bold text-[var(--accent)] tracking-tighter">₹{finalTotal.toLocaleString()}</span>
                  </div>
                </div>

                <Button
                  type="submit"
                  className="w-full h-16 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold text-xl shadow-xl shadow-[var(--accent)]/20 active:scale-95 transition-all mb-4"
                  disabled={loading || couponLoading || (step === 'review' && paymentMethod === 'online')}
                >
                  {loading ? (
                    <div className="flex items-center gap-3">
                         <span className="h-5 w-5 border-4 border-white border-t-transparent rounded-full animate-spin"></span>
                         Placing order...
                    </div>
                  ) : step === 'review' ? (
                    <>
                      <CheckCircle className="h-6 w-6 mr-3" />
                      Confirm Order
                    </>
                  ) : (
                    <>
                      Continue
                      <ArrowRight className="h-5 w-5 ml-3" />
                    </>
                  )}
                </Button>
                
                <div className="flex items-center justify-center gap-2 mt-2">
                    <span className="text-xs text-[var(--muted-foreground)]">Cash on delivery — nothing to pay right now</span>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
