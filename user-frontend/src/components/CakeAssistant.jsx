import React, { useEffect, useRef, useState } from 'react';
import './CakeAssistant.css';

const DRAFT_KEY = 'mfc_assistant_draft_v1';
const EMPTY_DETAILS = { occasion: '', size: '', flavour: '', colour: '' };
const COLOURS = [{ name: 'Ivory', hex: '#f4e5c9' }, { name: 'Blush pink', hex: '#eab6c2' }, { name: 'Chocolate', hex: '#704235' }, { name: 'Lavender', hex: '#bba6d5' }, { name: 'Sage green', hex: '#a3b89b' }];
const IDEAS = ['A birthday cake with a personal touch', 'Help me plan a pastel celebration cake', 'Something chocolate for a small gathering'];

function readDraft() {
  try {
    const value = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    return {
      details: Object.fromEntries(Object.keys(EMPTY_DETAILS).map((key) => [key, typeof value?.details?.[key] === 'string' ? value.details[key].slice(0, 80) : ''])),
      messages: Array.isArray(value?.messages) ? value.messages.filter((m) => typeof m.text === 'string' && typeof m.brief === 'string').slice(-10).map((m, index) => ({ id: index, text: m.text.slice(0, 1000), brief: m.brief.slice(0, 400) })) : [],
    };
  } catch { return { details: { ...EMPTY_DETAILS }, messages: [] }; }
}

export function AssistantMark({ className = '' }) {
  return <svg className={className} viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <path d="M34 12H14a8 8 0 0 0-8 8v10a8 8 0 0 0 8 8h3l-1 6 9-6h9a8 8 0 0 0 8-8V20a8 8 0 0 0-8-8Z" fill="currentColor" fillOpacity=".08" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    <path d="M15 24h18v10H15V24Zm0 4c3 4 6-4 9 0s6-4 9 0M20 24v-5m8 5v-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m35 2 1.7 4.3L41 8l-4.3 1.7L35 14l-1.7-4.3L29 8l4.3-1.7L35 2Z" fill="currentColor" />
  </svg>;
}

export function AssistantLauncher({ onOpen, raised = false, disabled = false }) {
  return <button type="button" className={`cake-assistant-launcher ${raised ? 'cake-assistant-launcher-raised' : ''}`} onClick={onOpen} disabled={disabled} aria-label="Open AI cake assistant" title="AI cake assistant">
    <AssistantMark /><span className="cake-assistant-ai" aria-hidden="true">AI</span>
  </button>;
}

