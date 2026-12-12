import type { FighterArt } from '../animation';
import { MOHAWK_MAN_ART } from './mohawk-man';

/** Fighters with drawn art. Any other fighter is drawn as placeholder shapes. */
export const ART: Readonly<Record<string, FighterArt>> = {
  'mohawk-man': MOHAWK_MAN_ART,
};
