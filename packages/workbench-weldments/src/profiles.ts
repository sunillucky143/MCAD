/**
 * Standard Structural Profile Library — Doc 02 §8.1
 *
 * Built-in library of common structural steel profiles.
 * Users can also define custom profiles.
 */

import type { ProfileDefinition, ProfileType, ProfileDimensions } from './types';

/** Calculate cross-sectional area for a profile. */
function calcArea(type: ProfileType, d: ProfileDimensions): number {
  switch (type) {
    case 'I-beam':
      // Two flanges + web
      return 2 * d.width * d.flangeThickness + (d.height - 2 * d.flangeThickness) * d.webThickness;
    case 'C-channel':
      // Two flanges + web (U-shape)
      return 2 * d.width * d.flangeThickness + (d.height - 2 * d.flangeThickness) * d.webThickness;
    case 'rectangular-tube':
      return d.width * d.height - (d.width - 2 * (d.wallThickness ?? d.webThickness)) *
        (d.height - 2 * (d.wallThickness ?? d.webThickness));
    case 'round-tube': {
      const outer = Math.PI * (d.width / 2) ** 2;
      const inner = Math.PI * ((d.width / 2) - (d.wallThickness ?? d.webThickness)) ** 2;
      return outer - inner;
    }
    case 'angle':
      // L-shape: two legs
      return d.width * d.flangeThickness + (d.height - d.flangeThickness) * d.webThickness;
    case 'T-section':
      return d.width * d.flangeThickness + (d.height - d.flangeThickness) * d.webThickness;
  }
}

/** Steel density: 7850 kg/m³ → weight per meter = area(mm²) × 7.85e-6 kg/mm × 1000 mm/m */
function weightPerMeter(areaMm2: number): number {
  return areaMm2 * 7.85e-6 * 1000;
}

function makeProfile(
  name: string,
  type: ProfileType,
  dims: ProfileDimensions,
  standard?: string,
): ProfileDefinition {
  const area = calcArea(type, dims);
  return {
    id: name.toLowerCase().replace(/[^a-z0-9]/g, '-'),
    name,
    type,
    dimensions: dims,
    standard,
    area: Math.round(area * 100) / 100,
    weightPerMeter: Math.round(weightPerMeter(area) * 100) / 100,
  };
}

/** Built-in profile library. */
export const STANDARD_PROFILES: ProfileDefinition[] = [
  // I-beams
  makeProfile('W150x13', 'I-beam', {
    height: 148, width: 100, webThickness: 4.3, flangeThickness: 4.9,
  }, 'W150x13'),
  makeProfile('W200x22', 'I-beam', {
    height: 206, width: 102, webThickness: 6.2, flangeThickness: 8.0,
  }, 'W200x22'),
  makeProfile('W250x45', 'I-beam', {
    height: 266, width: 148, webThickness: 7.6, flangeThickness: 13.0,
  }, 'W250x45'),

  // C-channels
  makeProfile('C100x10', 'C-channel', {
    height: 100, width: 50, webThickness: 5.0, flangeThickness: 8.5,
  }, 'C100x10'),
  makeProfile('C150x15', 'C-channel', {
    height: 150, width: 65, webThickness: 5.5, flangeThickness: 9.0,
  }, 'C150x15'),

  // Rectangular tubes
  makeProfile('RHS 50x30x3', 'rectangular-tube', {
    height: 50, width: 30, webThickness: 3, flangeThickness: 3, wallThickness: 3,
  }, 'RHS 50x30x3'),
  makeProfile('RHS 100x50x4', 'rectangular-tube', {
    height: 100, width: 50, webThickness: 4, flangeThickness: 4, wallThickness: 4,
  }, 'RHS 100x50x4'),

  // Round tubes
  makeProfile('CHS 48.3x3.2', 'round-tube', {
    height: 48.3, width: 48.3, webThickness: 3.2, flangeThickness: 3.2, wallThickness: 3.2,
  }, 'CHS 48.3x3.2'),

  // Angles
  makeProfile('L50x50x5', 'angle', {
    height: 50, width: 50, webThickness: 5, flangeThickness: 5,
  }, 'L50x50x5'),
  makeProfile('L75x75x8', 'angle', {
    height: 75, width: 75, webThickness: 8, flangeThickness: 8,
  }, 'L75x75x8'),
];
