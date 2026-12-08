import { Module } from '@nestjs/common';

import { LlmService } from './llm.service';

/**
 * Shared AI infrastructure: the single LlmService used by every AI feature.
 */
@Module({
  providers: [LlmService],
  exports: [LlmService],
})
export class AiModule {}