export default function CakeAssistant({ onHome }) {
  const [draft, setDraft] = useState(readDraft);
  const [input, setInput] = useState('');
  const [storageUnavailable, setStorageUnavailable] = useState(false);
  const composer = useRef(null);
  const lastMessage = useRef(null);
  const shouldScroll = useRef(false);
  const details = draft.details;
  const brief = Object.entries(details).filter(([, value]) => value.trim()).map(([key, value]) => `${key.charAt(0).toUpperCase() + key.slice(1)}: ${value.trim()}`).join(' · ');

  useEffect(() => {
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); setStorageUnavailable(false); }
    catch { setStorageUnavailable(true); }
  }, [draft]);
  useEffect(() => {
    if (shouldScroll.current) {
      lastMessage.current?.scrollIntoView({ behavior: 'auto', block: 'nearest' });
      shouldScroll.current = false;
    }
  }, [draft.messages]);

  const updateDetail = (key, value) => setDraft((prev) => ({ ...prev, details: { ...prev.details, [key]: value } }));
  const addMessage = (event) => {
    event.preventDefault();
    const text = input.trim();
    if (!text) return;
    shouldScroll.current = true;
    setDraft((prev) => ({ ...prev, messages: [...prev.messages, { id: Date.now(), text, brief }].slice(-10) }));
    setInput('');
    composer.current?.focus();
  };
  const startFresh = () => { setDraft({ details: { ...EMPTY_DETAILS }, messages: [] }); setInput(''); composer.current?.focus(); };

  return <section className="cake-assistant-page" aria-labelledby="cake-assistant-title">
    <div className="cake-assistant-top"><button className="shop-back-link" onClick={onHome}>← Back to the bakery</button><span className="cake-assistant-preview">Demo preview</span></div>
    <div className="cake-assistant-heading"><span className="cake-assistant-emblem"><AssistantMark /></span><div><p className="bakery-eyebrow">YOUR AI CAKE COMPANION</p><h1 id="cake-assistant-title">Let’s dream up<br className="cake-assistant-mobile-break" /> something <em>sweet.</em></h1><p>A colour, a flavour, a little inspiration. Start with whatever’s on your mind.</p></div></div>
    <div className="cake-assistant-layout">
      <aside className="cake-assistant-preferences" aria-labelledby="cake-preferences-title">
        <div className="cake-assistant-panel-title"><span>01</span><div><h2 id="cake-preferences-title">Your cake, your way</h2><p>A few details to shape your idea.</p></div></div>
        <label htmlFor="assistant-occasion">What’s the occasion?<input id="assistant-occasion" maxLength={80} value={details.occasion} onChange={(e) => updateDetail('occasion', e.target.value)} placeholder="Birthday, anniversary, just because…" /></label>
        <div className="cake-assistant-field-row">
          <label htmlFor="assistant-size">Cake size<input id="assistant-size" maxLength={80} list="assistant-size-ideas" value={details.size} onChange={(e) => updateDetail('size', e.target.value)} placeholder="e.g. 1 kg" /><datalist id="assistant-size-ideas"><option value="500 g" /><option value="1 kg" /><option value="1.5 kg" /><option value="2 kg" /></datalist></label>
          <label htmlFor="assistant-flavour">Flavour<input id="assistant-flavour" maxLength={80} list="assistant-flavour-ideas" value={details.flavour} onChange={(e) => updateDetail('flavour', e.target.value)} placeholder="e.g. Chocolate" /><datalist id="assistant-flavour-ideas"><option value="Chocolate" /><option value="Vanilla" /><option value="Butterscotch" /><option value="Red velvet" /></datalist></label>
        </div>
        <fieldset className="cake-assistant-colours"><legend>Pick a colour mood</legend><div>{COLOURS.map((colour) => <button key={colour.name} type="button" style={{ '--swatch': colour.hex }} aria-label={colour.name} aria-pressed={details.colour === colour.name} title={colour.name} onClick={() => updateDetail('colour', colour.name)}>{details.colour === colour.name && <span aria-hidden="true">✓</span>}</button>)}</div></fieldset>
        <label className="cake-assistant-custom-colour" htmlFor="assistant-colour">Colour or theme<input id="assistant-colour" maxLength={80} value={details.colour} onChange={(e) => updateDetail('colour', e.target.value)} placeholder="Or enter your own colour / theme" /></label>
        <div className="cake-assistant-brief"><p className="bakery-eyebrow">YOUR IDEA SO FAR</p>{brief ? <p>{brief}</p> : <p>A blank canvas for your next celebration. Add any details you like.</p>}</div>
        <p className="cake-assistant-draft-note">{storageUnavailable ? 'Your draft is available while this page stays open.' : 'Your draft stays in this browser tab.'}</p>
      </aside>
      <div className="cake-assistant-workspace">
        <div className="cake-assistant-chat-header"><span className="cake-assistant-chat-avatar"><AssistantMark /></span><div><h2>Cake Assistant</h2><p>Live AI replies coming soon</p></div><button type="button" onClick={startFresh}>Start fresh</button></div>
        <div className="cake-assistant-conversation" role="log" aria-label="Cake assistant conversation" aria-live="polite" aria-relevant="additions">
          <div className="cake-assistant-welcome"><span aria-hidden="true">✦</span><h3>Every lovely cake<br />starts with a little idea.</h3><p>Tell me about your celebration, favourite flavours or a design you have in mind.</p><span className="cake-assistant-demo-note">Preview mode: add your ideas here. AI suggestions will be connected later.</span></div>
          {draft.messages.map((message, index) => <div className="cake-assistant-exchange" key={message.id} ref={index === draft.messages.length - 1 ? lastMessage : undefined}><div className="cake-assistant-user-message"><strong>You</strong><p>{message.text}</p>{message.brief && <small>{message.brief}</small>}</div><div className="cake-assistant-demo-message"><AssistantMark /><div><strong>Added to your draft</strong><p>You can keep adding ideas or update the details on the left. This is a demo; live AI replies aren’t connected yet.</p></div></div></div>)}
        </div>
        <div className="cake-assistant-composer-area">
          {draft.messages.length === 0 && <div className="cake-assistant-ideas" aria-label="Ideas to try">{IDEAS.map((idea) => <button type="button" key={idea} onClick={() => { setInput(idea); composer.current?.focus(); }}>{idea}<span aria-hidden="true">↗</span></button>)}</div>}
          <form onSubmit={addMessage} className="cake-assistant-composer"><label className="sr-only" htmlFor="assistant-message">Your cake idea</label><textarea ref={composer} id="assistant-message" rows={2} maxLength={1000} value={input} onChange={(e) => setInput(e.target.value)} placeholder="A pink birthday cake, 1 kg, chocolate flavour…" /><div><span>{input.length}/1000</span><button type="submit" disabled={!input.trim()} aria-label="Send cake idea"><span aria-hidden="true">↑</span></button></div></form>
          <p className="cake-assistant-composer-note">Just exploring? <button type="button" onClick={onHome}>Browse the cake menu →</button></p>
        </div>
      </div>
    </div>
  </section>;
}
