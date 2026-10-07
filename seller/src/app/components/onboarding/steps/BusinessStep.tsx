import React from 'react';
import { Plus, Trash2, Building2, User, Users, Briefcase, Landmark, Globe2 } from 'lucide-react';
import type { StepProps } from '../StepShell';
import { StepShell, FieldGrid } from '../StepShell';
import { TextField, TextAreaField, SectionTitle } from '../FormField';
import { BUSINESS_TYPES } from '../../../data/onboardingConstants';
import type { BusinessType, Person } from '../../../types/onboarding';
import { PATTERNS, checkFormat, required, compact, type FieldErrors } from '../../../utils/onboardingUtils';
import { Button } from '../../ui/button';
import { cn } from '../../ui/utils';

const TYPE_ICONS: Record<BusinessType, React.ComponentType<{ className?: string }>> = {
  individual: User,
  proprietorship: Briefcase,
  partnership: Users,
  llp: Building2,
  private_limited: Landmark,
  public_limited: Globe2,
};

const COMPANY = ['private_limited', 'public_limited'];
const MULTI = ['partnership', 'llp', ...COMPANY];

const emptyPerson = (designation = ''): Person => ({ name: '', designation, mobile: '', email: '', pan: '', din: '' });

const memberLabel = (type: string) =>
  COMPANY.includes(type) ? 'Directors' : type === 'llp' ? 'Designated Partners' : 'Partners';
const memberSingular = (type: string) =>
  COMPANY.includes(type) ? 'Director' : type === 'llp' ? 'Designated Partner' : 'Partner';

