// /r/<code>: the public final result page in English (see functions/_lib/result-page.js).
import { handle } from '../_lib/result-page.js';
export const onRequest = (ctx) => handle(ctx, 'en');
