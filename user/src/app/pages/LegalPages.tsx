import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { publicSettingsAPI } from '../services/api';

/**
 * Terms of Service, Privacy Policy and Contact. Every statement here
 * describes what this app actually does today (cash on delivery only, per-brand
 * return windows, hashed passwords, email-only notifications ...) — nothing
 * promises a feature that doesn't exist. The support address is the one the
 * admin sets in Marketplace Settings; until it's set, no address is shown.
 */

const LAST_UPDATED = '26 September 2026';

const useSupportEmail = () => {
  const [email, setEmail] = useState('');
  useEffect(() => {
    publicSettingsAPI
      .get()
      .then((res: any) => setEmail(res.data?.data?.supportEmail || ''))
      .catch(() => {});
  }, []);
  return email;
};

const Page = ({ title, updated = true, children }: { title: string; updated?: boolean; children: ReactNode }) => (
  <div className="min-h-screen bg-[var(--background)]">
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:py-14">
      <h1 className="font-display text-4xl tracking-tight text-[var(--foreground)]">{title}</h1>
      {updated && <p className="mt-2 text-sm text-[var(--muted-foreground)]">Last updated {LAST_UPDATED}</p>}
      <div className="mt-8 space-y-8 text-[15px] leading-relaxed text-[var(--foreground)]/85">{children}</div>
    </div>
  </div>
);

const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="mb-2 text-lg font-semibold text-[var(--foreground)]">{title}</h2>
    <div className="space-y-3">{children}</div>
  </section>
);

const ContactLine = ({ email }: { email: string }) =>
  email ? (
    <>
      You can reach us at{' '}
      <a href={`mailto:${email}`} className="font-semibold text-[var(--accent)] underline-offset-2 hover:underline">{email}</a>.
    </>
  ) : (
    <>
      For anything about an order, open it under <Link to="/orders" className="font-semibold text-[var(--accent)] hover:underline">Orders</Link> and
      use <Link to="/complaints" className="font-semibold text-[var(--accent)] hover:underline">Help</Link>.
    </>
  );

export const TermsPage = () => {
  const email = useSupportEmail();
  return (
    <Page title="Terms of Service">
      <Section title="1. Who we are">
        <p>
          KANSUMER is a marketplace that lets you buy from independent brands. Each product is sold by the brand that
          lists it; when you place an order, your purchase is with that brand, and KANSUMER operates the marketplace,
          checkout and support around it.
        </p>
      </Section>

      <Section title="2. Your account">
        <p>
          Give us accurate details when you sign up and keep your password private — you are responsible for what
          happens under your account. If you change your password, you are signed out on your other devices.
        </p>
      </Section>

      <Section title="3. Orders and payment">
        <p>
          Prices are shown in Indian rupees. At the moment the only payment method is <strong>cash on delivery</strong>: you
          pay when your order arrives, and nothing is charged when you place it. An order may be cancelled by us or the
          brand if an item turns out to be unavailable.
        </p>
        <p>If your basket has items from more than one brand, each brand ships its own items separately.</p>
      </Section>

      <Section title="4. Delivery">
        <p>
          Brands dispatch your items and courier progress appears on your order page when it is available. Any shipping
          fee is shown at checkout before you confirm.
        </p>
      </Section>

      <Section title="5. Cancelling an order">
        <p>
          You can cancel from your order page for as long as the items have not shipped. Once an item has shipped it can
          no longer be cancelled, but it may be eligible to return.
        </p>
      </Section>

      <Section title="6. Returns and refunds">
        <p>
          You can request a return from your order page within the return window after delivery. Each brand sets its own
          window — it is shown on the product page (the default is 7 days). The brand reviews your request, and a
          refund is approved once the returned item has been received and inspected. The return page shows where your
          request stands at every step.
        </p>
      </Section>

      <Section title="7. Problems with an order">
        <p>If something is wrong with an order, raise it under Help. The brand and our team can see and reply on the same thread.</p>
      </Section>

      <Section title="8. Reviews">
        <p>
          You can review a product once you have received it. Reviews are checked before they appear publicly, and we may
          remove ones that are abusive or unrelated to the product.
        </p>
      </Section>

      <Section title="9. Using the service">
        <p>
          Do not misuse KANSUMER: no fraud, no attempts to break or overload it, no abusive messages to brands or staff. We
          may suspend accounts that do.
        </p>
      </Section>

      <Section title="10. Changes">
        <p>We may update these terms as the service changes. The date at the top shows when they were last updated.</p>
      </Section>

      <Section title="Questions">
        <p>
          <ContactLine email={email} /> See also our <Link to="/privacy" className="font-semibold text-[var(--accent)] hover:underline">Privacy Policy</Link>.
        </p>
      </Section>
    </Page>
  );
};

