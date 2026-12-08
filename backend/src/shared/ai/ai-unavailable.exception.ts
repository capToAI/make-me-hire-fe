import { ServiceUnavailableException } from '@nestjs/common';

/**
 * Thrown when an AI call fails after all retries (timeout, provider error, invalid
 * output). Maps to HTTP 503 so the user gets a clear "try again" message instead of
 * a silently degraded result.
 */
export class AiUnavailableException extends ServiceUnavailableException {
  constructor(
    message = 'The AI service is not available right now. Please try again in a minute.',
  ) {
    super(message);
  }
}
