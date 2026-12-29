import React, { useEffect, useMemo, useState } from 'react';

function getDefaultSelections(groups) {
  const result = {};
  const walk = (gs) => {
    for (const g of gs || []) {
      const def = g.options.find((o) => o.isDefault) || g.options[0];
      if (def) {
        result[g.id] = def.id;
        if (def.groups?.length) walk(def.groups);
      }
    }
  };
  walk(groups);
  return result;
}

function resolveVariantSelection(groups, selectedMap) {
  const chosenLabels = [];
  let price = 0;
  let hasLeafPrice = false;
  const modIds = new Set();

  const walk = (gs) => {
    for (const g of gs || []) {
      const optId = selectedMap[g.id];
      const opt = g.options.find((o) => o.id === optId) || g.options[0];
      if (!opt) continue;
      for (const mid of opt.modifierGroupIds || []) modIds.add(mid);
      chosenLabels.push(`${g.name}: ${opt.name}`);
      if (opt.groups?.length) {
        walk(opt.groups);
      } else {
        price += opt.price || 0;
        hasLeafPrice = true;
      }
    }
  };

  walk(groups);
  return { chosenLabels, price, hasLeafPrice, modIds: [...modIds] };
}

export default function ProductModal({ item, modifierGroups, onClose, onAddToCart, isClosing = false }) {
  const [selectedVariants, setSelectedVariants] = useState(() => getDefaultSelections(item.groups));
  const [selectedMods, setSelectedMods] = useState({}); // { [mgId]: [optionId, ...] }
  const [expandedModId, setExpandedModId] = useState(null);
  const [note, setNote] = useState('');
  const [qty, setQty] = useState(1);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  const resolved = useMemo(
    () => resolveVariantSelection(item.groups, selectedVariants),
    [item.groups, selectedVariants]
  );

  const activeModIds = useMemo(() => {
    const set = new Set([...(item.modifierGroupIds || []), ...resolved.modIds]);
    return [...set].filter((id) => modifierGroups[id]);
  }, [item.modifierGroupIds, resolved.modIds, modifierGroups]);

  const baseUnitPrice = resolved.hasLeafPrice && resolved.price > 0 ? resolved.price : item.basePrice;

  const modsTotal = useMemo(() => {
    let sum = 0;
    for (const [mgId, optIds] of Object.entries(selectedMods)) {
      const mg = modifierGroups[mgId];
      if (!mg) continue;
      for (const oid of optIds) {
        const found = mg.items.find((x) => x.id === oid);
        if (found) sum += found.price;
      }
    }
    return sum;
  }, [selectedMods, modifierGroups]);

  const totalPrice = (baseUnitPrice + modsTotal) * qty;

  const handleSelectVariant = (groupId, opt) => {
    setSelectedVariants((prev) => {
      const next = { ...prev, [groupId]: opt.id };
      if (opt.groups?.length) {
        const childDefs = getDefaultSelections(opt.groups);
        return { ...next, ...childDefs };
      }
      return next;
    });
  };

  const toggleModifier = (mg, optId) => {
    setSelectedMods((prev) => {
      const current = prev[mg.id] || [];
      if (current.includes(optId)) {
        return { ...prev, [mg.id]: current.filter((x) => x !== optId) };
      }
      if (current.length >= mg.max) {
        return { ...prev, [mg.id]: [...current.slice(1), optId] };
      }
      return { ...prev, [mg.id]: [...current, optId] };
    });
  };

  const renderVariantGroups = (groups, depth = 0) =>
    (groups || []).map((g) => {
      const chosenOpt = g.options.find((o) => o.id === selectedVariants[g.id]) || g.options[0];
      return (
        <div key={g.id} className={depth > 0 ? 'mt-4' : 'mt-5'}>
          <div className="flex items-center justify-between mb-2">
            <h4 className="font-title text-title-md text-light-on-surface">
              Choose {g.name}
            </h4>
            <span className="font-label text-[11px] px-2 py-0.5 rounded-full bg-light-surface-container-high text-light-on-surface-variant">
              Required
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {g.options.map((opt) => {
              const active = chosenOpt?.id === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectVariant(g.id, opt)}
                  className={`flex items-center justify-between px-3.5 py-2.5 rounded-md border text-left transition-all duration-state-change ${
                    active
                      ? 'bg-light-secondary-container border-light-primary text-light-on-surface shadow-sm'
                      : 'bg-light-surface-container-lowest border-light-outline-variant/70 text-light-on-surface-variant hover:bg-light-surface-container-low'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        active ? 'border-light-on-surface' : 'border-light-outline'
                      }`}
                    >
                      {active && <span className="w-2 h-2 rounded-full bg-light-on-surface" />}
                    </span>
                    <span className="font-label text-label-md truncate text-light-on-surface">
                      {opt.name}
                    </span>
                  </span>
                  {opt.price > 0 && (
                    <span className="font-label text-label-md text-light-on-surface tabular-nums ml-2 shrink-0">
                      ₹{opt.price}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {chosenOpt?.groups?.length > 0 && renderVariantGroups(chosenOpt.groups, depth + 1)}
        </div>
      );
    });

  const handleConfirm = () => {
    const selectedAddonList = [];
    for (const [mgId, optIds] of Object.entries(selectedMods)) {
      const mg = modifierGroups[mgId];
      if (!mg) continue;
      for (const oid of optIds) {
        const found = mg.items.find((x) => x.id === oid);
        if (found) {
          selectedAddonList.push({
            id: found.id,
            groupId: mg.id,
            name: found.name,
            price: found.price,
            group: mg.name,
          });
        }
      }
    }

    // Keep only the active variant group IDs along the resolved branch
    const normalizedVariants = {};
    const collectActiveVariants = (groups) => {
      for (const g of groups || []) {
        const opt = g.options.find((o) => o.id === selectedVariants[g.id]) || g.options[0];
        if (!opt) continue;
        normalizedVariants[g.id] = opt.id;
        if (opt.groups?.length) {
          collectActiveVariants(opt.groups);
        }
      }
    };
    collectActiveVariants(item.groups);

    onAddToCart({
      itemId: item.id,
      name: item.name,
      image: item.image,
      isVeg: item.isVeg,
      unitPrice: baseUnitPrice + modsTotal,
      basePrice: baseUnitPrice,
      qty,
      selectedVariants: normalizedVariants,
      variantSummary: resolved.chosenLabels.join(' · '),
      addons: selectedAddonList,
      note: note.trim(),
    });
    onClose();
  };

  const selectedModCount = Object.values(selectedMods).reduce((a, b) => a + b.length, 0);

  return (
    <div
      className={`bakery-overlay fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4 ${isClosing ? 'anim-fade-out' : 'anim-fade-in'}`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={item.name}
        onClick={(e) => e.stopPropagation()}
        className={`bakery-product-modal bakery-dialog relative bg-light-surface w-full sm:max-w-[680px] max-h-[92vh] rounded-t-lg sm:rounded-lg shadow-2xl flex flex-col overflow-hidden ${isClosing ? 'anim-slide-up-out' : 'anim-slide-up'}`}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close modal"
          className="absolute top-3 right-3 z-10 w-9 h-9 rounded-full bg-light-surface-container-lowest/95 shadow-md flex items-center justify-center hover:bg-light-surface-container-high transition-colors"
        >
          <span className="material-symbols-outlined text-[20px]">close</span>
        </button>

        {/* Scrollable Content */}
        <div className="overflow-y-auto flex-1">
          {/* Header Image */}
          <div className="relative h-56 sm:h-64 bg-light-surface-container-low overflow-hidden">
            <img src={item.image || undefined} alt={item.name} className="w-full h-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
            <div className="absolute bottom-3 left-4 right-4 flex items-center gap-2">
              {item.isVeg && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 font-label text-label-sm text-light-on-surface shadow-sm">
                  <span className="veg-mark" />
                  100% Veg
                </span>
              )}
              <span className="px-2.5 py-1 rounded-full bg-light-surface-container-lowest/95 font-label text-label-sm text-light-on-surface shadow-sm">
                {item.primaryCategory}
              </span>
            </div>
          </div>

          {/* Info & Options */}
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <h2 className="font-headline text-headline-md text-light-on-surface">{item.name}</h2>
              <span className="font-headline text-headline-sm text-light-on-surface tabular-nums shrink-0">
                ₹{baseUnitPrice}
              </span>
            </div>

            {item.desc && (
              <p className="font-body text-body-md text-light-on-surface-variant mt-2 leading-relaxed">
                {item.desc}
              </p>
            )}

            {/* Variants */}
            {item.groups?.length > 0 && renderVariantGroups(item.groups)}

            {/* Add-ons / Modifier Groups */}
            {activeModIds.length > 0 && (
              <div className="mt-6 pt-5 border-t border-light-outline-variant/60">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-headline text-headline-sm text-light-on-surface">
                    Party Add-ons &amp; Toppers
                  </h3>
                  <span className="font-label text-label-sm text-light-on-surface-variant">
                    {selectedModCount > 0 ? `${selectedModCount} selected` : 'Optional'}
                  </span>
                </div>

                <div className="flex flex-col gap-2">
                  {activeModIds.map((mgId) => {
                    const mg = modifierGroups[mgId];
                    const selectedForGroup = selectedMods[mgId] || [];
                    const isOpen = expandedModId === mgId;
                    return (
                      <div
                        key={mgId}
                        className="rounded-md border border-light-outline-variant/70 bg-light-surface-container-lowest overflow-hidden"
                      >
                        <button
                          type="button"
                          onClick={() => setExpandedModId(isOpen ? null : mgId)}
                          className="w-full px-4 py-3 flex items-center justify-between hover:bg-light-surface-container-low transition-colors"
                        >
                          <div className="text-left">
                            <span className="font-title text-title-md text-light-on-surface">
                              {mg.name}
                            </span>
                            <span className="ml-2 font-body text-body-sm text-light-on-surface-variant">
                              (up to {mg.max})
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {selectedForGroup.length > 0 && (
                              <span className="px-2 py-0.5 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-[11px] tabular-nums">
                                {selectedForGroup.length} added
                              </span>
                            )}
                            <span className="material-symbols-outlined text-[20px] text-light-on-surface-variant">
                              {isOpen ? 'expand_less' : 'expand_more'}
                            </span>
                          </div>
                        </button>

                        <div className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                          <div className="min-h-0 overflow-hidden">
                          <div className="px-4 pb-3 pt-1 border-t border-light-outline-variant/40 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {mg.items.map((opt) => {
                              const checked = selectedForGroup.includes(opt.id);
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => toggleModifier(mg, opt.id)}
                                  className={`flex items-center justify-between px-3 py-2 rounded-sm text-left text-body-sm transition-colors ${
                                    checked
                                      ? 'bg-light-secondary-container text-light-on-surface font-medium'
                                      : 'hover:bg-light-surface-container-low text-light-on-surface-variant'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`material-symbols-outlined text-[18px] shrink-0 ${
                                        checked ? 'text-light-on-surface' : 'text-light-outline'
                                      }`}
                                    >
                                      {checked ? 'check_box' : 'check_box_outline_blank'}
                                    </span>
                                    <span className="truncate text-light-on-surface">{opt.name}</span>
                                  </span>
                                  <span className="font-label text-label-sm tabular-nums text-light-on-surface ml-2 shrink-0">
                                    +₹{opt.price}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Cake Message */}
            <div className="mt-5">
              <label
                htmlFor="item-note"
                className="block font-title text-title-md text-light-on-surface mb-1.5"
              >
                Message on cake / cooking instruction{' '}
                <span className="font-body text-body-sm text-light-on-surface-variant">(optional)</span>
              </label>
              <input
                id="item-note"
                type="text"
                maxLength={80}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder='e.g. "Happy Birthday Aarav!" or less sweet cream'
                className="w-full rounded-md border border-light-outline-variant bg-light-surface-container-lowest px-3.5 py-2.5 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-secondary focus:ring-light-secondary"
              />
            </div>
          </div>
        </div>

        {/* Sticky Modal Footer */}
        <div className="p-4 sm:px-6 bg-light-surface-container border-t border-light-outline-variant/60 flex items-center justify-between gap-4">
          <div className="inline-flex items-center rounded-full bg-light-surface-container-lowest border border-light-outline-variant/80 shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => setQty((q) => Math.max(1, q - 1))}
              aria-label="Decrease quantity"
              className="px-3.5 py-2 hover:bg-light-surface-container-high font-bold text-lg leading-none"
            >
              −
            </button>
            <span className="px-3 font-headline text-title-md tabular-nums">{qty}</span>
            <button
              type="button"
              onClick={() => setQty((q) => q + 1)}
              aria-label="Increase quantity"
              className="px-3.5 py-2 hover:bg-light-surface-container-high font-bold text-lg leading-none"
            >
              +
            </button>
          </div>

          <button
            type="button"
            onClick={handleConfirm}
            className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-light-primary-container text-light-on-primary-container font-label text-label-lg shadow-sm hover:shadow-md transition-shadow"
          >
            <span>Add to Cart</span>
            <span>·</span>
            <span className="tabular-nums">₹{totalPrice}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
