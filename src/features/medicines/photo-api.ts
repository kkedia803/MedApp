import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { config } from '@/lib/config';
import { supabase } from '@/lib/supabase';

import { PhotoError } from './photo-error';

/** The longest side of a stored photo, in pixels: sharp enough to read a label, small to send. */
export const MAX_SIDE = 1024;
const MAX_BYTES = 1024 * 1024;

/** What went wrong with a call to the medicine-photo function, in the app's words. */
async function problemOf(error: unknown): Promise<PhotoError> {
  const response = (error as { context?: unknown } | null)?.context;
  if (response instanceof Response) {
    const reason = await response
      .json()
      .then((body: { error?: string }) => body.error)
      .catch(() => undefined);
    if (response.status === 503 || reason === 'not-configured') return new PhotoError('not-configured');
    if (response.status === 413) return new PhotoError('too-large');
    if (response.status >= 400 && response.status < 500) return new PhotoError('refused');
    return new PhotoError('failed');
  }
  // The request never got an answer.
  return new PhotoError((error as { name?: string } | null)?.name === 'FunctionsFetchError' ? 'offline' : 'failed');
}

/**
 * Shrinks a photo to at most MAX_SIDE and saves it again as a JPEG. Saving it again also
 * drops what the camera wrote into it, such as where it was taken.
 */
export async function preparePhoto(uri: string, width: number, height: number): Promise<string> {
  let image = ImageManipulator.manipulate(uri);
  if (Math.max(width, height) > MAX_SIDE) {
    image = image.resize(width >= height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  }
  const rendered = await image.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.7 });
  return saved.uri;
}

/** Sends a prepared photo as the medicine's photo, replacing any earlier one. */
export async function uploadPhoto(medicineId: string, uri: string): Promise<void> {
  const blob = await (await fetch(uri)).blob();
  if (blob.size > MAX_BYTES) throw new PhotoError('too-large');
  const { error } = await supabase.functions.invoke('medicine-photo', {
    method: 'POST',
    headers: { 'x-action': 'upload', 'x-medicine-id': medicineId },
    body: blob,
  });
  if (error) throw await problemOf(error);
}

export async function removePhoto(medicineId: string): Promise<void> {
  const { error } = await supabase.functions.invoke('medicine-photo', {
    method: 'POST',
    headers: { 'x-action': 'remove', 'x-medicine-id': medicineId },
  });
  if (error) throw await problemOf(error);
}

export type PhotoLink = { key: string; url: string };

/** Links, good for an hour, to the photos of these medicines that have one. */
export async function fetchPhotoLinks(medicineIds: string[]): Promise<Record<string, PhotoLink>> {
  const { data, error } = await supabase.functions.invoke<{ links: Record<string, PhotoLink> }>(
    'medicine-photo',
    {
      method: 'POST',
      headers: { 'x-action': 'view' },
      body: { medicine_ids: medicineIds },
    },
  );
  if (error) throw await problemOf(error);
  // The function answers with paths on the project; the phone knows the project's address.
  return Object.fromEntries(
    Object.entries(data?.links ?? {}).map(([id, link]) => [
      id,
      { key: link.key, url: `${config.supabaseUrl}${link.url}` },
    ]),
  );
}
