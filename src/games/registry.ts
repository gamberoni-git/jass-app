import type { ComponentType } from 'react';
import type { DeckStyle } from '../core/cards';
import type { SetupProps } from '../ui/setup';
import { SchieberSetup } from './schieber/SchieberSetup';
import { SchieberTable } from './schieber/SchieberTable';
import { normalizeConfig } from './schieber/state';
import { CoiffeurSetup } from './coiffeur/CoiffeurSetup';
import { CoiffeurTable } from './coiffeur/CoiffeurTable';
import { normalizeCoiffeur } from './coiffeur/state';
import { DiffSetup } from './differenzler/DiffSetup';
import { DiffTable } from './differenzler/DiffTable';
import { normalizeDiff } from './differenzler/state';
import { BieterSetup } from './bieter/BieterSetup';
import { BieterTable } from './bieter/BieterTable';
import { normalizeBieter } from './bieter/state';
import { SidiSetup } from './sidi/SidiSetup';
import { SidiTable } from './sidi/SidiTable';
import { normalizeSidi } from './sidi/state';
import { PandurSetup } from './pandur/PandurSetup';
import { PandurTable } from './pandur/PandurTable';
import { normalizePandur } from './pandur/state';
import { HandjassSetup } from './handjass/HandjassSetup';
import { HandjassTable } from './handjass/HandjassTable';
import { normalizeHandjass } from './handjass/state';
import { MolotowSetup } from './molotow/MolotowSetup';
import { MolotowTable } from './molotow/MolotowTable';
import { normalizeMolotow } from './molotow/state';
import { SchellenSetup } from './schellen/SchellenSetup';
import { SchellenTable } from './schellen/SchellenTable';
import { normalizeSchellen } from './schellen/state';
import { TschauSeppSetup } from './tschausepp/TschauSeppSetup';
import { TschauSeppTable } from './tschausepp/TschauSeppTable';
import { normalizeTS } from './tschausepp/state';
import { ArschlochSetup } from './arschloch/ArschlochSetup';
import { ArschlochTable } from './arschloch/ArschlochTable';
import { normalizeAr } from './arschloch/state';
import { HoseSetup } from './hoseabe/HoseSetup';
import { HoseTable } from './hoseabe/HoseTable';
import { normalizeHose } from './hoseabe/state';
import { ChratzeSetup } from './chratze/ChratzeSetup';
import { ChratzeTable } from './chratze/ChratzeTable';
import { normalizeCh } from './chratze/state';

export interface GameModule<C> {
  /** localStorage key of the setup; keep it, or players lose their settings */
  storageKey: string;
  normalize: (c: Partial<C>) => C;
  Setup: ComponentType<SetupProps<C>>;
  Table: ComponentType<{ config: C; style: DeckStyle; onExit: () => void }>;
}

/** Checks that the parts of a game share one config type, then hides that type so all games fit in one table. */
function game<C>(storageKey: string, normalize: GameModule<C>['normalize'], Setup: GameModule<C>['Setup'], Table: GameModule<C>['Table']): GameModule<unknown> {
  return { storageKey, normalize, Setup, Table } as unknown as GameModule<unknown>;
}

/** Setup and table of every Jass type, by the id used in core/games.ts. */
export const GAME_MODULES: Record<string, GameModule<unknown>> = {
  schieber: game('jass.schieber.setup', normalizeConfig, SchieberSetup, SchieberTable),
  coiffeur: game('jass.coiffeur.setup', normalizeCoiffeur, CoiffeurSetup, CoiffeurTable),
  differenzler: game('jass.differenzler.setup', normalizeDiff, DiffSetup, DiffTable),
  bieter: game('jass.bieter.setup', normalizeBieter, BieterSetup, BieterTable),
  'sidi-barani': game('jass.sidi.setup', normalizeSidi, SidiSetup, SidiTable),
  pandur: game('jass.pandur.setup', normalizePandur, PandurSetup, PandurTable),
  handjass: game('jass.handjass.setup', normalizeHandjass, HandjassSetup, HandjassTable),
  molotov: game('jass.molotow.setup', normalizeMolotow, MolotowSetup, MolotowTable),
  schellenjass: game('jass.schellen.setup', normalizeSchellen, SchellenSetup, SchellenTable),
  'tschu-sepp': game('jass.tschausepp.setup', normalizeTS, TschauSeppSetup, TschauSeppTable),
  arschloechle: game('jass.arschloch.setup', normalizeAr, ArschlochSetup, ArschlochTable),
  'hose-abe': game('jass.hose.setup', normalizeHose, HoseSetup, HoseTable),
  chratze: game('jass.chratze.setup', normalizeCh, ChratzeSetup, ChratzeTable),
};
