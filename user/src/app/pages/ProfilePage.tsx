import { useState, useEffect, useRef } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useDispatch, useSelector } from 'react-redux';
import { AppDispatch, RootState } from '../store';
import { updateProfile } from '../store/authSlice';
import { authAPI, saveTokens } from '../services/api';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { User, Mail, Phone, MapPin, Save, Shield, BadgeCheck, Edit3, X, Plus, Pencil, Trash2, Star } from 'lucide-react';
import { toast } from 'sonner';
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

const EMPTY_ADDRESS_FORM = { label: '', street: '', city: '', state: '', zipCode: '', country: 'India' };

const AddressBook = () => {
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_ADDRESS_FORM);
  const pinTyped = useRef(false);
  const pin = usePincodeLookup(form.zipCode, (info) => {
    if (pinTyped.current) setForm((f) => ({ ...f, city: info.city, state: info.state }));
  });
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    authAPI
      .getAddresses()
      .then((res: any) => setAddresses(res.data?.data || []))
      .catch(() => toast.error("Couldn't load your addresses"))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const openAdd = () => {
    pinTyped.current = false;
    setEditingId(null);
    setForm(EMPTY_ADDRESS_FORM);
    setShowForm(true);
  };

  const openEdit = (addr: SavedAddress) => {
    pinTyped.current = false;
    setEditingId(addr._id);
    setForm({ label: addr.label || '', street: addr.street, city: addr.city, state: addr.state, zipCode: addr.zipCode, country: addr.country || 'India' });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.street || !form.city || !form.state || !form.zipCode) {
      toast.error('Please fill in all required fields');
      return;
    }
    if (!/^[1-9][0-9]{5}$/.test(form.zipCode) || pin.blocking) {
      toast.error(pin.status === 'invalid' ? pin.message : 'Enter a valid 6-digit pincode');
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await authAPI.updateAddress(editingId, form);
        toast.success('Address updated');
      } else {
        await authAPI.addAddress(form);
        toast.success('Address added');
      }
      setShowForm(false);
      load();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Failed to save address');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Remove this address?')) return;
    try {
      await authAPI.deleteAddress(id);
      toast.success('Address removed');
      load();
    } catch {
      toast.error('Failed to remove address');
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      await authAPI.setDefaultAddress(id);
      load();
    } catch {
      toast.error('Failed to set default address');
    }
  };

  return (
    <div className="bg-white rounded-lg border border-[var(--border)] p-6 sm:p-10 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div className="flex items-center gap-4">
          <div className="h-12 w-12 bg-[var(--accent-tint)] rounded-lg flex items-center justify-center text-[var(--accent)] shrink-0">
            <MapPin className="h-6 w-6" />
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[var(--foreground)] tracking-tight">Addresses</h2>
        </div>
        {!showForm && (
          <Button onClick={openAdd} className="h-11 px-5 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold">
            <Plus className="h-4 w-4 mr-2" /> Add address
          </Button>
        )}
      </div>

      {showForm ? (
        <form onSubmit={handleSave} className="space-y-6 border border-[var(--border)] rounded-lg p-6 bg-[var(--secondary)]/40">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2 md:col-span-2">
              <Label className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)]">Label (optional)</Label>
              <Input value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="Home, Work..." className="h-12 rounded-lg bg-white" />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)]">Street address</Label>
              <Input value={form.street} onChange={(e) => setForm({ ...form, street: e.target.value })} className="h-12 rounded-lg bg-white" required />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)]">Pincode</Label>
              <Input value={form.zipCode} onChange={(e) => { pinTyped.current = true; setForm({ ...form, zipCode: e.target.value.replace(/\D/g, '').slice(0, 6) }); }} inputMode="numeric" maxLength={6} className="h-12 rounded-lg bg-white" required />
              {pin.status === 'checking' && <p className="text-xs text-[var(--muted-foreground)]">Checking pincode…</p>}
              {pin.status === 'invalid' && <p role="alert" className="text-xs font-semibold text-red-600">{pin.message}</p>}
              {pin.status === 'valid' && <p className="text-xs text-[var(--muted-foreground)]">City and state filled in from your pincode</p>}
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)]">City</Label>
              <Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="h-12 rounded-lg bg-white" required />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)]">State</Label>
              <Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} className="h-12 rounded-lg bg-white" required />
            </div>
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)]">Country</Label>
              <Input value={form.country} disabled className="h-12 rounded-lg bg-white opacity-60" />
            </div>
          </div>
          <div className="flex gap-3">
            <Button type="submit" disabled={saving} className="h-12 px-6 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold">
              {saving ? 'Saving...' : editingId ? 'Update address' : 'Save address'}
            </Button>
            <Button type="button" variant="outline" onClick={() => setShowForm(false)} className="h-12 px-6 rounded-lg font-bold">
              Cancel
            </Button>
          </div>
        </form>
      ) : loading ? (
        <p className="text-[var(--muted-foreground)]">Loading addresses...</p>
      ) : addresses.length === 0 ? (
        <div className="text-center py-12 text-[var(--muted-foreground)]">
          <MapPin className="h-10 w-10 mx-auto mb-3 text-[var(--border)]" />
          <p>No saved addresses yet.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => (
            <div key={addr._id} className="rounded-lg border border-[var(--border)] p-5">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[var(--foreground)]">{addr.label || 'Address'}</span>
                  {addr.isDefault && (
                    <span className="text-[10px] font-mono uppercase tracking-widest text-[var(--accent)] bg-[var(--accent-tint)] px-2 py-0.5 rounded-full">Default</span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {!addr.isDefault && (
                    <button onClick={() => handleSetDefault(addr._id)} title="Set as default" className="h-8 w-8 flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--brass)] transition-colors">
                      <Star className="h-4 w-4" />
                    </button>
                  )}
                  <button onClick={() => openEdit(addr)} title="Edit" className="h-8 w-8 flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button onClick={() => handleDelete(addr._id)} title="Remove" className="h-8 w-8 flex items-center justify-center text-[var(--muted-foreground)] hover:text-red-600 transition-colors">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="text-sm text-[var(--muted-foreground)] leading-relaxed">
                {addr.street}, {addr.city}, {addr.state} {addr.zipCode}, {addr.country}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const ChangePassword = () => {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (next.length < 8) return setError('New password must be at least 8 characters');
    if (next !== confirm) return setError('New passwords do not match');
    setSaving(true);
    try {
      const res = await authAPI.changePassword(current, next);
      // This session stays signed in on a fresh token; other devices are signed out
      saveTokens({ token: res.data.data.token, refreshToken: res.data.data.refreshToken });
      toast.success('Password updated. Other devices have been signed out.');
      setOpen(false);
      setCurrent(''); setNext(''); setConfirm('');
    } catch (err: any) {
      setError(err.response?.data?.message || 'Could not update password');
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-xs font-bold uppercase tracking-widest text-[var(--accent)] hover:text-[var(--primary-hover)] relative z-10">
        Change password
      </button>
    );
  }
  const field = 'w-full h-10 rounded-md bg-white/10 border border-white/20 px-3 text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-white/60';
  return (
    <form onSubmit={submit} className="space-y-3 relative z-10">
      <input type="password" autoComplete="current-password" placeholder="Current password" value={current} onChange={(e) => setCurrent(e.target.value)} className={field} required />
      <input type="password" autoComplete="new-password" placeholder="New password (min 8)" value={next} onChange={(e) => setNext(e.target.value)} className={field} required />
      <input type="password" autoComplete="new-password" placeholder="Confirm new password" value={confirm} onChange={(e) => setConfirm(e.target.value)} className={field} required />
      {error && <p role="alert" className="text-xs font-semibold text-red-300">{error}</p>}
      <div className="flex gap-3 items-center">
        <Button type="submit" disabled={saving} size="sm">{saving ? 'Saving…' : 'Update password'}</Button>
        <button type="button" onClick={() => { setOpen(false); setError(''); }} className="text-xs font-bold uppercase tracking-widest text-white/60">Cancel</button>
      </div>
      <Link to="/forgot-password" className="block text-[11px] text-white/50 underline">Forgot your current password?</Link>
    </form>
  );
};

export const ProfilePage = () => {
  const dispatch = useDispatch<AppDispatch>();
  const { user, loading } = useSelector((state: RootState) => state.auth);
  const [isEditing, setIsEditing] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') === 'addresses' ? 'addresses' : 'details';
  
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    zipCode: '',
  });

  useEffect(() => {
    if (user) {
      setFormData({
        name: user.name || '',
        email: user.email || '',
        phone: user.phone || '',
        address: user.address || '',
        city: user.city || '',
        state: user.state || '',
        zipCode: user.zipCode || '',
      });
    }
  }, [user]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await dispatch(updateProfile(formData)).unwrap();
      setIsEditing(false);
      toast.success('Profile updated successfully.');
    } catch (err: any) {
      toast.error(err || 'Failed to update profile.');
    }
  };

  return (
    <div className="min-h-screen bg-[var(--secondary)]/50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex flex-col md:flex-row items-end justify-between gap-6 mb-12">
            <div>
                <h1 className="font-display text-5xl text-[var(--foreground)] tracking-tight mb-2">My Profile</h1>
                <p className="text-[var(--muted-foreground)] font-medium text-lg">Manage your account details</p>
            </div>
            {user?.emailVerified && (
              <div className="bg-[var(--primary)] text-white px-6 py-2 rounded-lg flex items-center gap-2 shadow-sm">
                  <BadgeCheck className="h-5 w-5" />
                  <span className="font-bold text-sm uppercase tracking-widest">Verified Email</span>
              </div>
            )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
          {/* Sidebar */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-white rounded-lg border border-[var(--border)] p-6 sm:p-10 shadow-sm relative overflow-hidden group">
              <div className="absolute top-0 left-0 w-full h-2 bg-[var(--foreground)]"></div>
              <div className="text-center relative z-10">
                <div className="relative inline-block mb-6">
                    <div className="w-32 h-32 bg-[var(--secondary)] rounded-lg border-4 border-white shadow-inner flex items-center justify-center mx-auto overflow-hidden group-hover:scale-105 transition-transform">
                        <User className="h-16 w-16 text-[var(--border)]" />
                    </div>
                </div>
                <h2 className="text-2xl font-bold text-[var(--foreground)] mb-1">{user?.name}</h2>
                <div className="flex items-center justify-center gap-2 text-[var(--muted-foreground)] font-bold text-sm">
                    <Mail className="h-4 w-4" />
                    {user?.email}
                </div>
              </div>
              
            </div>

            <div className="bg-[var(--foreground)] rounded-lg p-8 text-white relative overflow-hidden">
                <Shield className="absolute top-[-20px] right-[-20px] h-28 w-28 opacity-10 rotate-12" />
                <h3 className="text-lg font-bold mb-2 relative z-10">Account security</h3>
                <p className="text-[var(--muted-foreground)] text-sm mb-5 leading-relaxed relative z-10">Changing your password signs you out everywhere else.</p>
                <ChangePassword />
            </div>
          </div>

          {/* Profile Form */}
          <div className="lg:col-span-8">
            <Tabs value={activeTab} onValueChange={(v) => setSearchParams(v === 'addresses' ? { tab: 'addresses' } : {})} className="mb-6">
              <TabsList>
                <TabsTrigger value="details">Personal Details</TabsTrigger>
                <TabsTrigger value="addresses">Addresses</TabsTrigger>
              </TabsList>
            </Tabs>

            {activeTab === 'addresses' ? (
              <AddressBook />
            ) : (
            <div className="bg-white rounded-lg border border-[var(--border)] p-6 sm:p-10 md:p-14 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-4 mb-12">
                <div className="flex items-center gap-4">
                   <div className="h-12 w-12 bg-[var(--accent-tint)] rounded-lg flex items-center justify-center text-[var(--accent)] shrink-0">
                      <Edit3 className="h-6 w-6" />
                   </div>
                   <h2 className="text-2xl sm:text-3xl font-bold text-[var(--foreground)] tracking-tight">Personal Details</h2>
                </div>
                {!isEditing ? (
                  <Button
                    onClick={() => setIsEditing(true)}
                    className="h-12 px-6 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold"
                  >
                    Edit Profile
                  </Button>
                ) : (
                  <button onClick={() => setIsEditing(false)} aria-label="Cancel editing" className="p-2 text-[var(--muted-foreground)] hover:text-red-500 transition-colors">
                     <X className="h-8 w-8" />
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-10">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-3">
                    <Label htmlFor="name" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Full Name</Label>
                    <div className="relative">
                      <User className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                      <Input
                        id="name"
                        name="name"
                        value={formData.name}
                        onChange={(e) =>
                          setFormData({ ...formData, name: e.target.value })
                        }
                        disabled={!isEditing}
                        className="h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold text-lg disabled:opacity-50"
                        placeholder="Your Full Name"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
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
                        disabled={true} // Email typically not allowed to change easily
                        className="h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] transition-all font-bold text-lg opacity-50 cursor-not-allowed"
                      />
                    </div>
                  </div>

                  <div className="space-y-3">
                    <Label htmlFor="phone" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Phone Number</Label>
                    <div className="relative">
                      <Phone className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                      <Input
                        id="phone"
                        name="phone"
                        type="tel"
                        value={formData.phone}
                        onChange={(e) =>
                          setFormData({ ...formData, phone: e.target.value })
                        }
                        disabled={!isEditing}
                        className="h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold text-lg disabled:opacity-50"
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <Label htmlFor="zipCode" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">ZIP / Postal Code</Label>
                    <Input
                      id="zipCode"
                      name="zipCode"
                      value={formData.zipCode}
                      onChange={(e) =>
                        setFormData({ ...formData, zipCode: e.target.value })
                      }
                      disabled={!isEditing}
                      className="h-14 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold text-lg disabled:opacity-50"
                    />
                  </div>
                </div>

                <div className="space-y-3">
                    <Label htmlFor="address" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">Address</Label>
                    <div className="relative">
                      <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-[var(--border)]" />
                      <Input
                        id="address"
                        name="address"
                        value={formData.address}
                        onChange={(e) =>
                          setFormData({ ...formData, address: e.target.value })
                        }
                        disabled={!isEditing}
                        className="h-14 pl-12 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold text-lg disabled:opacity-50"
                      />
                    </div>
                  </div>

                <div className="grid grid-cols-2 gap-8">
                  <div className="space-y-3">
                    <Label htmlFor="city" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">City</Label>
                    <Input
                      id="city"
                      name="city"
                      value={formData.city}
                      onChange={(e) =>
                        setFormData({ ...formData, city: e.target.value })
                      }
                      disabled={!isEditing}
                      className="h-14 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold text-lg disabled:opacity-50"
                    />
                  </div>
                  <div className="space-y-3">
                    <Label htmlFor="state" className="text-xs font-bold uppercase tracking-widest text-[var(--muted-foreground)] ml-1">State</Label>
                    <Input
                      id="state"
                      name="state"
                      value={formData.state}
                      onChange={(e) =>
                        setFormData({ ...formData, state: e.target.value })
                      }
                      disabled={!isEditing}
                      className="h-14 rounded-lg border-[var(--border)] bg-[var(--secondary)] focus:bg-white transition-all font-bold text-lg disabled:opacity-50"
                    />
                  </div>
                </div>

                {isEditing && (
                  <div className="flex gap-6 pt-6 animate-in slide-in-from-bottom-4 duration-500">
                    <Button
                      type="submit"
                      className="flex-1 h-16 bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-bold text-xl shadow-sm active:scale-95 transition-all"
                      disabled={loading}
                    >
                      {loading ? 'Saving...' : (
                          <div className="flex items-center justify-center gap-3">
                             Save Changes
                             <Save className="h-6 w-6" />
                          </div>
                      )}
                    </Button>
                  </div>
                )}
              </form>
            </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
