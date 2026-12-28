import { EMPTY_ART_TABLE, type ArtTable } from '../poses';
import { blackbloodArt } from './blackblood';
import { legamentArt } from './legament';
import { mohawkManArt } from './mohawk-man';

const TABLES: Readonly<Record<string, ArtTable>> = { 'mohawk-man': mohawkManArt, legament: legamentArt, blackblood: blackbloodArt };

/** How a fighter's art plays; fighters without a table show each move frame's own sprite. */
export function artTable(fighterId: string): ArtTable {
  return Object.prototype.hasOwnProperty.call(TABLES, fighterId) ? TABLES[fighterId]! : EMPTY_ART_TABLE;
}
