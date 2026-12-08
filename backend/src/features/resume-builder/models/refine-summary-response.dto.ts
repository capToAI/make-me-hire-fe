import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * Data transfer object representing the result of summary refinement.
 */
export class RefineSummaryResponseDto {
  @ApiProperty({
    description: 'The original unedited summary supplied by the user',
    example:
      'Digital Marketing Executive with 2.5 years of experience in social media marketing, SEO, and Google Ads campaigns.',
  })
  oldSummary: string;

  @ApiProperty({
    description: 'The AI-refined summary polished for clarity, conciseness, and ATS impact',
    example:
      'Digital Marketing Executive with 2.5 years of experience running social media, SEO and Google Ads campaigns.',
  })
  newSummary: string;

  @ApiPropertyOptional({
    description:
      'Plain-language note for the user, e.g. the original text was kept because no safe improvement was found',
  })
  notice?: string;
}