export const PrivacyPage = () => {
  const email = useSupportEmail();
  return (
    <Page title="Privacy Policy">
      <Section title="What we collect">
        <p>
          <strong>Your account:</strong> name, email address, phone number and your password (stored only in scrambled,
          hashed form — we cannot read it).
        </p>
        <p>
          <strong>Your activity:</strong> saved delivery addresses, your basket, wishlist, orders, returns, complaints and
          the messages you send in them, and reviews you write.
        </p>
        <p>
          <strong>On your device:</strong> to keep you signed in, we store a sign-in token in your browser's local storage.
          We do not use advertising or tracking cookies.
        </p>
      </Section>

      <Section title="How we use it">
        <p>
          To run your account, take and deliver your orders, handle returns and complaints, keep records of transactions,
          and keep the service secure. When email is set up on the service we also send you emails such as account
          verification, password reset and order updates.
        </p>
      </Section>

      <Section title="Who can see it">
        <p>
          <strong>The brand fulfilling your order</strong> sees what it needs to ship it: your name, phone number, delivery
          address and the items ordered. <strong>Couriers</strong> receive the delivery details needed to deliver.{' '}
          <strong>Our support and operations staff</strong> can see account and order details to help with orders and
          disputes. We do not sell your personal data.
        </p>
      </Section>

      <Section title="Security">
        <p>
          Passwords are hashed, sign-in sessions expire and are renewed automatically, and changing your password signs
          you out everywhere else. No system is perfectly secure, so please use a password you don't use elsewhere.
        </p>
      </Section>

      <Section title="Your choices">
        <p>
          You can update your name, phone number and addresses any time from your <Link to="/profile" className="font-semibold text-[var(--accent)] hover:underline">Profile</Link>. To
          ask us to correct or delete your data, get in touch — <ContactLine email={email} />
        </p>
      </Section>

      <Section title="Changes">
        <p>We may update this policy; the date at the top shows the latest version.</p>
      </Section>
    </Page>
  );
};

export const ContactPage = () => {
  const email = useSupportEmail();
  return (
    <Page title="Contact" updated={false}>
      <Section title="Help with an order">
        <p>
          The fastest way is from the order itself: open it under <Link to="/orders" className="font-semibold text-[var(--accent)] hover:underline">Orders</Link>{' '}
          and use <strong>Help</strong>. Your request goes to the brand and our team on one thread, with the order
          already attached, and you can follow the replies under{' '}
          <Link to="/complaints" className="font-semibold text-[var(--accent)] hover:underline">Help</Link>.
        </p>
      </Section>
      <Section title="Anything else">
        {email ? (
          <p>
            Email us at{' '}
            <a href={`mailto:${email}`} className="font-semibold text-[var(--accent)] underline-offset-2 hover:underline">{email}</a>.
          </p>
        ) : (
          <p>
            Sign in and use <Link to="/complaints" className="font-semibold text-[var(--accent)] hover:underline">Help</Link> to
            reach us — it is the way we can see your account and orders and reply to you.
          </p>
        )}
      </Section>
      <Section title="Policies">
        <p>
          <Link to="/terms" className="font-semibold text-[var(--accent)] hover:underline">Terms of Service</Link> ·{' '}
          <Link to="/privacy" className="font-semibold text-[var(--accent)] hover:underline">Privacy Policy</Link>
        </p>
      </Section>
    </Page>
  );
};
