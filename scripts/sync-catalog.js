#!/usr/bin/env node
/**
 * Syncs the authoritative storefront catalog (user-frontend/src/data/storeData.json)
 * to the backend catalog copy (user-backend/catalog.json) and validates integrity.
 *
 * Usage:
 *   node scripts/sync-catalog.js          # Validate and sync catalog
 *   node scripts/sync-catalog.js --check  # Fail if backend copy has drifted or is invalid
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SOURCE_PATH = path.join(ROOT, 'user-frontend', 'src', 'data', 'storeData.json');
const TARGET_PATH = path.join(ROOT, 'user-backend', 'catalog.json');
const CHECK_ONLY = process.argv.includes('--check');

function validateCatalog(catalog) {
  const errors = [];

  if (!catalog || typeof catalog !== 'object') {
    return ['Catalog must be a JSON object'];
  }

  if (!catalog.outlet || typeof catalog.outlet !== 'object') {
    errors.push('Missing outlet object');
  } else {
    if (typeof catalog.outlet.minOrderAmount !== 'number' || catalog.outlet.minOrderAmount < 0) {
      errors.push('outlet.minOrderAmount must be a non-negative number');
    }
  }

  if (!Array.isArray(catalog.items) || catalog.items.length === 0) {
    errors.push('catalog.items must be a non-empty array');
  }

  if (!catalog.modifierGroups || typeof catalog.modifierGroups !== 'object') {
    errors.push('catalog.modifierGroups must be an object');
  }

  const seenItemIds = new Set();
  const seenModifierGroupIds = new Set(Object.keys(catalog.modifierGroups || {}));

  for (const [mgId, mg] of Object.entries(catalog.modifierGroups || {})) {
    if (!mg || mg.id !== mgId || !Array.isArray(mg.items)) {
      errors.push(`Invalid modifier group: ${mgId}`);
      continue;
    }
    const seenModIds = new Set();
    for (const mod of mg.items) {
      if (!mod.id || seenModIds.has(mod.id)) {
        errors.push(`Duplicate or missing modifier ID in ${mgId}: ${mod.id}`);
      }
      seenModIds.add(mod.id);
      if (typeof mod.price !== 'number' || mod.price < 0) {
        errors.push(`Invalid modifier price in ${mgId}/${mod.id}: ${mod.price}`);
      }
    }
  }

  const validateGroups = (groups, context, seenGroupIds, seenOptIds) => {
    for (const group of groups || []) {
      if (!group.id || seenGroupIds.has(group.id)) {
        errors.push(`Duplicate or missing variant group ID in ${context}: ${group.id}`);
      }
      seenGroupIds.add(group.id);
      if (!Array.isArray(group.options) || group.options.length === 0) {
        errors.push(`Variant group ${group.id} in ${context} has no options`);
        continue;
      }
      for (const opt of group.options) {
        if (!opt.id || seenOptIds.has(opt.id)) {
          errors.push(`Duplicate or missing variant option ID in ${context}/${group.id}: ${opt.id}`);
        }
        seenOptIds.add(opt.id);
        if (typeof opt.price !== 'number' || opt.price < 0) {
          errors.push(`Invalid variant option price in ${context}/${opt.id}: ${opt.price}`);
        }
        for (const mid of opt.modifierGroupIds || []) {
          if (!seenModifierGroupIds.has(mid)) {
            errors.push(`Unknown modifierGroupId ${mid} referenced by ${context}/${opt.id}`);
          }
        }
        if (Array.isArray(opt.groups) && opt.groups.length > 0) {
          validateGroups(opt.groups, `${context}/${opt.id}`, seenGroupIds, seenOptIds);
        }
      }
    }
  };

  for (const item of catalog.items || []) {
    if (!item.id || seenItemIds.has(item.id)) {
      errors.push(`Duplicate or missing item ID: ${item.id}`);
    }
    seenItemIds.add(item.id);
    if (typeof item.basePrice !== 'number' || item.basePrice < 0) {
      errors.push(`Invalid basePrice for item ${item.id}: ${item.basePrice}`);
    }
    for (const mid of item.modifierGroupIds || []) {
      if (!seenModifierGroupIds.has(mid)) {
        errors.push(`Unknown modifierGroupId ${mid} referenced by item ${item.id}`);
      }
    }
    validateGroups(item.groups, item.id, new Set(), new Set());
  }

  return errors;
}

function main() {
  if (!fs.existsSync(SOURCE_PATH)) {
    console.error(`Catalog source not found: ${SOURCE_PATH}`);
    process.exit(1);
  }

  const sourceRaw = fs.readFileSync(SOURCE_PATH, 'utf8');
  let sourceJson;
  try {
    sourceJson = JSON.parse(sourceRaw);
  } catch (err) {
    console.error(`Failed to parse ${SOURCE_PATH}: ${err.message}`);
    process.exit(1);
  }

  const validationErrors = validateCatalog(sourceJson);
  if (validationErrors.length > 0) {
    console.error('Catalog validation failed:');
    for (const msg of validationErrors.slice(0, 20)) {
      console.error(`  - ${msg}`);
    }
    process.exit(1);
  }

  const canonical = JSON.stringify(sourceJson, null, 2) + '\n';

  if (CHECK_ONLY) {
    if (!fs.existsSync(TARGET_PATH)) {
      console.error(`Backend catalog missing: ${TARGET_PATH}`);
      console.error('Run "node scripts/sync-catalog.js" to generate it.');
      process.exit(1);
    }
    const targetRaw = fs.readFileSync(TARGET_PATH, 'utf8');
    let targetJson;
    try {
      targetJson = JSON.parse(targetRaw);
    } catch (err) {
      console.error(`Failed to parse ${TARGET_PATH}: ${err.message}`);
      process.exit(1);
    }
    const targetCanonical = JSON.stringify(targetJson, null, 2) + '\n';
    if (canonical !== targetCanonical) {
      console.error('Catalog drift detected between user-frontend/src/data/storeData.json and user-backend/catalog.json.');
      console.error('Run "node scripts/sync-catalog.js" to resynchronize.');
      process.exit(1);
    }
    console.log(
      `Catalog check passed: ${sourceJson.items.length} items, ${Object.keys(sourceJson.modifierGroups).length} modifier groups in sync.`
    );
    return;
  }

  fs.mkdirSync(path.dirname(TARGET_PATH), { recursive: true });
  fs.writeFileSync(TARGET_PATH, canonical, 'utf8');
  console.log(
    `Catalog synced to user-backend/catalog.json (${sourceJson.items.length} items, ${Object.keys(sourceJson.modifierGroups).length} modifier groups).`
  );
}

main();
