/*
 * Name:         tattooLibraryTypes.ts
 * Description:  Shared tattoo record used by the native file store and the
 *               web IndexedDB store. Both modules export the same functions.
 * Programmer:   Caleb Hite
 * Created:      2026-12-06
 * Revisions:    2026-12-13  Full prologue and field comments.
 * Preconditions:  method is one of the cutout results from tattooApi.
 * Postconditions: Types only. This module has no runtime behavior.
 * Errors:       None.
 */
import type { CutoutMethod } from './tattooApi';

/** One saved tattoo. uri is what <Image> can display on this platform. */
export type TattooEntry = {
  id: string;
  name: string;
  createdAt: number;
  width: number;
  height: number;
  method: CutoutMethod;
  /** Displayable image URI (file:// on native, data: on web). */
  uri: string;
};

/** What the cutout route returns, before an id and display URI are assigned. */
export type NewTattoo = { pngBase64: string; width: number; height: number; method: CutoutMethod; name?: string };
