const fs = require('fs');
const path = require('path');

const DEFAULT_CATALOG_PATH = path.resolve(__dirname, '..', 'catalog.json');
const MAX_LINE_ITEMS = 50;
const MAX_QTY_PER_ITEM = 20;
const MAX_NOTE_LENGTH = 80;

class PricingError extends Error {
  constructor(message, code = 'PRICING_ERROR', status = 400) {
    super(message);
    this.name = 'PricingError';
    this.code = code;
    this.status = status;
  }
}

let cachedCatalog = null;

function loadCatalog(catalogPath = DEFAULT_CATALOG_PATH) {
  if (catalogPath === DEFAULT_CATALOG_PATH && cachedCatalog) {
    return cachedCatalog;
  }
  const raw = fs.readFileSync(catalogPath, 'utf8');
  const parsed = JSON.parse(raw);
  if (catalogPath === DEFAULT_CATALOG_PATH) {
    cachedCatalog = parsed;
  }
  return parsed;
}

function roundCurrency(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function toPaise(inrAmount) {
  return Math.round(roundCurrency(inrAmount) * 100);
}

function isAvailable(entity) {
  return !entity?.state || entity.state === 'available';
}

function normalizeSelectedVariants(rawVariants) {
  if (!rawVariants) return {};
  if (typeof rawVariants !== 'object' || Array.isArray(rawVariants)) {
    throw new PricingError('selectedVariants must be an object mapping groupId to optionId', 'INVALID_VARIANTS');
  }
  return rawVariants;
}

function resolveVariantGroups(groups, selectedVariants, visitedGroupIds, chosenLabels, activeModGroupIds, itemName) {
  let leafPrice = 0;
  let hasLeafPrice = false;

  for (const group of groups || []) {
    visitedGroupIds.add(group.id);
    const requestedOptId = selectedVariants[group.id];
    if (!requestedOptId || typeof requestedOptId !== 'string') {
      throw new PricingError(
        `Missing required option for "${group.name}" on "${itemName}".`,
        'MISSING_VARIANT_SELECTION'
      );
    }

    const opt = (group.options || []).find((o) => o.id === requestedOptId);
    if (!opt) {
      throw new PricingError(
        `Invalid option selected for "${group.name}" on "${itemName}".`,
        'INVALID_VARIANT_OPTION'
      );
    }

    if (!isAvailable(opt)) {
      throw new PricingError(
        `Option "${opt.name}" for "${itemName}" is currently unavailable.`,
        'UNAVAILABLE_VARIANT',
        409
      );
    }

    for (const mgId of opt.modifierGroupIds || []) {
      activeModGroupIds.add(mgId);
    }

    chosenLabels.push(`${group.name}: ${opt.name}`);

    if (Array.isArray(opt.groups) && opt.groups.length > 0) {
      const nested = resolveVariantGroups(
        opt.groups,
        selectedVariants,
        visitedGroupIds,
        chosenLabels,
        activeModGroupIds,
        itemName
      );
      if (nested.hasLeafPrice) {
        leafPrice += nested.leafPrice;
        hasLeafPrice = true;
      }
    } else {
      const optPrice = Number(opt.price);
      if (!Number.isFinite(optPrice) || optPrice < 0) {
        throw new PricingError(
          `Catalog price error for option "${opt.name}" on "${itemName}".`,
          'CATALOG_PRICE_ERROR',
          500
        );
      }
      leafPrice += optPrice;
      hasLeafPrice = true;
    }
  }

  return { leafPrice, hasLeafPrice };
}

function resolveAddons(rawAddons, allowedModGroupIds, modifierGroups, itemName) {
  if (!rawAddons || rawAddons.length === 0) {
    return { addons: [], addonsTotal: 0 };
  }
  if (!Array.isArray(rawAddons)) {
    throw new PricingError(`Add-ons for "${itemName}" must be an array.`, 'INVALID_ADDONS');
  }

  const groupCounts = new Map();
  const itemCounts = new Map();
  const resolved = [];
  let addonsTotal = 0;

  for (const raw of rawAddons) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id.trim()) {
      throw new PricingError(`Invalid add-on entry on "${itemName}".`, 'INVALID_ADDON');
    }

    let matchedGroup = null;
    let matchedItem = null;

    if (typeof raw.groupId === 'string' && raw.groupId.trim()) {
      if (!allowedModGroupIds.has(raw.groupId)) {
        throw new PricingError(
          `Add-on group "${raw.groupId}" is not valid for "${itemName}".`,
          'DISALLOWED_ADDON_GROUP'
        );
      }
      const mg = modifierGroups[raw.groupId];
      if (!mg) {
        throw new PricingError(`Unknown add-on group "${raw.groupId}".`, 'UNKNOWN_ADDON_GROUP');
      }
      const found = (mg.items || []).find((m) => m.id === raw.id);
      if (!found) {
        throw new PricingError(
          `Add-on "${raw.id}" does not belong to "${mg.name}".`,
          'INVALID_ADDON_OPTION'
        );
      }
      matchedGroup = mg;
      matchedItem = found;
    } else {
      // Fallback lookup strictly within this item's allowed modifier groups
      const matches = [];
      for (const mgId of allowedModGroupIds) {
        const mg = modifierGroups[mgId];
        if (!mg) continue;
        const found = (mg.items || []).find((m) => m.id === raw.id);
        if (found) matches.push({ mg, found });
      }
      if (matches.length !== 1) {
        throw new PricingError(
          `Add-on "${raw.id}" is invalid or ambiguous for "${itemName}".`,
          'INVALID_ADDON_OPTION'
        );
      }
      matchedGroup = matches[0].mg;
      matchedItem = matches[0].found;
    }

    if (!isAvailable(matchedItem)) {
      throw new PricingError(
        `Add-on "${matchedItem.name}" is currently unavailable.`,
        'UNAVAILABLE_ADDON',
        409
      );
    }

    const perItemLimit = Number.isInteger(matchedGroup.maxPerItem) ? matchedGroup.maxPerItem : 1;
    const itemKey = `${matchedGroup.id}:${matchedItem.id}`;
    const nextItemCount = (itemCounts.get(itemKey) || 0) + 1;
    if (nextItemCount > perItemLimit) {
      throw new PricingError(
        `Add-on "${matchedItem.name}" exceeds the per-item limit (${perItemLimit}).`,
        'ADDON_LIMIT_EXCEEDED'
      );
    }
    itemCounts.set(itemKey, nextItemCount);

    const nextGroupCount = (groupCounts.get(matchedGroup.id) || 0) + 1;
    const groupMax = Number.isInteger(matchedGroup.max) ? matchedGroup.max : Infinity;
    if (nextGroupCount > groupMax) {
      throw new PricingError(
        `Too many selections in "${matchedGroup.name}" (max ${groupMax}).`,
        'ADDON_GROUP_LIMIT_EXCEEDED'
      );
    }
    groupCounts.set(matchedGroup.id, nextGroupCount);

    const price = Number(matchedItem.price);
    if (!Number.isFinite(price) || price < 0) {
      throw new PricingError(`Catalog price error for add-on "${matchedItem.name}".`, 'CATALOG_PRICE_ERROR', 500);
    }

    addonsTotal += price;
    resolved.push({
      id: matchedItem.id,
      groupId: matchedGroup.id,
      group: matchedGroup.name,
      name: matchedItem.name,
      price: roundCurrency(price),
    });
  }

  for (const mgId of allowedModGroupIds) {
    const mg = modifierGroups[mgId];
    if (!mg) continue;
    const min = Number.isInteger(mg.min) ? mg.min : 0;
    const count = groupCounts.get(mgId) || 0;
    if (count < min) {
      throw new PricingError(
        `Please select at least ${min} option(s) from "${mg.name}" for "${itemName}".`,
        'MISSING_REQUIRED_ADDON'
      );
    }
  }

  return { addons: resolved, addonsTotal: roundCurrency(addonsTotal) };
}

