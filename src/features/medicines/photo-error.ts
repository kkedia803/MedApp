// Kept apart from photo-api so the words can be used (and tested) without the network.

import { strings } from '@/i18n';

export type PhotoProblem = 'not-configured' | 'offline' | 'too-large' | 'refused' | 'failed';

export class PhotoError extends Error {
  constructor(readonly problem: PhotoProblem) {
    super(problem);
    this.name = 'PhotoError';
  }
}

/** The words for a photo that could not be saved. */
export function photoProblemText(error: unknown): string {
  const { problems } = strings().photo;
  const problem = (error as PhotoError | null)?.problem;
  return problem && problem !== 'refused' ? problems[problem] : problems.failed;
}
