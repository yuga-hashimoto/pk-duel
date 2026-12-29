import { Capacitor } from '@capacitor/core';
import { playLink, type Dare, type Via } from '../core/arrival';
import { useGame } from './store';
import { SERVER } from './club';

/** Where somebody else can play. An app knows it only from its server; the web version is there already. */
export const linkTo = (via: Via, code?: string, dare?: Dare): string => playLink(SERVER || (Capacitor.isNativePlatform() ? '' : location.href), via, useGame.getState().lang, code, dare);
