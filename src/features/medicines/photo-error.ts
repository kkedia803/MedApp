// Kept apart from photo-api so the words can be used (and tested) without the network.

export type PhotoProblem = 'not-configured' | 'offline' | 'too-large' | 'refused' | 'failed';

export class PhotoError extends Error {
  constructor(readonly problem: PhotoProblem) {
    super(problem);
    this.name = 'PhotoError';
  }
}

/** The words for a photo that could not be saved. */
export function photoProblemText(error: unknown): string {
  switch ((error as PhotoError | null)?.problem) {
    case 'not-configured':
      return "Photos aren't set up yet.";
    case 'offline':
      return "Couldn't reach MedApp. Check your connection.";
    case 'too-large':
      return 'That photo is too large.';
    default:
      return "Couldn't save the photo.";
  }
}
