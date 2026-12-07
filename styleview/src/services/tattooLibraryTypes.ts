import type { CutoutMethod } from './tattooApi';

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

export type NewTattoo = { pngBase64: string; width: number; height: number; method: CutoutMethod; name?: string };