/**
 * Authoritatively validates and prices a cart payload against the server catalog.
 * Ignores any client-supplied prices, names, subtotals, fees, or totals.
 */
function calculateAndValidateOrder(cartItems, catalog, options = {}) {
  const activeCatalog = catalog || loadCatalog();
  const deliveryFeeRate =
    typeof options.deliveryFeeInr === 'number' ? options.deliveryFeeInr : 39;
  const freeDeliveryThreshold =
    typeof options.freeDeliveryThresholdInr === 'number'
      ? options.freeDeliveryThresholdInr
      : 499;
  const minOrderAmount = Number(activeCatalog.outlet?.minOrderAmount ?? 50);

  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    throw new PricingError('Your cart is empty.', 'EMPTY_CART');
  }
  if (cartItems.length > MAX_LINE_ITEMS) {
    throw new PricingError(`Cannot exceed ${MAX_LINE_ITEMS} line items per order.`, 'TOO_MANY_ITEMS');
  }

  const itemIndex = new Map((activeCatalog.items || []).map((item) => [item.id, item]));
  const modifierGroups = activeCatalog.modifierGroups || {};

  const snapshots = [];
  let subtotal = 0;

  for (const entry of cartItems) {
    if (!entry || typeof entry !== 'object' || typeof entry.itemId !== 'string') {
      throw new PricingError('Each cart entry must include a valid itemId.', 'INVALID_CART_ITEM');
    }

    const qty = entry.qty;
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_ITEM) {
      throw new PricingError(
        `Quantity must be a whole number between 1 and ${MAX_QTY_PER_ITEM}.`,
        'INVALID_QUANTITY'
      );
    }

    const item = itemIndex.get(entry.itemId);
    if (!item) {
      throw new PricingError(`Menu item "${entry.itemId}" was not found.`, 'ITEM_NOT_FOUND');
    }

    if (!isAvailable(item)) {
      throw new PricingError(`"${item.name}" is currently unavailable.`, 'ITEM_UNAVAILABLE', 409);
    }

    const hasGroups = Array.isArray(item.groups) && item.groups.length > 0;
    const selectedVariants = normalizeSelectedVariants(entry.selectedVariants);
    const visitedGroupIds = new Set();
    const chosenLabels = [];
    const activeModGroupIds = new Set(item.modifierGroupIds || []);

    let baseUnitPrice = Number(item.basePrice);
    if (!Number.isFinite(baseUnitPrice) || baseUnitPrice < 0) {
      throw new PricingError(`Catalog price error for "${item.name}".`, 'CATALOG_PRICE_ERROR', 500);
    }

    if (hasGroups) {
      const resolved = resolveVariantGroups(
        item.groups,
        selectedVariants,
        visitedGroupIds,
        chosenLabels,
        activeModGroupIds,
        item.name
      );
      if (resolved.hasLeafPrice && resolved.leafPrice > 0) {
        baseUnitPrice = resolved.leafPrice;
      } else if (resolved.hasLeafPrice && resolved.leafPrice === 0) {
        baseUnitPrice = Number(item.basePrice);
      }
    }

    // Reject stray variant group IDs not part of the resolved branch
    for (const key of Object.keys(selectedVariants)) {
      if (!visitedGroupIds.has(key)) {
        throw new PricingError(
          `Invalid variant group "${key}" supplied for "${item.name}".`,
          'INVALID_VARIANT_GROUP'
        );
      }
    }

    // Filter active modifier groups to those that actually exist in the catalog
    const validModGroupIds = new Set([...activeModGroupIds].filter((id) => modifierGroups[id]));
    const { addons, addonsTotal } = resolveAddons(
      entry.addons || [],
      validModGroupIds,
      modifierGroups,
      item.name
    );

    const sanitizedNote = typeof entry.note === 'string'
      ? entry.note.trim().slice(0, MAX_NOTE_LENGTH)
      : '';

    const unitPrice = roundCurrency(baseUnitPrice + addonsTotal);
    const lineTotal = roundCurrency(unitPrice * qty);
    if (unitPrice <= 0 || lineTotal <= 0) {
      throw new PricingError(`Invalid calculated price for "${item.name}".`, 'INVALID_CALCULATED_PRICE', 500);
    }

    const sanitizedSelectedVariants = {};
    for (const gid of visitedGroupIds) {
      sanitizedSelectedVariants[gid] = selectedVariants[gid];
    }

    snapshots.push({
      itemId: item.id,
      name: item.name,
      image: item.image,
      isVeg: Boolean(item.isVeg),
      qty,
      basePrice: roundCurrency(baseUnitPrice),
      unitPrice,
      lineTotal,
      selectedVariants: sanitizedSelectedVariants,
      variantSummary: chosenLabels.join(' · '),
      addons,
      note: sanitizedNote,
    });

    subtotal = roundCurrency(subtotal + lineTotal);
  }

  if (subtotal < minOrderAmount) {
    throw new PricingError(
      `Minimum order amount is ₹${minOrderAmount}. Add ₹${roundCurrency(minOrderAmount - subtotal)} more.`,
      'BELOW_MIN_ORDER'
    );
  }

  const deliveryFee = subtotal >= freeDeliveryThreshold ? 0 : roundCurrency(deliveryFeeRate);
  const total = roundCurrency(subtotal + deliveryFee);

  return {
    items: snapshots,
    currency: 'INR',
    subtotal,
    deliveryFee,
    total,
    subtotalPaise: toPaise(subtotal),
    deliveryFeePaise: toPaise(deliveryFee),
    totalPaise: toPaise(total),
    minOrderAmount,
    freeDeliveryThreshold,
  };
}

module.exports = {
  PricingError,
  loadCatalog,
  calculateAndValidateOrder,
  roundCurrency,
  toPaise,
};