export function BusinessStep({ profile, fieldErrors, saving, onSave, onBack, onNext, locked }: StepProps) {
  const b = profile.business || {};
  const init = () => ({
    type: (b.type || '') as BusinessType | '',
    legalName: b.legalName || '',
    displayName: b.displayName || '',
    description: b.description || '',
    cin: b.cin || '',
    incorporationDate: b.incorporationDate ? String(b.incorporationDate).slice(0, 10) : '',
    authorizedSignatory: { ...emptyPerson('Authorized Signatory'), ...(b.authorizedSignatory || {}) },
    members: (b.members && b.members.length ? b.members : []).map((m) => ({ ...emptyPerson(), ...m })),
  });
  const [form, setForm] = React.useState(init);
  const [errors, setErrors] = React.useState<FieldErrors>({});

  // Re-initialise only when the saved business data actually changes
  const businessKey = JSON.stringify(profile.business || null);
  React.useEffect(() => {
    setForm(init());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [businessKey]);

  const type = form.type;
  const isCompany = COMPANY.includes(type);
  const isMulti = MULTI.includes(type);
  const isLLP = type === 'llp';

  const set = (k: string) => (v: string) => setForm((f) => ({ ...f, [k]: v }));
  const setSig = (k: keyof Person) => (v: string) =>
    setForm((f) => ({ ...f, authorizedSignatory: { ...f.authorizedSignatory, [k]: v } }));
  const setMember = (i: number, k: keyof Person) => (v: string) =>
    setForm((f) => ({ ...f, members: f.members.map((m, idx) => (idx === i ? { ...m, [k]: v } : m)) }));
  const addMember = () => setForm((f) => ({ ...f, members: [...f.members, emptyPerson(memberSingular(type))] }));
  const removeMember = (i: number) => setForm((f) => ({ ...f, members: f.members.filter((_, idx) => idx !== i) }));

  const err = (k: string) => errors[k] || fieldErrors[`business.${k}`];

  const legalLabel =
    type === 'individual'
      ? 'Full Name (as on PAN)'
      : type === 'proprietorship'
        ? 'Firm / Business Name'
        : type === 'partnership'
          ? 'Partnership Firm Name'
          : isLLP
            ? 'LLP Name'
            : 'Company Legal Name';

  const validate = () => {
    const e: FieldErrors = {};
    e.type = required(form.type);
    if (form.type) {
      e.legalName = required(form.legalName);
      e.displayName = required(form.displayName);
      if (isCompany) e.cin = checkFormat(form.cin, PATTERNS.cin, 'Enter a valid 21-character CIN (e.g. U12345MH2020PTC123456)', true);
      if (isLLP) e.cin = checkFormat(form.cin, PATTERNS.llpin, 'Enter a valid LLPIN (e.g. AAB-1234)', true);
      if (isMulti) {
        e['authorizedSignatory.name'] = required(form.authorizedSignatory.name);
        e['authorizedSignatory.mobile'] = checkFormat(form.authorizedSignatory.mobile, PATTERNS.mobile, 'Enter a valid 10-digit mobile', true);
        e['authorizedSignatory.email'] = checkFormat(form.authorizedSignatory.email, PATTERNS.email, 'Enter a valid email');
        e['authorizedSignatory.pan'] = checkFormat(form.authorizedSignatory.pan, PATTERNS.pan, 'Enter a valid PAN');
        const named = form.members.filter((m) => (m.name || '').trim());
        if (named.length === 0) e.members = `Add at least one ${memberSingular(type).toLowerCase()}`;
        form.members.forEach((m, i) => {
          if ((m.name || '').trim() === '') e[`members.${i}.name`] = 'Name is required';
          const mob = checkFormat(m.mobile, PATTERNS.mobile, 'Invalid mobile');
          if (mob) e[`members.${i}.mobile`] = mob;
          const pan = checkFormat(m.pan, PATTERNS.pan, 'Invalid PAN');
          if (pan) e[`members.${i}.pan`] = pan;
          const em = checkFormat(m.email, PATTERNS.email, 'Invalid email');
          if (em) e[`members.${i}.email`] = em;
        });
      }
    }
    Object.keys(e).forEach((k) => !e[k] && delete e[k]);
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const submit = async () => {
    if (!validate()) return;
    const payload: any = {
      type: form.type,
      legalName: form.legalName,
      displayName: form.displayName,
      description: form.description,
    };
    if (isCompany || isLLP) payload.cin = form.cin;
    else payload.cin = '';
    if (isCompany) payload.incorporationDate = form.incorporationDate || null;
    if (isMulti) {
      payload.authorizedSignatory = compact(form.authorizedSignatory);
      payload.members = form.members.filter((m) => (m.name || '').trim()).map((m) => compact(m));
    } else {
      payload.authorizedSignatory = {};
      payload.members = [];
    }
    const ok = await onSave({ business: payload });
    if (ok) onNext();
  };

  return (
    <StepShell step="business" onBack={onBack} onPrimary={locked ? undefined : submit} saving={saving}>
      {/* Business type picker */}
      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">
          Business Type <span className="text-[var(--destructive)]">*</span>
        </p>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {BUSINESS_TYPES.map((t) => {
            const Icon = TYPE_ICONS[t.value];
            const active = form.type === t.value;
            return (
              <button
                key={t.value}
                type="button"
                disabled={locked}
                onClick={() => setForm((f) => ({ ...f, type: t.value }))}
                className={cn(
                  'flex items-start gap-3 rounded-xl border p-3 text-left transition-all',
                  active
                    ? 'border-[var(--info)] bg-[var(--info)]/5 ring-2 ring-[var(--info)]/20'
                    : 'border-border bg-white hover:border-border hover:bg-secondary/50',
                  locked && 'cursor-not-allowed opacity-70',
                )}
                aria-pressed={active}
              >
                <span
                  className={cn(
                    'mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg',
                    active ? 'bg-[var(--info)] text-white' : 'bg-secondary text-muted-foreground',
                  )}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className={cn('block text-sm font-semibold', active ? 'text-[var(--info)]' : 'text-foreground')}>{t.label}</span>
                  <span className="block text-[11px] leading-snug text-muted-foreground">{t.hint}</span>
                </span>
              </button>
            );
          })}
        </div>
        {err('type') && <p className="text-xs text-[var(--destructive)]">{err('type')}</p>}
      </div>

      {form.type && (
        <div className="mt-6 space-y-6">
          <SectionTitle description="Legal name must match your PAN / GST registration. The display name is what customers see.">
            Identity
          </SectionTitle>
          <FieldGrid>
            <TextField id="biz-legal" label={legalLabel} required value={form.legalName} onChange={set('legalName')} error={err('legalName')} disabled={locked} />
            <TextField
              id="biz-display"
              label="Trade / Display Name"
              required
              value={form.displayName}
              onChange={set('displayName')}
              hint="Shown on your storefront and invoices"
              error={err('displayName')}
              disabled={locked}
            />
            {(isCompany || isLLP) && (
              <TextField
                id="biz-cin"
                label={isLLP ? 'LLPIN' : 'CIN (Corporate Identification Number)'}
                required
                uppercase
                value={form.cin}
                onChange={set('cin')}
                placeholder={isLLP ? 'AAB-1234' : 'U12345MH2020PTC123456'}
                maxLength={21}
                error={err('cin')}
                disabled={locked}
              />
            )}
            {isCompany && (
              <TextField
                id="biz-inc-date"
                label="Date of Incorporation"
                type="date"
                value={form.incorporationDate}
                onChange={set('incorporationDate')}
                error={err('incorporationDate')}
                disabled={locked}
              />
            )}
          </FieldGrid>
          <TextAreaField
            id="biz-desc"
            label="About your business"
            value={form.description}
            onChange={set('description')}
            placeholder="What do you sell? Brands, categories, years in business…"
            rows={3}
            maxLength={2000}
            error={err('description')}
          />

          {type === 'proprietorship' && (
            <p className="rounded-lg bg-secondary/50 px-3 py-2 text-xs text-muted-foreground">
              The proprietor is the contact person from step 1 (<span className="font-medium">{profile.contact?.name || '—'}</span>). PAN in the next step should be the proprietor's PAN.
            </p>
          )}

          {isMulti && (
            <>
              <SectionTitle description="The person who signs the seller agreement and operates this account.">
                Authorized Signatory / Person
              </SectionTitle>
              <FieldGrid>
                <TextField id="sig-name" label="Name" required value={form.authorizedSignatory.name || ''} onChange={setSig('name')} error={err('authorizedSignatory.name')} disabled={locked} />
                <TextField id="sig-desig" label="Designation" value={form.authorizedSignatory.designation || ''} onChange={setSig('designation')} placeholder={isCompany ? 'Director / CEO' : 'Managing Partner'} disabled={locked} />
                <TextField id="sig-mobile" label="Mobile" required value={form.authorizedSignatory.mobile || ''} onChange={(v) => setSig('mobile')(v.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" maxLength={10} error={err('authorizedSignatory.mobile')} disabled={locked} />
                <TextField id="sig-email" label="Email" type="email" value={form.authorizedSignatory.email || ''} onChange={setSig('email')} error={err('authorizedSignatory.email')} disabled={locked} />
                <TextField id="sig-pan" label="PAN" uppercase value={form.authorizedSignatory.pan || ''} onChange={setSig('pan')} maxLength={10} placeholder="ABCDE1234F" error={err('authorizedSignatory.pan')} disabled={locked} />
              </FieldGrid>

              <div className="flex items-center justify-between">
                <SectionTitle description={`Add the ${memberLabel(type).toLowerCase()} of the ${isCompany ? 'company' : isLLP ? 'LLP' : 'firm'}.`}>
                  {memberLabel(type)}
                </SectionTitle>
                {!locked && (
                  <Button type="button" size="sm" variant="outline" onClick={addMember}>
                    <Plus className="mr-1 h-4 w-4" /> Add {memberSingular(type)}
                  </Button>
                )}
              </div>
              {err('members') && <p className="-mt-3 text-xs text-[var(--destructive)]">{err('members')}</p>}
              {form.members.length === 0 && (
                <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
                  No {memberLabel(type).toLowerCase()} added yet.
                </div>
              )}
              <div className="space-y-3">
                {form.members.map((m, i) => (
                  <div key={i} className="rounded-xl border border-border bg-secondary/50 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-sm font-medium text-foreground">
                        {memberSingular(type)} {i + 1}
                      </p>
                      {!locked && (
                        <Button type="button" size="sm" variant="ghost" className="h-8 text-[var(--destructive)] hover:bg-[var(--destructive)]/5" onClick={() => removeMember(i)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                    <FieldGrid cols={3}>
                      <TextField id={`m-${i}-name`} label="Name" required value={m.name || ''} onChange={setMember(i, 'name')} error={err(`members.${i}.name`)} disabled={locked} />
                      <TextField id={`m-${i}-desig`} label="Designation" value={m.designation || ''} onChange={setMember(i, 'designation')} placeholder={memberSingular(type)} disabled={locked} />
                      <TextField id={`m-${i}-pan`} label="PAN" uppercase value={m.pan || ''} onChange={setMember(i, 'pan')} maxLength={10} error={err(`members.${i}.pan`)} disabled={locked} />
                      <TextField id={`m-${i}-mobile`} label="Mobile" value={m.mobile || ''} onChange={(v) => setMember(i, 'mobile')(v.replace(/\D/g, '').slice(0, 10))} inputMode="numeric" maxLength={10} error={err(`members.${i}.mobile`)} disabled={locked} />
                      <TextField id={`m-${i}-email`} label="Email" type="email" value={m.email || ''} onChange={setMember(i, 'email')} error={err(`members.${i}.email`)} disabled={locked} />
                      {isCompany && <TextField id={`m-${i}-din`} label="DIN" value={m.din || ''} onChange={setMember(i, 'din')} maxLength={8} hint="Director Identification Number" disabled={locked} />}
                    </FieldGrid>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </StepShell>
  );
}
