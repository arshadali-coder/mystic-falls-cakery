import React, { useState } from 'react';
import AccountModal from './AccountModal';
import { BakeryIcon } from './BakeryBrand';
import './AccountPage.css';

function GoogleMark() {
  return <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="#4285F4" d="M21.6 12.23c0-.71-.06-1.39-.18-2.05H12v3.88h5.38a4.6 4.6 0 0 1-1.99 3.02v2.52h3.23c1.89-1.74 2.98-4.3 2.98-7.37Z"/><path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.4l-3.23-2.52c-.9.6-2.05.97-3.39.97-2.6 0-4.8-1.76-5.59-4.12H3.07v2.59A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.41 13.93A6 6 0 0 1 6.1 12c0-.67.11-1.32.31-1.93V7.48H3.07A10 10 0 0 0 2 12c0 1.61.38 3.14 1.07 4.52l3.34-2.59Z"/><path fill="#EA4335" d="M12 5.95c1.47 0 2.79.5 3.83 1.5l2.87-2.87A9.62 9.62 0 0 0 12 2a10 10 0 0 0-8.93 5.48l3.34 2.59C7.2 7.71 9.4 5.95 12 5.95Z"/></svg>;
}

export default function AccountPage({ user, accessToken, isConfigured, authLoading, authError, onSignIn, onSignOut, onContinue, onHome, returnTo, cartCount, image }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const handleSignIn = async () => {
    if (busy || !isConfigured) return;
    setBusy(true);
    setError('');
    try {
      const result = await onSignIn(returnTo);
      if (result?.error) { setError(result.error.message || 'Unable to sign in. Please try again.'); setBusy(false); }
      else if (!result?.data?.url) setBusy(false);
    } catch (err) { setError(err.message || 'Unable to sign in. Please try again.'); setBusy(false); }
  };

  if (user) return <section className="customer-account-page"><div className="customer-account-intro"><p className="bakery-eyebrow">YOUR LITTLE CORNER OF THE BAKERY</p><h1>Good to see you again.</h1><p>Your celebrations, your orders, all in one place.</p></div><AccountModal pageMode user={user} accessToken={accessToken} isConfigured={isConfigured} authLoading={authLoading} authError={authError} onSignIn={onSignIn} onSignOut={onSignOut} onClose={onHome} /></section>;

  return <section className="customer-login-page" aria-labelledby="login-title">
    <button className="shop-back-link" onClick={onHome}>← Back to the bakery</button>
    <div className="customer-login-layout">
      <div className="customer-login-story">
        <p className="bakery-eyebrow">MYSTIC FALLS CAKERY</p>
        <h2>Life’s sweeter<br />with a little <em>cake.</em></h2>
        <p>Big celebrations. Little cravings.<br />Something special, every time.</p>
        <div className="customer-login-art"><div className="customer-login-orbit" /><img src={image || undefined} alt="A handcrafted cake from Mystic Falls Cakery" /><span className="customer-login-seal">BAKED WITH<br /><strong>love</strong><span aria-hidden="true">✦</span></span></div>
        <div className="customer-login-story-footer"><BakeryIcon name="cake" /><span>100% vegetarian · Made for your moments</span></div>
      </div>
      <div className="customer-login-form">
        <span className="customer-login-icon"><BakeryIcon name="person" /></span>
        <p className="bakery-eyebrow">YOUR NEXT CELEBRATION STARTS HERE</p>
        <h1 id="login-title">Welcome to<br />the sweet side.</h1>
        <p className="customer-login-description">Sign in to see your orders and make checkout a little quicker.</p>
        {cartCount > 0 && <div className="customer-login-cart-note"><BakeryIcon name="bag" /><span>Your {cartCount === 1 ? 'treat is' : `${cartCount} treats are`} waiting.<small>Your cart stays with you when you sign in.</small></span></div>}
        {(error || authError) && <p className="customer-login-alert" role="alert">{error || authError}</p>}
        {authLoading ? <p role="status" className="customer-login-loading">Checking your sign-in session…</p> : <>
          <button className="customer-google-button" onClick={handleSignIn} disabled={busy || !isConfigured}><GoogleMark />{busy ? 'Opening Google…' : 'Continue with Google'}<span aria-hidden="true">↗</span></button>
          <p className="customer-login-password-note">One secure sign-in. No new password to remember.</p>
          {!isConfigured && <p role="status" className="customer-login-alert">Google sign-in is currently unavailable. You can still order as a guest.</p>}
          <div className="customer-login-divider"><span>or</span></div>
          <button className="shop-button shop-button-primary customer-guest-button" onClick={onContinue}>Continue as guest <span aria-hidden="true">→</span></button>
        </>}
        <div className="customer-login-benefits"><span><BakeryIcon name="bag" />Your order history</span><span><BakeryIcon name="clock" />Faster checkout</span></div>
        <p className="customer-login-help">A question about your order? <button onClick={onHome}>Visit the bakery →</button></p>
      </div>
    </div>
  </section>;
}
